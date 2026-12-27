const { randomUUID } = require('crypto');
const { createLimiter } = require('./limits');

const CACHE_SECONDS = 60 * 60;
const MAX_CACHED = 100;
/** Of a server's id, which is a UUID. */
const ID_LENGTH = 36;

/** Stands in when this is the only server. Nobody is listening, so sending does nothing. */
function createLocalCluster() {
    const limiters = new Map();
    const locks = new Set();
    const cache = new Map();
    return {
        id: randomUUID(),
        async open() {},
        async leave() {},
        /** Resolves to how many other servers got the message. */
        send: async () => 0,
        onReconnect() {},

        async allow(key, max, windowMs) {
            const rule = `${max}/${windowMs}`;
            if (!limiters.has(rule)) limiters.set(rule, createLimiter(max, windowMs));
            return limiters.get(rule)(key);
        },

        /** Resolves to a function that gives the lock back, or to null if someone else has it. */
        async lock(name) {
            if (locks.has(name)) return null;
            locks.add(name);
            return async () => void locks.delete(name);
        },

        async remember(key, value) {
            if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value);
            cache.set(key, { value, until: Date.now() + CACHE_SECONDS * 1000 });
        },
        async recall(key) {
            const entry = cache.get(key);
            return entry && entry.until > Date.now() ? entry.value : null;
        },
        async stop() {},
    };
}

// Gives a lock back only if it is still ours, because it may have expired in the meantime.
const UNLOCK = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0";

/** JSON, with Yjs updates and other bytes as base64. */
const encode = (message) =>
    JSON.stringify(message, function (key, value) {
        // Not value, because Buffers have already turned themselves into something else there.
        const raw = this[key];
        return raw instanceof Uint8Array ? { bytes: Buffer.from(raw).toString('base64') } : value;
    });
const decode = (text) =>
    JSON.parse(text, (key, value) =>
        typeof value?.bytes === 'string' ? new Uint8Array(Buffer.from(value.bytes, 'base64')) : value
    );

/**
 * Joins this server with others that use the same Redis. They tell each other what happens in
 * a space through a channel, and share rate limits, locks and a cache.
 *
 * If Redis goes away, every server carries on with the people it has, and catches up later.
 */
async function createRedisCluster({ url, onDelay = () => {} }) {
    const { createClient } = require('redis');
    const local = createLocalCluster();
    let isReady = false;
    const client = createClient({
        url,
        // Old messages are no use after an outage. See onReconnect.
        disableOfflineQueue: true,
        socket: {
            connectTimeout: 5_000,
            reconnectStrategy: (tries) =>
                isReady ? Math.min(100 * 2 ** tries, 3_000) : new Error('Could not reach Redis'),
        },
    });
    const subscriber = client.duplicate();
    let reconnected = () => {};
    let isDown = false;
    const isUp = () => client.isReady && subscriber.isReady;
    const handleReady = () => {
        if (!isReady || !isUp()) return;
        console.log('Found Redis again.');
        isDown = false;
        // Redis's client only takes up the channels that it had before.
        const again = [...missing].map(subscribe);
        missing.clear();
        Promise.all(again).then(() => reconnected());
    };
    client.on('ready', handleReady);
    subscriber.on('ready', handleReady);
    client.on('error', (e) => {
        if (!isDown) console.error('Lost Redis, so servers are on their own for now:', e.message);
        isDown = true;
    });
    subscriber.on('error', () => {});
    await Promise.all([client.connect(), subscriber.connect()]);
    isReady = true;

    /** Uses Redis, or this server's own version while Redis is away. */
    const withFallback = (name, action) => async (...args) => {
        try {
            return await action(...args);
        } catch {
            return local[name](...args);
        }
    };
    const channel = (spaceId) => `space:${spaceId}`;
    /** Space id to what gets its messages. */
    const listeners = new Map();
    /** Spaces that were opened while Redis was away. */
    const missing = new Set();
    async function subscribe(spaceId) {
        try {
            await subscriber.subscribe(channel(spaceId), listeners.get(spaceId));
        } catch {
            if (listeners.has(spaceId)) missing.add(spaceId);
        }
    }

    return {
        id: local.id,

        async open(spaceId, onMessage) {
            listeners.set(spaceId, (text) => {
                // Servers hear themselves too. Skipping that before reading it saves work.
                if (text.startsWith(local.id)) return;
                const { sentAt, ...message } = decode(text.slice(ID_LENGTH));
                const from = text.slice(0, ID_LENGTH);
                onDelay(Math.max(0, Date.now() - sentAt) / 1000);
                onMessage({ from, ...message });
            });
            await subscribe(spaceId);
        },
        async leave(spaceId) {
            listeners.delete(spaceId);
            missing.delete(spaceId);
            await subscriber.unsubscribe(channel(spaceId)).catch(() => {});
        },
        async send(spaceId, message) {
            try {
                const receivers = await client.publish(channel(spaceId), local.id + encode({ sentAt: Date.now(), ...message }));
                return Math.max(0, receivers - 1);
            } catch {
                return 0;
            }
        },
        /** Registers what to do after an outage, when messages may have been missed. */
        onReconnect: (action) => (reconnected = action),

        allow: withFallback('allow', async (key, max, windowMs) => {
            const window = `limit:${windowMs}:${Math.floor(Date.now() / windowMs)}:${key}`;
            const [count] = await client.multi().incr(window).pExpire(window, windowMs).exec();
            return count <= max;
        }),
        lock: withFallback('lock', async (name, maxMs) => {
            const key = `lock:${name}`;
            const mine = randomUUID();
            const got = await client.set(key, mine, { condition: 'NX', expiration: { type: 'PX', value: maxMs } });
            if (!got) return null;
            return () => client.eval(UNLOCK, { keys: [key], arguments: [mine] }).catch(() => {});
        }),
        remember: withFallback('remember', (key, value) =>
            client.set(`cache:${key}`, JSON.stringify(value), { expiration: { type: 'EX', value: CACHE_SECONDS } })
        ),
        recall: withFallback('recall', async (key) => JSON.parse(await client.get(`cache:${key}`))),

        async stop() {
            await Promise.allSettled([client.close(), subscriber.close()]);
        },
    };
}

module.exports = { createLocalCluster, createRedisCluster };
