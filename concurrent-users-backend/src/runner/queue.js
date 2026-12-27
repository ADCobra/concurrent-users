const { randomUUID } = require('crypto');

const JOBS = 'runs';
const REPLIES = 'amq.rabbitmq.reply-to';
/** A job that has waited this long is dropped, because whoever sent it has given up. */
const MAX_WAIT_MS = 60_000;
/** The longest wait, plus the longest that one program takes. */
const ANSWER_TIMEOUT_MS = MAX_WAIT_MS + 45_000;
const MAX_JOBS_WAITING = 200;
const RETRY_MS = 2_000;

const toBuffer = (value) => Buffer.from(JSON.stringify(value));
const declareJobs = (channel) =>
    channel.assertQueue(JOBS, {
        durable: true,
        messageTtl: MAX_WAIT_MS,
        maxLength: MAX_JOBS_WAITING,
        arguments: { 'x-overflow': 'reject-publish' },
    });

/**
 * Keeps a connection to RabbitMQ, and makes a new one whenever it drops.
 *
 * @param prepare sets up the channel of each new connection.
 */
async function stayConnected(url, prepare) {
    const amqp = require('amqplib');
    const state = { channel: null, stopped: false, connection: null };

    async function connect() {
        const connection = await amqp.connect(url, { timeout: 5_000 });
        connection.on('error', () => {});
        const channel = await connection.createConfirmChannel();
        channel.on('error', (e) => console.error('RabbitMQ closed the channel:', e.message));
        connection.on('close', () => {
            state.channel = null;
            if (!state.stopped) {
                console.error('Lost RabbitMQ. Trying again.');
                setTimeout(retry, RETRY_MS);
            }
        });
        await prepare(channel);
        Object.assign(state, { channel, connection });
    }
    function retry() {
        if (!state.stopped) connect().catch(() => setTimeout(retry, RETRY_MS));
    }

    await connect();
    return state;
}

/** Has programs run by workers, which take them from a queue. See worker.js. */
async function createQueueRunner({ url }) {
    /** Job id to what to do with its answer. */
    const waiting = new Map();
    const state = await stayConnected(url, async (channel) => {
        await declareJobs(channel);
        await channel.consume(
            REPLIES,
            (message) => waiting.get(message?.properties.correlationId)?.(JSON.parse(message.content)),
            { noAck: true }
        );
    });

    return {
        async execute(job) {
            if (!state.channel) throw new Error('RabbitMQ is not connected');
            const id = randomUUID();
            let timer;
            try {
                const answer = new Promise((resolve, reject) => {
                    waiting.set(id, resolve);
                    timer = setTimeout(() => reject(new Error('no worker answered')), ANSWER_TIMEOUT_MS);
                });
                answer.catch(() => {});
                await new Promise((resolve, reject) =>
                    state.channel.publish('', JOBS, toBuffer({ ...job, sentAt: Date.now() }), { correlationId: id, replyTo: REPLIES }, (e) =>
                        e ? reject(new Error('the queue is full')) : resolve()
                    )
                );
                const { error, result } = await answer;
                if (error) throw new Error(`the worker failed: ${error}`);
                return result;
            } finally {
                clearTimeout(timer);
                waiting.delete(id);
            }
        },
        async stop() {
            state.stopped = true;
            await state.connection.close().catch(() => {});
        },
    };
}

/**
 * Takes programs from the queue and runs them.
 *
 * RabbitMQ only forgets a job once it's acknowledged, which happens after it has run. If a
 * worker dies halfway, another one gets the job.
 */
async function startWorker({ url, execute, maxAtOnce }) {
    const running = new Set();
    const state = await stayConnected(url, async (channel) => {
        await declareJobs(channel);
        await channel.prefetch(maxAtOnce);
        await channel.consume(JOBS, (message) => {
            if (!message) return;
            const work = handle(channel, message).finally(() => running.delete(work));
            running.add(work);
        }, { consumerTag: 'worker' });
    });

    async function handle(channel, message) {
        const { correlationId, replyTo } = message.properties;
        let answer;
        try {
            const { sentAt, ...job } = JSON.parse(message.content);
            const waitedSeconds = Math.max(0, Date.now() - sentAt) / 1000;
            answer = { result: { ...(await execute(job)), waitedSeconds } };
        } catch (e) {
            answer = { error: e.message };
        }
        try {
            channel.sendToQueue(replyTo, toBuffer(answer), { correlationId });
            channel.ack(message);
        } catch {
            // The connection dropped, so RabbitMQ gives the job to someone else.
        }
    }

    return {
        /** Finishes what is running, and takes nothing new. */
        async stop() {
            state.stopped = true;
            const { channel, connection } = state;
            await channel?.cancel('worker').catch(() => {});
            await Promise.allSettled([...running]);
            // Closing the channel first sends what is still on its way out.
            await channel?.close().catch(() => {});
            await connection.close().catch(() => {});
        },
    };
}

module.exports = { createQueueRunner, startWorker };
