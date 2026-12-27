const http = require('http');
const { createHttpApp } = require('./http');
const { attachSockets } = require('./sockets');
const { createSpaces } = require('./spaces');

/** Puts the API and the live connection on one server, since most hosts give only one port. */
function createServer({ store, runner, getIceServers }) {
    const spaces = createSpaces(store);
    const server = http.createServer(createHttpApp({ spaces, store, runner }));
    const io = attachSockets(server, { spaces, runner, getIceServers });

    return {
        server,
        /** Saves everything and stops. */
        async close() {
            await io.close();
            await spaces.saveAll();
            await store.close();
        },
    };
}

module.exports = { createServer };
