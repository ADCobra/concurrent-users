const http = require('http');
const { Server } = require('socket.io');
const { createAssistant } = require('./assistant');
const { createLocalCluster } = require('./cluster');
const { createHttpApp } = require('./http');
const { createMetrics } = require('./metrics');
const { attachSockets, createOutput } = require('./sockets');
const { createSpaces } = require('./spaces');

/**
 * Puts the API and the live connection on one server, since most hosts give only one port.
 *
 * @param env has ASSISTANT_URL, ASSISTANT_TOKEN and METRICS_TOKEN, which are all optional.
 */
function createServer({
    store: untimedStore,
    runner,
    getIceServers,
    cluster = createLocalCluster(),
    metrics = createMetrics(),
    env = {},
    heartbeatMs,
}) {
    const store = metrics.timeQueries(untimedStore);
    // socket.io takes its own requests before the app sees them.
    const server = http.createServer((req, res) => app(req, res));
    const io = new Server(server, { cors: { origin: '*' }, maxHttpBufferSize: 1_000_000 });
    const spaces = createSpaces({ store, cluster, output: createOutput(io), heartbeatMs });
    const assistant = createAssistant({
        url: env.ASSISTANT_URL,
        token: env.ASSISTANT_TOKEN,
        store,
        cluster,
        runner,
        metrics,
    });
    const app = createHttpApp({ spaces, store, runner, cluster, metrics, env });
    attachSockets(io, { spaces, cluster, runner, assistant, getIceServers, metrics });
    metrics.gauge('connections', 'People connected to this server, counting each tab', () => io.of('/').sockets.size);
    metrics.gauge('open_spaces', 'Spaces in memory on this server', () => spaces.open.size);

    return {
        server,
        /** Saves everything and stops. */
        async close() {
            await io.close();
            await spaces.close();
            await runner.stop?.();
            await cluster.stop();
            await store.close();
        },
    };
}

module.exports = { createServer };
