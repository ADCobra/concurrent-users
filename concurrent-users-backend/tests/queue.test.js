const assert = require('node:assert/strict');
const { after, before, describe, it } = require('node:test');
const { createRunnerFromEnv } = require('../src/runner');
const { startWorker } = require('../src/runner/queue');
const { until } = require('./helpers');

const { TEST_AMQP_URL } = process.env;

describe('the run queue', { skip: !TEST_AMQP_URL && 'needs TEST_AMQP_URL', timeout: 40_000 }, () => {
    let runner;
    const workers = [];
    const ran = { a: [], b: [] };
    /** Finishes when told to, for programs that say so. */
    const held = [];

    async function addWorker(name, maxAtOnce = 1) {
        const worker = await startWorker({
            url: TEST_AMQP_URL,
            maxAtOnce,
            execute: async (job) => {
                ran[name].push(job);
                if (job.code === 'broken worker') throw new Error('no Docker here');
                if (job.code === 'hold') await new Promise((resolve) => held.push(resolve));
                return { status: 'ok', stdout: `${name} ran ${job.stdin}`, stderr: '', exitCode: 0 };
            },
        });
        workers.push(worker);
        return worker;
    }
    before(async () => {
        runner = await createRunnerFromEnv({ RUNNER: 'queue', AMQP_URL: TEST_AMQP_URL });
    });
    after(async () => {
        held.forEach((finish) => finish());
        await Promise.all(workers.map((worker) => worker.stop()));
        await runner.stop();
    });
    const run = (code, stdin = '') => runner.run({ language: 'c', code, stdin });

    it('keeps programs until there is a worker', async () => {
        const early = run('x', '1');
        await addWorker('a');
        assert.equal((await early).stdout, 'a ran 1');
        assert.deepEqual(ran.a.at(-1), { language: 'c', code: 'x', stdin: '1' });
    });

    it('shares the work between workers', async () => {
        await addWorker('b');
        const jobs = [run('hold'), run('hold'), run('x', 'third')];
        await until(() => held.length === 2);
        assert.equal(ran.a.at(-1).code, 'hold');
        assert.equal(ran.b.at(-1).code, 'hold');
        held.splice(0).forEach((finish) => finish());
        assert.ok((await Promise.all(jobs)).every(({ status }) => status === 'ok'));
    });

    it('says so when a worker fails, and goes on', async () => {
        assert.equal((await run('broken worker')).status, 'unavailable');
        assert.equal((await run('x')).status, 'ok');
    });

    it('lets a worker finish before it stops', async () => {
        const job = run('hold');
        await until(() => held.length === 1);
        const stopping = Promise.all(workers.splice(0).map((worker) => worker.stop()));
        setTimeout(() => held.splice(0).forEach((finish) => finish()), 100);
        assert.equal((await job).status, 'ok');
        await stopping;
    });
});

it('needs an address for the queue', async () => {
    await assert.rejects(createRunnerFromEnv({ RUNNER: 'queue' }), /AMQP_URL/);
    await assert.rejects(createRunnerFromEnv({ RUNNER: 'nope' }), /Unknown runner/);
});
