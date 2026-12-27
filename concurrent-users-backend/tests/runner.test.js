const assert = require('node:assert/strict');
const http = require('node:http');
const { spawnSync } = require('node:child_process');
const { describe, it } = require('node:test');
const { createRunner, describeResult } = require('../src/runner');
const { IMAGES, runInDocker } = require('../src/runner/docker');
const { compareVersions, createJudge0Runner } = require('../src/runner/judge0');

describe('describeResult', () => {
    const result = (fields) => ({ status: 'ok', stdout: '', stderr: '', exitCode: 0, ...fields });

    it('explains every outcome', () => {
        assert.equal(describeResult(result({ stdout: 'a\nb\n' })), 'a\nb\n');
        assert.match(describeResult(result({})), /no output/);
        assert.match(describeResult(result({ status: 'limit', stdout: 'part' })), /limit exceeded\npart/);
        assert.match(describeResult(result({ status: 'compile-error', stderr: 'missing ;' })), /Compilation failed\nmissing ;/);
        assert.match(describeResult(result({ status: 'error', exitCode: 3 })), /exit code 3/);
    });
});

describe('createRunner', () => {
    it('runs at most two programs at once', async () => {
        let running = 0;
        let most = 0;
        const runner = createRunner(async () => {
            most = Math.max(most, ++running);
            await new Promise((resolve) => setTimeout(resolve, 10));
            running--;
            return { status: 'ok', stdout: 'x', stderr: '', exitCode: 0 };
        });
        await Promise.all(Array.from({ length: 6 }, () => runner.run({ language: 'c', code: '', stdin: '' })));
        assert.equal(most, 2);
    });

    it('turns failures into output', async () => {
        const job = { language: 'c', code: '', stdin: '' };
        assert.match((await createRunner(null).run(job)).output, /turned off/);
        const broken = createRunner(async () => { throw new Error('test failure'); });
        assert.match((await broken.run(job)).output, /not available/);
        assert.equal((await broken.run({ ...job, language: 'cobol' })).status, 'unavailable');
    });
});

describe('Judge0', () => {
    it('picks the newest version of each language', async () => {
        assert.ok(compareVersions('Python (3.13.2)', 'Python (3.8.1)') > 0);
        let submission;
        const fake = http.createServer((req, res) => {
            res.setHeader('Content-Type', 'application/json');
            if (req.url === '/languages') {
                return res.end(JSON.stringify([
                    { id: 70, name: 'Python (2.7.17)' },
                    { id: 71, name: 'Python (3.8.1)' },
                    { id: 109, name: 'Python (3.13.2)' },
                ]));
            }
            let body = '';
            req.on('data', (chunk) => (body += chunk));
            req.on('end', () => {
                submission = { ...JSON.parse(body), key: req.headers['x-auth-token'] };
                res.end(JSON.stringify({ status: { id: 3 }, stdout: Buffer.from('é\n').toString('base64'), exit_code: 0 }));
            });
        });
        await new Promise((resolve) => fake.listen(0, resolve));
        try {
            const run = createJudge0Runner({ url: `http://127.0.0.1:${fake.address().port}/`, key: 'k' });
            const result = await run({ language: 'python', code: 'print("é")', stdin: '' });
            assert.deepEqual(result, { status: 'ok', stdout: 'é\n', stderr: '', exitCode: 0 });
            assert.equal(submission.language_id, 109);
            assert.equal(submission.key, 'k');
            assert.equal(Buffer.from(submission.source_code, 'base64').toString(), 'print("é")');
        } finally {
            fake.close();
        }
    });
});

const hasImages = IMAGES.every((image) => spawnSync('docker', ['image', 'inspect', image]).status === 0);

describe('Docker', { skip: !hasImages && 'needs Docker and "npm run runner:setup"' }, () => {
    const run = (language, code, stdin = '') => runInDocker({ language, code, stdin });

    it('runs every language with input', async () => {
        const programs = {
            javascript: 'process.stdin.on("data", (d) => console.log(d * 2))',
            python: 'print(int(input()) * 2)',
            c: '#include <stdio.h>\nint main() { int n; scanf("%d", &n); printf("%d\\n", n * 2); }',
            rust: 'fn main() { let mut s = String::new(); std::io::stdin().read_line(&mut s).unwrap(); println!("{}", s.trim().parse::<i32>().unwrap() * 2); }',
            java: 'public class Anything { public static void main(String[] a) { System.out.println(new java.util.Scanner(System.in).nextInt() * 2); } }',
        };
        for (const [language, code] of Object.entries(programs)) {
            const result = await run(language, code, '21\n');
            assert.equal(result.stdout, '42\n', `${language}: ${result.stderr}`);
        }
    });

    it('contains programs that misbehave', async () => {
        const [loop, flood, memory, network, disk, broken] = await Promise.all([
            run('python', 'while True: pass'),
            run('python', 'while True: print("x" * 1000)'),
            run('python', 'a = []\nwhile True: a.append(bytearray(10**7))'),
            run('python', 'import socket\nsocket.create_connection(("1.1.1.1", 80), 2)'),
            run('python', 'open("/etc/x", "w")'),
            run('c', 'int main() { return x; }'),
        ]);
        assert.equal(loop.status, 'limit');
        assert.equal(flood.status, 'output-limit');
        assert.equal(memory.status, 'limit');
        assert.match(network.stderr, /Network (is )?unreachable/);
        assert.match(disk.stderr, /Read-only file system/);
        assert.equal(broken.status, 'compile-error');
    });
});
