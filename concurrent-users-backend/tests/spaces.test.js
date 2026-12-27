const assert = require('node:assert/strict');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, describe, it } = require('node:test');
const Y = require('yjs');
const { nextTimer } = require('../src/sockets');
const { openStore } = require('../src/store');
const { startServer, until } = require('./helpers');

describe('a space', () => {
    let server;
    const jobs = [];
    before(async () => {
        server = await startServer({
            // Stands in for a program that prints its input backwards.
            execute: async (job) => {
                jobs.push(job);
                if (job.code === 'broken') return { status: 'compile-error', stdout: '', stderr: job.stdin, exitCode: 1 };
                return { status: 'ok', stdout: `${[...job.stdin].reverse().join('')}\n`, stderr: '', exitCode: 0 };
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
            ['set-tests', { tests: [] }],
            ['library'],
            ['use-problem', { id: 'way-out' }],
            ['host-sync', { stateVector: Y.encodeStateVector(new Y.Doc()) }],
            ['host-edit', Y.encodeStateAsUpdate(new Y.Doc())],
            ['reset-access', { token: 'x'.repeat(32) }],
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
        assert.equal(eddie.state.run.output, '24\n');
        assert.equal(eddie.state.run.by, 'Hanna');
    });

    it('checks the code against the tests, and keeps hidden ones secret', async () => {
        const { id, people: [host, eddie] } = await openSpace('Eddie');
        const tests = [
            { input: 'abc', expected: 'cba', hidden: false },
            { input: 'abc', expected: 'wrong', hidden: false },
            { input: 'SECRET', expected: 'TERCES  \n\n', hidden: true },
        ];
        assert.equal((await host.send('set-tests', { tests })).ok, true);
        assert.equal((await eddie.send('run')).ok, true);
        const finished = (person) => person.state.run?.running === false && person.state.run.tests.length === 3;
        await until(() => finished(host) && finished(eddie));
        const passed = (person) => person.state.tests.map((test) => person.state.run.tests.find((r) => r.id === test.id).passed);
        assert.deepEqual(passed(host), [true, false, true]);
        assert.deepEqual(passed(eddie), [true, false, true]);
        assert.equal(eddie.state.run.tests.find((r) => r.id === eddie.state.tests[1].id).output, 'cba\n');
        assert.deepEqual(Object.keys(eddie.state.tests[2]), ['id', 'hidden']);
        assert.equal(eddie.state.run.output, null, 'the empty input box should not have run');

        // Someone who joins after the run gets the same view.
        const { body } = await server.post('/collab/joinRoom', { name: 'Late', collabId: id });
        const late = await server.connect(id, body.token);
        await until(() => late.state);
        assert.deepEqual(passed(late), [true, false, true]);
        for (const person of [eddie, late]) {
            assert.doesNotMatch(JSON.stringify([person.received, person.joined]), /SECRET|TERCES/);
        }
        assert.match(JSON.stringify(host.state), /SECRET.*TERCES/);
    });

    it("doesn't count a result for a test that has changed", async () => {
        const { people: [host] } = await openSpace();
        await host.send('set-tests', { tests: [{ input: '1', expected: '1' }, { input: '2', expected: '2', hidden: true }] });
        await host.send('run');
        await until(() => host.state.run?.running === false);
        const [first, second] = host.state.tests;
        const sent = [{ ...first, expected: 'one' }, { ...second, hidden: false }];
        assert.equal((await host.send('set-tests', { tests: sent })).ok, true);
        await until(() => host.state.tests[0].expected === 'one');
        assert.deepEqual(host.state.run.tests.map((result) => result.id), [second.id]);
        for (const bad of [null, [null], [{ input: 1, expected: '' }], Array(21).fill(first), [{ ...first, input: 'x'.repeat(10_001) }]]) {
            assert.equal((await host.send('set-tests', { tests: bad })).error, 'invalid');
        }
    });

    it("stops at a compile error, without showing a hidden test's input", async () => {
        const { people: [host, eddie] } = await openSpace('Eddie');
        host.code.insert(0, 'broken');
        await host.lastEdit;
        const run = async (tests, error) => {
            await host.send('set-tests', { tests });
            await host.send('run');
            await until(() => eddie.state.run?.running === false && error.test(eddie.state.run.error));
            assert.deepEqual(eddie.state.run.tests, []);
        };
        const before = jobs.length;
        const hidden = { input: 'SECRET', expected: '', hidden: true };
        await run([{ input: 'visible', expected: '' }, hidden], /Compilation failed\nvisible/);
        assert.equal(jobs.length, before + 1);
        // With only hidden tests, the empty input box shows whether the code compiles.
        host.doc.getText('input').insert(0, 'box');
        await host.lastEdit;
        await run([hidden], /Compilation failed\nbox/);
        assert.doesNotMatch(JSON.stringify(eddie.received), /SECRET/);
    });

    it('starts over with a problem from the library', async () => {
        const { people: [host, eddie] } = await openSpace('Eddie');
        host.code.insert(0, 'old code');
        host.doc.getText('input').insert(0, 'old input');
        host.doc.getMap('settings').set('language', 'python');
        await host.lastEdit;
        await host.send('run');
        const { problems } = await host.send('library');
        const { id, title, starters, tests } = problems[0];
        assert.equal((await host.send('use-problem', { id: 'nope' })).error, 'invalid');
        assert.equal((await host.send('use-problem', { id })).ok, true);
        await until(() => eddie.state.problem.startsWith(title) && eddie.code.toString() === starters.python);
        assert.equal(host.code.toString(), starters.python);
        assert.equal(eddie.doc.getText('input').toString(), '');
        assert.equal(eddie.state.run, null);
        assert.deepEqual(eddie.state.starters, starters);
        assert.deepEqual(host.state.tests.map(({ id: _, ...test }) => test), tests);
        assert.ok(eddie.state.tests.every((test) => test.hidden === !('input' in test)));

        eddie.doc.getMap('settings').set('language', 'cobol');
        await eddie.lastEdit;
        assert.equal((await host.send('use-problem', { id })).ok, true);
        await until(() => eddie.code.toString() === starters.javascript);
    });

    it("shares hosts' notes only with hosts", async () => {
        const { id, hostToken, people: [host, eddie] } = await openSpace('Eddie');
        const sync = async (person, notes) => {
            const reply = await person.send('host-sync', { stateVector: Y.encodeStateVector(notes) });
            if (reply.ok) Y.applyUpdate(notes, new Uint8Array(reply.update));
            return reply;
        };
        const notes = new Y.Doc();
        await sync(host, notes);
        notes.getText('notes').insert(0, 'PRIVATE');
        assert.equal((await host.send('host-edit', Y.encodeStateAsUpdate(notes))).ok, true);
        assert.equal((await sync(eddie, new Y.Doc())).error, 'not-allowed');
        assert.ok(!eddie.received.some(([event]) => event === 'host-edit'));

        // A new host gets the notes so far, and then every change.
        await host.send('set-role', { id: memberId(host, 'Eddie'), role: 'host' });
        const theirs = new Y.Doc();
        assert.equal((await sync(eddie, theirs)).ok, true);
        assert.equal(theirs.getText('notes').toString(), 'PRIVATE');
        eddie.socket.on('host-edit', (update) => Y.applyUpdate(theirs, new Uint8Array(update)));
        notes.getText('notes').insert(0, 'VERY ');
        await host.send('host-edit', Y.encodeStateAsUpdate(notes));
        await until(() => theirs.getText('notes').toString() === 'VERY PRIVATE');

        const replay = await fetch(`${server.url}/collab/playback/${id}`, { headers: { Authorization: `Bearer ${hostToken}` } });
        assert.ok((await replay.json()).events.every((event) => event.kind !== 'host-edit'));
    });

    it('lets the host in on another device, until they reset the link', async () => {
        const { id, hostToken, people: [host, eddie] } = await openSpace('Eddie');
        const check = (token) => server.post('/collab/hostAccess', { collabId: id, token });
        assert.deepEqual((await check(hostToken)).body, { name: 'Hanna' });
        assert.equal((await check(eddie.token)).body.error, 'old-host-link');
        const laptop = await server.connect(id, hostToken);
        await until(() => host.state.members.find((m) => m.name === 'Hanna').clientIds.length === 2);

        const reset = new Promise((resolve) => laptop.socket.on('access-reset', resolve));
        assert.equal((await host.send('reset-access', { token: 'short' })).error, 'invalid');
        const newToken = randomBytes(24).toString('base64url');
        assert.equal((await host.send('reset-access', { token: newToken })).ok, true);
        await reset;
        await until(() => host.state.members.find((m) => m.name === 'Hanna').clientIds.length === 1);
        assert.equal((await check(hostToken)).status, 403);
        assert.equal((await server.connect(id, hostToken)).joined.error, 'no-access');
        assert.equal((await server.connect(id, newToken)).joined.ok, true);
        assert.equal((await host.send('chat', { text: 'still here' })).ok, true);
    });

    it('introduces the people in a voice call to each other', async () => {
        const { id, hostToken, people: [host, eddie, vera] } = await openSpace('Eddie', 'Vera');
        assert.deepEqual((await host.send('call-join')).peers, []);
        const joined = await eddie.send('call-join');
        assert.deepEqual(joined.peers, [host.socket.id]);
        assert.match(joined.iceServers[0].urls[0], /^stun:/);

        const signal = new Promise((resolve) => host.socket.on('call-signal', resolve));
        assert.equal((await eddie.send('call-signal', { to: host.socket.id, signal: { hello: 1 } })).ok, true);
        assert.deepEqual(await signal, { from: eddie.socket.id, signal: { hello: 1 } });
        assert.equal((await vera.send('call-signal', { to: host.socket.id, signal: {} })).error, 'not-in-call');
        assert.equal((await eddie.send('call-signal', { to: vera.socket.id, signal: {} })).error, 'not-in-call');
        assert.equal((await eddie.send('call-signal', { to: host.socket.id, signal: 'x'.repeat(20_001) })).error, 'invalid');

        await eddie.send('call-mute', { muted: true });
        await until(() => vera.state.call.length === 2 && vera.state.call[1].muted);
        assert.equal(vera.state.call[1].member, memberId(vera, 'Eddie'));

        // Joining from a second device moves the call there.
        const laptop = await server.connect(id, hostToken);
        assert.deepEqual((await laptop.send('call-join')).peers, [eddie.socket.id]);
        await until(() => vera.state.call.every((peer) => peer.id !== host.socket.id));
        eddie.socket.disconnect();
        await laptop.send('call-leave');
        await until(() => vera.state.call.length === 0);
    });

    it('survives malformed messages', async () => {
        const { people: [host, eddie] } = await openSpace('Eddie');
        for (const event of ['edit', 'awareness', 'chat', 'set-role', 'timer', 'set-tests', 'host-edit', 'call-signal', 'nonsense']) {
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
        await host.send('set-tests', { tests: [{ input: 'a', expected: 'b', hidden: true }] });
        const notes = new Y.Doc();
        notes.getText('notes').insert(0, 'promising');
        await host.send('host-edit', Y.encodeStateAsUpdate(notes));
        host.code.insert(5, '!');
        await host.lastEdit;
        await server.stop();

        server = await startServer({ store: await openStore({ dataDir }) });
        const back = await server.connect(collabId, token);
        await until(() => back.state);
        assert.equal(back.code.toString(), 'saved!');
        assert.equal(back.joined.chat[0].text, 'hello');
        assert.equal(back.state.problem, 'Reverse a list');
        assert.equal(back.state.tests[0].expected, 'b');
        const saved = new Y.Doc();
        Y.applyUpdate(saved, new Uint8Array((await back.send('host-sync', { stateVector: Y.encodeStateVector(saved) })).update));
        assert.equal(saved.getText('notes').toString(), 'promising');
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

it('opens spaces saved by earlier versions', async () => {
    const store = await openStore({ databaseUrl: process.env.TEST_DATABASE_URL });
    const server = await startServer({ store });
    const collabId = randomUUID();
    const token = randomUUID();
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await store.createSpace(collabId, { joining: 'viewer', problem: 'Old', timer: null }, Date.now());
    await store.addParticipant({ id: randomUUID(), spaceId: collabId, tokenHash, name: 'Hanna', role: 'host' });
    await store.addEvent(collabId, { at: 1, kind: 'run', data: { by: 'Hanna', language: 'c', ok: true, output: 'a\0b' } });
    const host = await server.connect(collabId, token);
    await until(() => host.state);
    assert.deepEqual([host.state.joining, host.state.tests, host.state.run.tests], ['viewer', [], []]);
    assert.equal(host.state.run.output, 'ab');
    await server.stop();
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
