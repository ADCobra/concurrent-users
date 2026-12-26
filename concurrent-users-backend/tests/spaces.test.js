const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, describe, it } = require('node:test');
const { nextTimer } = require('../src/sockets');
const { openStore } = require('../src/store');
const { startServer, until } = require('./helpers');

describe('a space', () => {
    let server;
    const jobs = [];
    before(async () => {
        server = await startServer({
            execute: async (job) => {
                jobs.push(job);
                return { status: 'ok', stdout: 'output\n', stderr: '', exitCode: 0 };
            },
        });
    });
    after(() => server.stop());

    async function openSpace(...names) {
        const { body } = await server.post('/collab/createRoom', { name: 'Hanna' });
        const people = [await server.connect(body.collabId, body.token)];
        for (const name of names) {
            const joined = await server.post('/collab/joinRoom', { name, collabId: body.collabId });
            people.push(Object.assign(await server.connect(body.collabId, joined.body.token), { token: joined.body.token }));
        }
        await until(() => people.every((p) => p.state?.members.length === people.length), 'everyone to be listed');
        return { id: body.collabId, hostToken: body.token, people };
    }
    const memberId = (client, name) => client.state.members.find((m) => m.name === name).id;

    it('checks names and space ids', async () => {
        assert.equal((await server.post('/collab/createRoom', { name: ' a ' })).status, 400);
        assert.equal((await server.post('/collab/joinRoom', { name: 'Eddie', collabId: 'nope' })).status, 404);
        assert.equal((await server.post('/collab/joinRoom', { name: 'Eddie', collabId: { a: 1 } })).status, 404);
        const { id } = await openSpace();
        assert.equal((await server.connect(id, 'wrong')).joined.error, 'no-access');
    });

    it('merges edits made at the same time', async () => {
        const { people: [host, eddie] } = await openSpace('Eddie');
        host.code.insert(0, 'middle');
        await until(() => eddie.code.toString() === 'middle');
        host.code.insert(0, 'A');
        eddie.code.insert(6, 'B');
        await until(() => host.code.toString() === 'AmiddleB' && eddie.code.toString() === 'AmiddleB');
    });

    it('stops viewers from editing or running, but lets them chat', async () => {
        const { people: [host, vera] } = await openSpace('Vera');
        assert.deepEqual(await host.send('set-role', { id: memberId(host, 'Vera'), role: 'viewer' }), { ok: true });
        vera.code.insert(0, 'sneaky');
        assert.equal((await vera.lastEdit).error, 'not-allowed');
        assert.equal((await vera.send('run')).error, 'not-allowed');
        assert.equal((await vera.send('chat', { text: 'hi' })).ok, true);
        await until(() => host.chat.length === 1);
        assert.equal(host.chat[0].name, 'Vera');
        assert.equal(host.code.toString(), '');
    });

    it('keeps host controls to the host', async () => {
        const { people: [host, eddie] } = await openSpace('Eddie');
        const hostId = memberId(host, 'Hanna');
        for (const [event, payload] of [
            ['set-role', { id: memberId(host, 'Eddie'), role: 'host' }],
            ['remove', { id: hostId }],
            ['set-problem', { problem: 'x' }],
            ['timer', { action: 'start', minutes: 5 }],
            ['set-joining', { joining: 'closed' }],
        ]) {
            assert.equal((await eddie.send(event, payload)).error, 'not-allowed', event);
        }
        assert.equal((await host.send('remove', { id: hostId })).error, 'not-allowed');
        assert.equal((await host.send('set-role', { id: memberId(host, 'Eddie'), role: 'removed' })).error, 'invalid');
    });

    it('keeps a removed person out', async () => {
        const { id, people: [host, eddie] } = await openSpace('Eddie');
        const gone = new Promise((resolve) => eddie.socket.on('disconnect', resolve));
        assert.equal((await host.send('remove', { id: memberId(host, 'Eddie') })).ok, true);
        await gone;
        await until(() => host.state.members.length === 1 && host.state.joining === 'closed');
        assert.equal((await server.connect(id, eddie.token)).joined.error, 'removed');
        const again = await server.post('/collab/joinRoom', { name: 'Eddie2', collabId: id });
        assert.deepEqual([again.status, again.body.error], [403, 'closed']);
        assert.equal((await server.post('/collab/joinRoom', { name: 'Eddie', collabId: id, token: eddie.token })).body.error, 'removed');
    });

    it('gives new people the role the host chose', async () => {
        const { id, people: [host] } = await openSpace();
        await host.send('set-joining', { joining: 'viewer' });
        const { body } = await server.post('/collab/joinRoom', { name: 'Vera', collabId: id });
        await server.connect(id, body.token);
        await until(() => host.state.members.some((m) => m.role === 'viewer'));
    });

    it('runs the shared code and input, and shows everyone the output', async () => {
        const { people: [host, eddie] } = await openSpace('Eddie');
        host.code.insert(0, 'print(input())');
        host.doc.getText('input').insert(0, '42');
        host.doc.getMap('settings').set('language', 'python');
        assert.equal((await host.send('run')).ok, true);
        await until(() => eddie.state.run?.running === false);
        assert.deepEqual(jobs.at(-1), { language: 'python', code: 'print(input())', stdin: '42' });
        assert.equal(eddie.state.run.output, 'output\n');
        assert.equal(eddie.state.run.by, 'Hanna');
    });

    it('survives malformed messages', async () => {
        const { people: [host, eddie] } = await openSpace('Eddie');
        for (const event of ['edit', 'awareness', 'chat', 'set-role', 'timer', 'nonsense']) {
            host.socket.emit(event, null);
            host.socket.emit(event, Buffer.from([255, 255, 255]));
            host.socket.emit(event, 'text', 'not a callback');
        }
        eddie.code.insert(0, 'still working');
        await until(() => host.code.toString() === 'still working');
    });

    it('lets only the host replay the session', async () => {
        const { id, hostToken, people: [host, eddie] } = await openSpace('Eddie');
        host.code.insert(0, 'first');
        await host.lastEdit;
        await host.send('chat', { text: 'done' });
        const playback = (token) =>
            fetch(`${server.url}/collab/playback/${id}`, { headers: { Authorization: `Bearer ${token}` } });
        assert.equal((await playback(eddie.token)).status, 403);
        const { events } = await (await playback(hostToken)).json();
        assert.deepEqual(events.map((e) => e.kind).filter((k) => k !== 'joined'), ['edit', 'chat']);
        assert.ok(events.every((e, i) => i === 0 || e.at >= events[i - 1].at));
    });
});

