const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const net = require('node:net');
const { after, before, describe, it } = require('node:test');
const Y = require('yjs');
const { createLocalCluster, createRedisCluster } = require('../src/cluster');
const { openStore } = require('../src/store');
const { startServer, until } = require('./helpers');

const { TEST_REDIS_URL, TEST_DATABASE_URL } = process.env;
const HEARTBEAT_MS = 200;

/** Passes messages between servers directly, for when there is no Redis to test with. */
function createDirectNetwork() {
    const members = new Map();
    const shared = createLocalCluster();
    return function join() {
        const id = randomUUID();
        const spaces = new Map();
        members.set(id, spaces);
        return {
            ...shared,
            id,
            open: async (spaceId, onMessage) => void spaces.set(spaceId, onMessage),
            leave: async (spaceId) => void spaces.delete(spaceId),
            async send(spaceId, message) {
                if (!members.has(id)) return 0;
                const others = [...members].filter(([other, open]) => other !== id && open.has(spaceId));
                for (const [, open] of others) open.get(spaceId)({ from: id, ...structuredClone(message) });
                return others.length;
            },
            stop: async () => void members.delete(id),
        };
    };
}
const joinCluster = TEST_REDIS_URL ? () => createRedisCluster({ url: TEST_REDIS_URL }) : createDirectNetwork();

