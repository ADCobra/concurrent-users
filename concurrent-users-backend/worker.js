require('dotenv').config({ quiet: true });
const { findExecutor } = require('./src/runner');
const { startWorker } = require('./src/runner/queue');

/** Runs the programs that backends with RUNNER=queue put in the queue. */
async function main() {
    const { AMQP_URL, WORKER_RUNNER = 'docker', WORKER_MAX_AT_ONCE = 2 } = process.env;
    if (!AMQP_URL) throw new Error('A worker needs AMQP_URL');
    const execute = findExecutor(WORKER_RUNNER, process.env);
    const worker = await startWorker({ url: AMQP_URL, execute, maxAtOnce: Number(WORKER_MAX_AT_ONCE) });
    console.log(`Worker ready, with ${WORKER_RUNNER}, ${WORKER_MAX_AT_ONCE} at once`);

    let stopping = false;
    const stop = async () => {
        if (stopping) return;
        stopping = true;
        await worker.stop();
        process.exit(0);
    };
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
