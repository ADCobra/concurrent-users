const { runInDocker } = require('./docker');
const { makeInput } = require('../library/sizes');
const { createJudge0Runner } = require('./judge0');
const { createQueueRunner } = require('./queue');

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
 * @param job has the language, the code, and either stdin or size. A size is
 *   { libraryId, size }, for an input too big to send around. measure asks for seconds and memoryKb.
 * @returns {{ enabled: boolean, run: (job) => Promise<{ status: string, stdout: string, output: string }> }}
 *   run never rejects: failures become output too. status is "ok", "error", "compile-error",
 *   "limit" or "output-limit", or "unavailable" when the program didn't get to run.
 */
function createRunner(execute, { maxAtOnce = MAX_AT_ONCE, maxWaiting = MAX_WAITING, metrics = null } = {}) {
    let active = 0;
    const waiting = [];

    // Limits how many programs run together, so that runs can't exhaust the machine.
    async function takeTurn() {
        if (active < maxAtOnce) active++;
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
            if (waiting.length >= maxWaiting) return unavailable('The code runner is busy. Try again soon.');
            const arrived = Date.now();
            await takeTurn();
            const started = Date.now();
            try {
                const result = await execute(job);
                // With a queue, the rest of the wait was there.
                const waited = (started - arrived) / 1000 + (result.waitedSeconds ?? 0);
                metrics?.runWaitSeconds.observe(waited);
                metrics?.runSeconds.observe({ language: job.language }, (Date.now() - arrived) / 1000 - waited);
                const { status, stdout, seconds, memoryKb } = result;
                return { status, stdout, seconds, memoryKb, output: describeResult(result) };
            } catch (e) {
                console.error('Code runner failed:', e.message);
                return unavailable('The code runner is not available right now. Try again soon.');
            } finally {
                endTurn();
            }
        },
    };
}

/** Finds what runs programs on this machine or on Judge0. Null when that is turned off. */
function findExecutor(name, env) {
    if (!name) return null;
    if (name === 'docker') return withSizes(runInDocker);
    if (name === 'judge0') {
        if (!env.JUDGE0_URL) throw new Error('judge0 also needs JUDGE0_URL');
        return withSizes(createJudge0Runner({ url: env.JUDGE0_URL, key: env.JUDGE0_KEY }));
    }
    throw new Error(`Unknown runner "${name}". Use docker, judge0 or queue, or leave it empty.`);
}

const withSizes = (execute) => (job) => execute(job.size ? { ...job, stdin: makeInput(job.size) } : job);

async function createRunnerFromEnv(env, metrics) {
    if (env.RUNNER !== 'queue') return createRunner(findExecutor(env.RUNNER, env), { metrics });
    if (!env.AMQP_URL) throw new Error('RUNNER=queue also needs AMQP_URL');
    const queue = await createQueueRunner({ url: env.AMQP_URL });
    // The workers decide how much runs at once, so here everything may wait together.
    return { ...createRunner(queue.execute, { maxAtOnce: 200, metrics }), stop: queue.stop };
}

module.exports = { createRunner, createRunnerFromEnv, describeResult, findExecutor, LANGUAGES };
