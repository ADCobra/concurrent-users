const { io } = require('socket.io-client');
const Y = require('yjs');
const { createServer } = require('../src/app');
const { createIceServers } = require('../src/ice');
const { createRunner } = require('../src/runner');
const { openStore } = require('../src/store');

/** Starts a server on a free port. Set TEST_DATABASE_URL to test against Postgres. */
async function startServer({ store, execute = null, ...options } = {}) {
    store ??= await openStore({ databaseUrl: process.env.TEST_DATABASE_URL });
    const app = createServer({
        store,
        runner: createRunner(execute),
        getIceServers: createIceServers(),
        ...options,
    });
    await new Promise((resolve) => app.server.listen(0, resolve));
    const url = `http://127.0.0.1:${app.server.address().port}`;
    const clients = [];

    async function post(path, body) {
        const resp = await fetch(url + path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        return { status: resp.status, body: await resp.json() };
    }

    /** Opens a space the way the browser app does. */
    async function connect(collabId, token) {
        const socket = io(url, { transports: ['websocket'], reconnection: false });
        clients.push(socket);
        const doc = new Y.Doc();
        const client = { socket, doc, state: null, chat: [], received: [], code: doc.getText('code') };
        socket.onAny((...message) => client.received.push(message));
        socket.on('state', (state) => (client.state = state));
        socket.on('chat', (message) => client.chat.push(message));
        socket.on('edit', (update) => Y.applyUpdate(doc, new Uint8Array(update), 'remote'));
        await new Promise((resolve) => socket.on('connect', resolve));
        client.joined = await socket.emitWithAck('join', {
            collabId, token, clientId: doc.clientID, stateVector: Y.encodeStateVector(doc),
        });
        if (client.joined.ok) Y.applyUpdate(doc, new Uint8Array(client.joined.update), 'remote');
        doc.on('update', (update, origin) => {
            if (origin !== 'remote') client.lastEdit = socket.emitWithAck('edit', update);
        });
        client.send = (event, payload) => socket.emitWithAck(event, payload);
        return client;
    }

    return {
        url, store, post, connect,
        async stop() {
            clients.forEach((socket) => socket.disconnect());
            await app.close();
        },
    };
}

async function until(check, message = 'condition') {
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
        if (await check()) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`Timed out waiting for ${message}`);
}

module.exports = { startServer, until };
