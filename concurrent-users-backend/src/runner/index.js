const { runInDocker } = require('./docker');
const { createJudge0Runner } = require('./judge0');

const LANGUAGES = ['javascript', 'python', 'c', 'rust', 'java'];
const MAX_AT_ONCE = 2;
const MAX_WAITING = 20;
const MAX_OUTPUT_LENGTH = 20_000;

const joinLines = (...parts) => parts.filter((part) => part?.trim()).join('\n');

const unavailable = (output) => ({ status: 'unavailable', stdout: '', output });

/** Turns a runner's result into the text everyone in the space sees. */
function describeResult({ status, stdout, stderr, exitCode }) {
    const text = joinLines(stdout, stderr);
    const headline = {
        'compile-error': 'Compilation failed',
        limit: 'Stopped: time or memory limit exceeded',
        'output-limit': 'Stopped: the program printed too much',
    }[status];
    const fallback = status === 'ok' ? 'Finished with no output.' : `Failed with exit code ${exitCode}.`;
    const full = headline ? joinLines(headline, text) : text || fallback;
    return full.length > MAX_OUTPUT_LENGTH ? `${full.slice(0, MAX_OUTPUT_LENGTH)}\n... output truncated` : full;
}

/**
 * @param execute runs one program, or null when running code is turned off.
 * @returns {{ enabled: boolean, run: (job) => Promise<{ status: string, stdout: string, output: string }> }}
 *   run never rejects: failures become output too. status is "ok", "error", "compile-error",
 *   "limit" or "output-limit", or "unavailable" when the program didn't get to run.
 */
function createRunner(execute) {
    let active = 0;
    const waiting = [];

    // Limits how many programs run together, so that runs can't exhaust the machine.
    async function takeTurn() {
        if (active < MAX_AT_ONCE) active++;
        else await new Promise((resolve) => waiting.push(resolve));
    }
    function endTurn() {
        const next = waiting.shift();
        if (next) next();
        else active--;
    }

    return {
        enabled: Boolean(execute),
        async run(job) {
            if (!execute) return unavailable('Running code is turned off on this server.');
            if (!LANGUAGES.includes(job.language)) return unavailable(`Can't run ${job.language}.`);
            if (waiting.length >= MAX_WAITING) return unavailable('The code runner is busy. Try again soon.');
            await takeTurn();
            try {
                const result = await execute(job);
                return { status: result.status, stdout: result.stdout, output: describeResult(result) };
            } catch (e) {
                console.error('Code runner failed:', e.message);
                return unavailable('The code runner is not available right now. Try again soon.');
            } finally {
                endTurn();
            }
        },
    };
}

function createRunnerFromEnv(env) {
    if (!env.RUNNER) return createRunner(null);
    if (env.RUNNER === 'docker') return createRunner(runInDocker);
    if (env.RUNNER === 'judge0') {
        if (!env.JUDGE0_URL) throw new Error('RUNNER=judge0 also needs JUDGE0_URL');
        return createRunner(createJudge0Runner({ url: env.JUDGE0_URL, key: env.JUDGE0_KEY }));
    }
    throw new Error(`Unknown RUNNER "${env.RUNNER}". Use docker, judge0, or leave it empty.`);
}

module.exports = { createRunner, createRunnerFromEnv, describeResult, LANGUAGES };
