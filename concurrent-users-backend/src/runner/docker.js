const { spawn, execFile } = require('child_process');
const { randomUUID } = require('crypto');

const COMPILE_SECONDS = 20;
const RUN_SECONDS = 5;
const MAX_OUTPUT_BYTES = 64 * 1024;
const COMPILE_FAILED = 200;
const KILLED = 137;

const NODE = 'node:22-alpine';
const PYTHON = 'python:3.12-alpine';
// Includes gcc, so it serves C too.
const RUST = 'rust:1-slim';
const JAVA = 'eclipse-temurin:21-jdk';

const compiled = (command) =>
    `timeout -s KILL ${COMPILE_SECONDS} ${command} 1>&2 || exit ${COMPILE_FAILED}; timeout -s KILL ${RUN_SECONDS} ./program`;

const LANGUAGES = {
    javascript: { image: NODE, file: 'main.js', script: `timeout -s KILL ${RUN_SECONDS} node main.js` },
    python: { image: PYTHON, file: 'main.py', script: `timeout -s KILL ${RUN_SECONDS} python -u main.py` },
    c: { image: RUST, file: 'main.c', script: compiled('gcc -O1 -o program main.c -lm') },
    rust: { image: RUST, file: 'main.rs', script: compiled('rustc -A warnings -C opt-level=1 -o program main.rs') },
    // Java compiles and runs in one step, so it gets longer.
    java: {
        image: JAVA,
        file: 'Main.java',
        script: `timeout -s KILL ${RUN_SECONDS * 2} java -Xmx256m -XX:TieredStopAtLevel=1 Main.java`,
    },
};

const IMAGES = [...new Set(Object.values(LANGUAGES).map(({ image }) => image))];

/**
 * Runs each program in its own throwaway container, with no network, no access to
 * this machine's files, no privileges, and limits on time, memory and processes.
 */
function runInDocker({ language, code, stdin }) {
    const { image, file, script } = LANGUAGES[language];
    const name = `concusers-${randomUUID()}`;
    const source = Buffer.from(`${code}\n`);
    // The container's stdin carries the source first, then the program's own input.
    const command = `cd /box && dd of=${file} bs=${source.length} count=1 iflag=fullblock 2>/dev/null; ${script}`;

    const args = [
        'run', '--rm', '--init', '--interactive', '--name', name, '--pull', 'never',
        '--network', 'none',
        '--read-only', '--tmpfs', '/box:rw,exec,nosuid,nodev,size=128m,mode=1777',
        '--memory', '512m', '--memory-swap', '512m', '--cpus', '1', '--pids-limit', '128',
        '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--user', '65534:65534',
        '--env', 'HOME=/box', '--env', 'TMPDIR=/box', '--log-driver', 'none',
        '--entrypoint', 'sh', image, '-c', command,
    ];

    return new Promise((resolve, reject) => {
        const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
        const output = { stdout: [], stderr: [] };
        let size = 0;
        let stopped = null;

        const stop = (reason) => {
            if (stopped) return;
            stopped = reason;
            execFile('docker', ['kill', name], () => child.kill('SIGKILL'));
        };
        // The limits inside the container normally fire first.
        const timer = setTimeout(() => stop('time'), (COMPILE_SECONDS + RUN_SECONDS * 2 + 5) * 1000);

        for (const stream of ['stdout', 'stderr']) {
            child[stream].on('data', (chunk) => {
                const room = MAX_OUTPUT_BYTES - size;
                if (room > 0) output[stream].push(chunk.subarray(0, room));
                size += chunk.length;
                if (size > MAX_OUTPUT_BYTES) stop('output');
            });
        }
        // Programs often exit without reading their input.
        child.stdin.on('error', () => {});
        child.stdin.end(Buffer.concat([source, Buffer.from(stdin)]));

        child.on('error', (e) => {
            clearTimeout(timer);
            reject(e);
        });
        child.on('close', (exitCode) => {
            clearTimeout(timer);
            const stdout = Buffer.concat(output.stdout).toString();
            const stderr = Buffer.concat(output.stderr).toString();
            // 125 is Docker's own failure, such as a missing image.
            if (exitCode === 125 && !stopped) {
                reject(new Error(`docker: ${stderr.trim()}`));
                return;
            }
            let status = exitCode === 0 ? 'ok' : 'error';
            if (stopped === 'output') status = 'output-limit';
            else if (stopped || exitCode === KILLED) status = 'limit';
            else if (exitCode === COMPILE_FAILED) status = 'compile-error';
            resolve({ status, stdout, stderr, exitCode });
        });
    });
}

module.exports = { runInDocker, IMAGES };