/** Passes everything on to Redis, until it's cut. */
async function startProxy(target) {
    const { hostname, port } = new URL(target);
    const sockets = new Set();
    let isCut = false;
    const server = net.createServer((near) => {
        if (isCut) return near.destroy();
        const far = net.connect(port, hostname);
        for (const socket of [near, far]) {
            sockets.add(socket);
            socket.on('error', () => {});
            socket.on('close', () => {
                sockets.delete(socket);
                near.destroy();
                far.destroy();
            });
        }
        near.pipe(far).pipe(near);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return {
        url: `redis://127.0.0.1:${server.address().port}`,
        cut() {
            isCut = true;
            sockets.forEach((socket) => socket.destroy());
        },
        mend: () => (isCut = false),
        close: () => new Promise((resolve) => server.close(resolve)),
    };
}

describe(`several servers, ${TEST_REDIS_URL ? 'through Redis' : 'without Redis'}`, { timeout: 40_000 }, () => {
    let store;
    let servers;
    let finish = null;
    const jobs = [];
    // Waits for the test, so that it can look at a run halfway.
    const execute = async (job) => {
        jobs.push(job);
        if (job.stdin === 'wait') await new Promise((resolve) => (finish = resolve));
        return { status: 'ok', stdout: 'done', stderr: '', exitCode: 0 };
    };

    before(async () => {
        const opened = await openStore({ databaseUrl: TEST_DATABASE_URL });
        store = { ...opened, close: async () => {}, reallyClose: opened.close };
        const clusters = [await joinCluster(), await joinCluster()];
        servers = await Promise.all(
            clusters.map((cluster) => startServer({ store, cluster, execute, heartbeatMs: HEARTBEAT_MS }))
        );
    });
    after(async () => {
        await Promise.all(servers.map((server) => server.stop()));
        await store.reallyClose();
    });

    /** Hanna is on the first server and everyone else on the second. */
    async function openSpace(...names) {
        const { body } = await servers[0].post('/collab/createRoom', { name: 'Hanna' });
        const people = [await servers[0].connect(body.collabId, body.token)];
        for (const name of names) {
            const joined = await servers[1].post('/collab/joinRoom', { name, collabId: body.collabId });
            people.push(await servers[1].connect(body.collabId, joined.body.token));
        }
        await until(() => people.every((p) => p.state?.members.length === people.length), 'everyone to be listed');
        return { id: body.collabId, token: body.token, people };
    }
    const memberId = (client, name) => client.state.members.find((m) => m.name === name).id;

    it('merge edits, and pass on chat and cursors', async () => {
        const { id, people: [hanna, eddie] } = await openSpace('Eddie');
        hanna.code.insert(0, 'left');
        eddie.code.insert(0, 'right');
        await until(() => hanna.code.length === 9 && hanna.code.toString() === eddie.code.toString());

        await eddie.send('chat', { text: 'hello' });
        await until(() => hanna.chat.length === 1 && eddie.chat.length === 1);
        assert.equal(hanna.chat[0].name, 'Eddie');
        eddie.socket.emit('awareness', Buffer.from([1, 2, 3]));
        await until(() => hanna.received.some(([event, data]) => event === 'awareness' && data.length === 3));

        // Each edit is saved once, by the server that got it.
        await until(async () => (await store.getEvents(id)).filter(({ kind }) => kind === 'edit').length === 2);
    });

    it('let a host manage people on another server', async () => {
        const { id, token, people: [hanna, eddie, vera] } = await openSpace('Eddie', 'Vera');
        await hanna.send('set-role', { id: memberId(hanna, 'Eddie'), role: 'viewer' });
        await until(() => eddie.state.members.find(({ name }) => name === 'Eddie').role === 'viewer');
        assert.equal((await eddie.send('edit', Y.encodeStateAsUpdate(eddie.doc))).error, 'not-allowed');

        const removed = new Promise((resolve) => vera.socket.on('removed', resolve));
        await hanna.send('remove', { id: memberId(hanna, 'Vera') });
        await removed;
        await until(() => hanna.state.members.length === 2 && eddie.state.joining === 'closed');

        const laptop = await servers[1].connect(id, token);
        const reset = new Promise((resolve) => laptop.socket.on('access-reset', resolve));
        await hanna.send('reset-access', { token: randomUUID() });
        await reset;
        assert.equal((await hanna.send('chat', { text: 'still here' })).ok, true);
    });

    it('keep settings that change on both at once', async () => {
        const { people: [hanna, eddie] } = await openSpace('Eddie');
        await hanna.send('set-role', { id: memberId(hanna, 'Eddie'), role: 'host' });
        await until(() => eddie.state.members.every(({ role }) => role === 'host'));
        await Promise.all([
            hanna.send('set-problem', { problem: 'Sort it' }),
            eddie.send('set-joining', { joining: 'viewer' }),
            hanna.send('timer', { action: 'start', minutes: 5 }),
        ]);
        await until(() =>
            [hanna, eddie].every(({ state }) => state.problem === 'Sort it' && state.joining === 'viewer' && state.timer)
        );
    });

    it('run the code once, and show it to everyone, also those who come later', async () => {
        const { id, token, people: [hanna, eddie] } = await openSpace('Eddie');
        hanna.doc.getText('input').insert(0, 'wait');
        await until(() => eddie.doc.getText('input').length === 4);
        jobs.length = 0;
        assert.equal((await hanna.send('run')).ok, true);
        await until(() => eddie.state.run?.running && finish);
        assert.equal(eddie.state.run.server, undefined);
        assert.equal((await eddie.send('run')).error, 'already-running');
        const later = await servers[1].connect(id, token);
        await until(() => later.state?.run?.running);
        finish();
        await until(() => [hanna, eddie, later].every(({ state }) => state.run?.output === 'done'));
        assert.equal(jobs.length, 1);
        finish = null;
        assert.equal((await eddie.send('run')).ok, true);
        await until(() => finish);
        finish();
    });

    it('connect a voice call', async () => {
        const { id, token, people: [hanna, eddie] } = await openSpace('Eddie');
        assert.deepEqual((await hanna.send('call-join')).peers, []);
        await until(() => eddie.state.call.length === 1);
        assert.deepEqual((await eddie.send('call-join')).peers, [hanna.socket.id]);
        await until(() => hanna.state.call.length === 2);
        const signal = new Promise((resolve) => hanna.socket.on('call-signal', resolve));
        assert.equal((await eddie.send('call-signal', { to: hanna.socket.id, signal: { hello: 1 } })).ok, true);
        assert.deepEqual(await signal, { from: eddie.socket.id, signal: { hello: 1 } });

        // Joining from a second device on another server moves the call there.
        const laptop = await servers[1].connect(id, token);
        await laptop.send('call-join');
        const inCall = [eddie.socket.id, laptop.socket.id].sort().join();
        await until(() => [hanna, eddie].every(({ state }) => state.call.map(({ id }) => id).sort().join() === inCall));
    });

    it('share locks, limits and answers', async () => {
        const [a, b] = [await joinCluster(), await joinCluster()];
        const name = `test-${a.id}-${Date.now()}`;
        const release = await a.lock(name, 5_000);
        assert.equal(await b.lock(name, 5_000), null);
        await release();
        assert.ok(await b.lock(name, 5_000));
        // The window could end between two of these, which would give a few more.
        const allowed = [];
        for (let i = 0; i < 6; i++) allowed.push(await [a, b][i % 2].allow(name, 3, 60 * 60_000));
        assert.deepEqual(allowed, [true, true, true, false, false, false]);
        assert.equal(await b.recall(name), null);
        await a.remember(name, { answer: 1 });
        assert.deepEqual(await b.recall(name), { answer: 1 });
        await Promise.all([a.stop(), b.stop()]);
    });

    it('save what another server got just before it crashed', async () => {
        const { id, people: [hanna, eddie] } = await openSpace('Eddie');
        const cluster = await joinCluster();
        const crashing = await startServer({
            cluster,
            heartbeatMs: HEARTBEAT_MS,
            // It never gets to save its edits.
            store: { ...store, addEvent: async () => {} },
        });
        const { body } = await crashing.post('/collab/joinRoom', { name: 'Carl', collabId: id });
        const carl = await crashing.connect(id, body.token);
        await until(() => hanna.state.members.length === 3);
        carl.code.insert(0, 'last words');
        await until(() => eddie.code.toString() === 'last words');
        await cluster.stop();
        await until(() => hanna.state.members.length === 2, 'the crashed server to be noticed');
        await until(async () => {
            const doc = new Y.Doc();
            for (const { kind, update } of await store.getEvents(id)) {
                if (kind === 'edit') Y.applyUpdate(doc, new Uint8Array(update));
            }
            return doc.getText('code').toString() === 'last words';
        });
        await crashing.stop();
    });

    it('carry on without Redis, and catch up later', { skip: !TEST_REDIS_URL && 'needs TEST_REDIS_URL' }, async (t) => {
        const proxy = await startProxy(TEST_REDIS_URL);
        const cluster = await createRedisCluster({ url: proxy.url });
        const third = await startServer({ store, cluster, heartbeatMs: HEARTBEAT_MS });
        t.after(async () => {
            await third.stop();
            await proxy.close();
        });
        const { id, token, people: [hanna] } = await openSpace();
        const laptop = await third.connect(id, token);
        await until(() => hanna.state.members[0].clientIds.length === 2);

        proxy.cut();
        await until(() => hanna.state.members[0].clientIds.length === 1);
        hanna.code.insert(0, 'here ');
        laptop.code.insert(0, 'there ');
        assert.equal((await laptop.lastEdit).ok, true);
        assert.equal((await laptop.send('set-problem', { problem: 'Written alone' })).ok, true);
        await hanna.send('chat', { text: 'anyone?' });
        await laptop.send('chat', { text: 'me' });
        assert.equal((await hanna.send('run')).ok, true);
        await until(() => hanna.state.run?.output === 'done');
        // Opening a space doesn't wait for Redis either.
        const { body } = await third.post('/collab/createRoom', { name: 'Olga' });
        assert.equal((await third.connect(body.collabId, body.token)).joined.ok, true);

        proxy.mend();
        await until(() => hanna.code.length === 11 && hanna.code.toString() === laptop.code.toString(), 'the edits to merge');
        await until(() => hanna.state.members[0].clientIds.length === 2);
        await until(() => hanna.state.problem === 'Written alone');
        await until(() => laptop.state.run?.output === 'done');
        await until(() => [hanna, laptop].every(({ chat }) => chat.length === 2));
    });
});