it('keeps everything after a restart', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'concusers-'));
    const dataDir = path.join(dir, 'db');
    try {
        let server = await startServer({ store: await openStore({ dataDir }) });
        const { body: { collabId, token } } = await server.post('/collab/createRoom', { name: 'Hanna' });
        const host = await server.connect(collabId, token);
        host.code.insert(0, 'saved');
        await host.lastEdit;
        await host.send('chat', { text: 'hello' });
        await host.send('set-problem', { problem: 'Reverse a list' });
        host.code.insert(5, '!');
        await host.lastEdit;
        await server.stop();

        server = await startServer({ store: await openStore({ dataDir }) });
        const back = await server.connect(collabId, token);
        await until(() => back.state);
        assert.equal(back.code.toString(), 'saved!');
        assert.equal(back.joined.chat[0].text, 'hello');
        assert.equal(back.state.problem, 'Reverse a list');
        assert.equal(back.state.members[0].role, 'host');

        back.socket.disconnect();
        await until(async () => (await server.store.getEvents(collabId)).at(-1).kind === 'left');
        await server.store.deleteSpacesUnusedSince(Date.now() + 1);
        assert.equal(await server.store.getSpace(collabId), null);
        await server.stop();
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

it('works out timer changes', () => {
    const started = nextTimer(null, { action: 'start', minutes: 10 }, 1_000);
    assert.deepEqual(started, { endsAt: 601_000, remainingMs: null });
    const paused = nextTimer(started, { action: 'pause' }, 301_000);
    assert.deepEqual(paused, { endsAt: null, remainingMs: 300_000 });
    assert.equal(nextTimer(paused, { action: 'resume' }, 500_000).endsAt, 800_000);
    assert.equal(nextTimer(paused, { action: 'clear' }, 0), null);
    for (const minutes of [0, -1, NaN, 'x', Infinity]) {
        assert.equal(nextTimer(null, { action: 'start', minutes }, 0), undefined);
    }
});
