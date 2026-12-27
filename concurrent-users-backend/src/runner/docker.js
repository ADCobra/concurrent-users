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

const compile = (command) => `timeout -s KILL ${COMPILE_SECONDS} ${command} 1>&2 || exit ${COMPILE_FAILED}`;

const LANGUAGES = {
    javascript: { image: NODE, file: 'main.js', run: 'node main.js' },
    python: { image: PYTHON, file: 'main.py', run: 'python -u main.py' },
    c: { image: RUST, file: 'main.c', prepare: compile('gcc -O1 -o program main.c -lm'), run: './program' },
    rust: {
        image: RUST,
        file: 'main.rs',
        prepare: compile('rustc -A warnings -C opt-level=1 -o program main.rs'),
        run: './program',
    },
    // Java compiles and runs in one step, so it gets longer.
    java: {
        image: JAVA,
        file: 'Main.java',
        run: 'java -Xmx256m -XX:TieredStopAtLevel=1 Main.java',
        seconds: RUN_SECONDS * 2,
    },
};

const IMAGES = [...new Set(Object.values(LANGUAGES).map(({ image }) => image))];

/** Prints the most memory each process has had, apart from this script's own. */
const SHOW_MEMORY = `awk '/^Name/ { name = $2 }
/^VmHWM/ && name !~ /^(sh|dash|awk|sleep|timeout|docker-init)$/ { print $2 }' /proc/[0-9]*/status 2>/dev/null`;

/**
 * Wraps a command to also report the processor time and memory it used, as the last line of
 * stderr. Memory is read many times a second, so it is missing for programs that finish at
 * once. What the program prints is thrown away, apart from the start of its errors.
 */
const measured = (command, marker) => `
(while :; do ${SHOW_MEMORY}; sleep 0.02; done) > memory &
times > before
${command} > /dev/null 2> errors; code=$?
times > after
kill $!
head -c 4000 errors >&2
most=$(sort -n memory | tail -n 1)
echo "
${marker} $(tail -n 1 before) $(tail -n 1 after) $most" >&2
exit $code`;

/**
 * Reads that line, which looks like "marker 0m1.50s 0m0.10s 0m1.62s 0m0.11s 45120". The times
 * are what all programs so far took, in their own code and in the system's, before and after.
 */
function readMeasurements(stderr, marker) {
    const line = stderr.split('\n').find((text) => text.startsWith(marker));
    const times = [...(line ?? '').matchAll(/(\d+)m([\d.]+)s/g)].map(([, minutes, seconds]) => minutes * 60 + Number(seconds));
    const memory = Number(line?.split(' ').at(-1));
    const [before, systemBefore, after, systemAfter] = times;
    const seconds = times.length === 4 ? Math.max(0, after + systemAfter - before - systemBefore) : null;
    return { seconds, memoryKb: memory || null };
}

/**
 * Runs each program in its own throwaway container, with no network, no access to
 * this machine's files, no privileges, and limits on time, memory and processes.
 */
function runInDocker({ language, code, stdin, measure = false }) {
    const { image, file, prepare = ':', run, seconds = RUN_SECONDS } = LANGUAGES[language];
    const name = `concusers-${randomUUID()}`;
    const source = Buffer.from(`${code}\n`);
    const limited = `timeout -s KILL ${seconds} ${run}`;
    const script = `${prepare}; ${measure ? measured(limited, name) : limited}`;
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
            if (measure) resolve({ status, stdout, stderr, exitCode, ...readMeasurements(stderr, name) });
            else resolve({ status, stdout, stderr, exitCode });
        });
    });
}

module.exports = { runInDocker, IMAGES };
