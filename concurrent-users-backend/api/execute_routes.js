const express = require('express');
const { execFile } = require('child_process');
const os = require('os');
const fs = require('fs');
const path = require('path');

const executeRouter = express.Router();
executeRouter.use(express.json());

// Local, Piston-compatible code runner.
// NOTE: This executes arbitrary code on this machine. It is intended ONLY for
// local development. Do NOT expose this server to the public internet.

// Runtimes available on this machine. Add more here if you install them.
const RUNTIMES = {
    js: { ext: 'js', kind: 'interpret', cmd: 'node' },
    py: { ext: 'py', kind: 'interpret', cmd: 'python3' },
    c: { ext: 'c', kind: 'compile', compiler: 'cc' },
};

function runProcess(cmd, args, stdin, timeout) {
    return new Promise((resolve) => {
        const child = execFile(
            cmd,
            args,
            { timeout, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024 },
            (err, stdout, stderr) => {
                let outErr = stderr || '';
                if (err && err.killed) {
                    outErr += `\nTime Limit Exceeded (killed after ${timeout}ms)`;
                }
                resolve({
                    stdout: stdout || '',
                    stderr: outErr,
                    code: err && typeof err.code === 'number' ? err.code : err ? 1 : 0,
                    signal: (err && err.signal) || null,
                });
            }
        );
        if (stdin) child.stdin.write(stdin);
        child.stdin.end();
    });
}

executeRouter.post('/', async (req, res) => {
    const { language, files, stdin, args, run_timeout } = req.body || {};
    const content = (files && files[0] && files[0].content) || '';
    const timeout = Math.min(Number(run_timeout) || 5000, 10000);
    const runtime = RUNTIMES[language];

    if (!runtime) {
        const msg = `Language "${language}" is not available on this local server. Installed: ${Object.keys(RUNTIMES).join(', ')}.`;
        return res.json({ run: { stdout: '', stderr: msg, code: 1, signal: null, output: msg } });
    }

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'concexec-'));
    try {
        const src = path.join(dir, `code.${runtime.ext}`);
        fs.writeFileSync(src, content);
        const extraArgs = Array.isArray(args) ? args.map(String) : [];

        let result;
        if (runtime.kind === 'interpret') {
            result = await runProcess(runtime.cmd, [src, ...extraArgs], stdin, timeout);
        } else {
            const bin = path.join(dir, 'code.out');
            const compile = await runProcess(runtime.compiler, [src, '-o', bin], '', 10000);
            if (compile.code !== 0) {
                return res.json({
                    run: { stdout: '', stderr: compile.stderr, code: 1, signal: null, output: compile.stderr },
                });
            }
            result = await runProcess(bin, extraArgs, stdin, timeout);
        }

        res.json({ run: { ...result, output: (result.stdout || '') + (result.stderr || '') } });
    } catch (e) {
        const msg = String(e);
        res.json({ run: { stdout: '', stderr: msg, code: 1, signal: null, output: msg } });
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

module.exports = executeRouter;
