require('dotenv').config({ quiet: true });
const path = require('path');
const { createServer } = require('./src/app');
const { createLocalCluster, createRedisCluster } = require('./src/cluster');
const { createIceServers } = require('./src/ice');
const { createMetrics } = require('./src/metrics');
const { createRunnerFromEnv } = require('./src/runner');
const { openStore } = require('./src/store');

const DAY_MS = 24 * 60 * 60 * 1000;

async function main() {
    const { env } = process;
    const { DATABASE_URL, REDIS_URL, PORT = 4000, SPACE_RETENTION_DAYS = 30, TURN_KEY_ID, TURN_KEY_API_TOKEN } = env;
    const retentionDays = Number(SPACE_RETENTION_DAYS);
    if (!(retentionDays > 0)) throw new Error('SPACE_RETENTION_DAYS must be a number above 0');
    // The local database is a folder that only one server can use.
    if (REDIS_URL && !DATABASE_URL) throw new Error('REDIS_URL is for several servers, which also need DATABASE_URL');
    const metrics = createMetrics();
    const runner = await createRunnerFromEnv(env, metrics);
    const cluster = REDIS_URL
        ? await createRedisCluster({ url: REDIS_URL, onDelay: (seconds) => metrics.clusterDelaySeconds.observe(seconds) })
        : createLocalCluster();
    const store = await openStore({
        databaseUrl: DATABASE_URL,
        dataDir: path.join(__dirname, 'data', 'db'),
    });

    const deleteOldSpaces = () =>
        store
            .deleteSpacesUnusedSince(Date.now() - retentionDays * DAY_MS)
            .catch((e) => console.error('Could not delete old spaces:', e.message));
    await deleteOldSpaces();
    setInterval(deleteOldSpaces, DAY_MS).unref();

    const getIceServers = createIceServers({ keyId: TURN_KEY_ID, apiToken: TURN_KEY_API_TOKEN });
    const { server, close } = createServer({ store, runner, getIceServers, cluster, metrics, env });
    server.listen(PORT, () => {
        console.log(`ConcUsers backend listening on ${PORT}`);
        console.log(`Saving spaces to ${DATABASE_URL ? 'Postgres' : 'the local ./data folder'}`);
        console.log(`Running code: ${env.RUNNER || 'off'}`);
        console.log(`Sharing spaces with other servers: ${REDIS_URL ? 'through Redis' : 'off'}`);
        console.log(`AI assistant: ${env.ASSISTANT_URL || 'off'}`);
        console.log(`Voice calls: ${TURN_KEY_ID ? 'with a relay for strict networks' : 'direct only'}`);
    });

    let stopping = false;
    const stop = async () => {
        if (stopping) return;
        stopping = true;
        await close();
        process.exit(0);
    };
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
