const { Server } = require('socket.io');
const Y = require('yjs');
const { addCallEvents } = require('./calls');
const { LIBRARY } = require('./library');
const { createLimiter } = require('./limits');
const { JOINING } = require('./spaces');
const { cleanTests, runWithTests } = require('./test-cases');

const MAX_UPDATE_BYTES = 900_000;
const MAX_AWARENESS_BYTES = 5_000;
const MAX_CHAT_LENGTH = 1_000;
const MAX_PROBLEM_LENGTH = 20_000;
const MAX_TIMER_MINUTES = 24 * 60;
const TOKEN = /^[\w-]{32,100}$/;

function nextTimer(timer, { action, minutes }, now) {
    if (action === 'start') {
        if (!(minutes > 0 && minutes <= MAX_TIMER_MINUTES)) return undefined;
        return { endsAt: now + minutes * 60_000, remainingMs: null };
    }
    if (action === 'clear') return null;
    if (action === 'pause' && timer?.endsAt) {
        return { endsAt: null, remainingMs: Math.max(0, timer.endsAt - now) };
    }
    if (action === 'resume' && timer && !timer.endsAt) {
        return { endsAt: now + timer.remainingMs, remainingMs: null };
    }
    return undefined;
}

/** @returns an error code, or undefined if it worked. */
function applyEdit(doc, update) {
    if (!Buffer.isBuffer(update) || update.length > MAX_UPDATE_BYTES) return 'invalid';
    try {
        Y.applyUpdate(doc, new Uint8Array(update));
    } catch {
        return 'invalid';
    }
}

function attachSockets(httpServer, { spaces, runner, getIceServers }) {
    const io = new Server(httpServer, { cors: { origin: '*' }, maxHttpBufferSize: 1_000_000 });
    const allowAction = createLimiter(20, 10_000);

    function sendState(space) {
        for (const [socketId, { participant }] of space.connections) {
            io.to(socketId).emit('state', space.stateFor(participant.role));
        }
    }

    /** Closes some of a space's connections, after telling them why. */
    function disconnect(space, socketIds, reason) {
        for (const socketId of socketIds) {
            space.leave(socketId);
            io.to(socketId).emit(reason);
            io.in(socketId).disconnectSockets(true);
        }
        sendState(space);
    }

    async function runCode(space, by) {
        const { language } = space;
        const run = { running: true, by, language };
        const show = (results) => {
            // The host may have moved on to another problem in the meantime.
            if (space.run !== run) return;
            Object.assign(run, results);
            sendState(space);
        };
        space.run = run;
        sendState(space);
        const results = await runWithTests({
            runner,
            language,
            code: space.text('code'),
            input: space.text('input'),
            tests: space.settings.tests,
            onProgress: show,
        });
        show({ ...results, running: false });
        if (space.run === run) await space.record('run', { by, language, ...results });
    }

    io.on('connection', (socket) => {
        /** Set once this connection has joined. */
        let space = null;
        let joining = false;
        const me = () => space.connections.get(socket.id).participant;

        /**
         * Registers a handler that answers { ok } or { ok: false, error }. The handler
         * returns an error code to refuse, or an object to send back with the answer.
         *
         * @param options roles limits who may use it. saves marks what adds to the space's
         *   history, which stops when the space is full.
         */
        function on(event, { roles, limited = true, saves = false }, handler) {
            socket.on(event, async (payload, reply) => {
                const answer = typeof reply === 'function' ? reply : () => {};
                try {
                    if (!space?.connections.has(socket.id)) return answer({ ok: false, error: 'not-joined' });
                    if (roles && !roles.includes(me().role)) return answer({ ok: false, error: 'not-allowed' });
                    if (limited && !allowAction(socket.id)) return answer({ ok: false, error: 'too-fast' });
                    if (saves && space.isFull) return answer({ ok: false, error: 'space-full' });
                    const result = await handler(payload ?? {});
                    answer(typeof result === 'string' ? { ok: false, error: result } : { ok: true, ...result });
                } catch (e) {
                    console.error(`"${event}" failed:`, e);
                    answer({ ok: false, error: 'server-error' });
                }
            });
        }

        socket.on('join', async (payload, reply) => {
            if (typeof reply !== 'function' || space || joining) return;
            joining = true;
            try {
                const { collabId, token, clientId, stateVector } = payload ?? {};
                const found = await spaces.get(collabId);
                if (!found) return reply({ ok: false, error: 'not-found' });
                const participant = await spaces.authenticate(found, token);
                if (!participant) return reply({ ok: false, error: 'no-access' });
                if (participant.role === 'removed') return reply({ ok: false, error: 'removed' });
                if (!socket.connected || !Number.isSafeInteger(clientId)) return;

                // No waiting from here on, so that no edit falls between the copy sent
                // back and the first one relayed.
                const missing = Y.encodeStateAsUpdate(found.doc, new Uint8Array(stateVector));
                const isNew = !found.members().some((member) => member.id === participant.id);
                space = found;
                // Every connection of one person shares this object, so role changes reach them all.
                const existing = [...space.connections.values()].find((c) => c.participant.id === participant.id);
                if (existing) existing.participant.name = participant.name;
                space.connections.set(socket.id, { participant: existing?.participant ?? participant, clientId });
                socket.join(space.id);
                reply({
                    ok: true,
                    update: missing,
                    stateVector: Y.encodeStateVector(space.doc),
                    myId: participant.id,
                    chat: space.chat,
                    canRunCode: runner.enabled,
                });
                sendState(space);
                if (isNew) await space.record('joined', { name: participant.name });
            } catch (e) {
                console.error('"join" failed:', e);
                if (!space) reply({ ok: false, error: 'server-error' });
            } finally {
                joining = false;
            }
        });

        on('edit', { roles: ['host', 'editor'], limited: false, saves: true }, (update) => {
            const error = applyEdit(space.doc, update);
            if (error) return error;
            socket.to(space.id).emit('edit', update);
        });

        on('awareness', { limited: false }, (update) => {
            if (!Buffer.isBuffer(update) || update.length > MAX_AWARENESS_BYTES) return 'invalid';
            socket.to(space.id).emit('awareness', update);
        });

        on('chat', { saves: true }, async ({ text }) => {
            if (typeof text !== 'string' || !text.trim() || text.length > MAX_CHAT_LENGTH) return 'invalid';
            const { id, name } = me();
            const message = { from: id, name, text: text.trim() };
            await space.record('chat', message);
            const sent = { at: Date.now(), ...message };
            space.chat = [...space.chat, sent].slice(-200);
            io.to(space.id).emit('chat', sent);
        });

        on('run', { roles: ['host', 'editor'], saves: true }, () => {
            if (space.run?.running) return 'already-running';
            // Answers now. The results arrive as they come in.
            runCode(space, me().name).catch((e) => console.error('Could not finish a run:', e));
        });

        on('set-problem', { roles: ['host'], saves: true }, async ({ problem }) => {
            if (typeof problem !== 'string' || problem.length > MAX_PROBLEM_LENGTH) return 'invalid';
            await space.updateSettings({ problem });
            sendState(space);
            await space.record('problem', { problem });
        });

        on('set-tests', { roles: ['host'], saves: true }, async ({ tests: sent }) => {
            const tests = cleanTests(sent, space.settings.tests);
            if (!tests) return 'invalid';
            await space.updateSettings({ tests });
            sendState(space);
            await space.record('tests', { count: tests.length, hidden: tests.filter((test) => test.hidden).length });
        });

        on('library', { roles: ['host'] }, () => ({ problems: LIBRARY }));

        on('use-problem', { roles: ['host'], saves: true }, async ({ id }) => {
            const problem = LIBRARY.find((entry) => entry.id === id);
            if (!problem) return 'invalid';
            const before = Y.encodeStateVector(space.doc);
            await space.useProblem(problem);
            io.to(space.id).emit('edit', Y.encodeStateAsUpdate(space.doc, before));
            sendState(space);
        });

        // Hosts' notes have their own events, so that they never go to anyone else.
        on('host-sync', { roles: ['host'], limited: false }, ({ stateVector }) => ({
            update: Y.encodeStateAsUpdate(space.hostDoc, new Uint8Array(stateVector)),
            stateVector: Y.encodeStateVector(space.hostDoc),
        }));

        on('host-edit', { roles: ['host'], limited: false, saves: true }, (update) => {
            const error = applyEdit(space.hostDoc, update);
            if (error) return error;
            for (const [socketId, { participant }] of space.connections) {
                if (participant.role === 'host' && socketId !== socket.id) io.to(socketId).emit('host-edit', update);
            }
        });

        on('timer', { roles: ['host'] }, async (change) => {
            const timer = nextTimer(space.settings.timer, change, Date.now());
            if (timer === undefined) return 'invalid';
            await space.updateSettings({ timer });
            sendState(space);
        });

        on('set-joining', { roles: ['host'] }, async ({ joining: value }) => {
            if (!JOINING.includes(value)) return 'invalid';
            await space.updateSettings({ joining: value });
            sendState(space);
        });

        /** Someone in the space, or undefined. Everyone who isn't a host can be managed by hosts. */
        const findParticipant = (id) => space.connections.get(space.socketsOf(id)[0])?.participant;

        on('set-role', { roles: ['host'] }, async ({ id, role }) => {
            const participant = findParticipant(id);
            if (!participant || !['host', 'editor', 'viewer'].includes(role)) return 'invalid';
            if (participant.role === 'host') return 'not-allowed';
            await spaces.setRole(id, role);
            participant.role = role;
            sendState(space);
        });

        on('remove', { roles: ['host'] }, async ({ id }) => {
            const participant = findParticipant(id);
            if (!participant) return 'invalid';
            if (participant.role === 'host') return 'not-allowed';
            await spaces.setRole(id, 'removed');
            // Otherwise they could come straight back through the link as someone new.
            await space.updateSettings({ joining: 'closed' });
            disconnect(space, space.socketsOf(id), 'removed');
            await space.record('removed', { name: participant.name });
        });

        // The browser makes the new token, so that it still has it if this answer gets lost.
        on('reset-access', { roles: ['host'] }, async ({ token }) => {
            if (typeof token !== 'string' || !TOKEN.test(token)) return 'invalid';
            const { id } = me();
            await spaces.setToken(id, token);
            disconnect(space, space.socketsOf(id).filter((socketId) => socketId !== socket.id), 'access-reset');
        });

        addCallEvents({ on, io, socket, getSpace: () => space, sendState, getIceServers });

        socket.on('disconnect', () => {
            const connection = space?.connections.get(socket.id);
            if (!connection) return;
            space.leave(socket.id);
            sendState(space);
            const { id, name } = connection.participant;
            if (!space.members().some((member) => member.id === id)) {
                space.record('left', { name }).catch((e) => console.error('Could not record a leave:', e.message));
            }
            if (!space.connections.size) spaces.scheduleUnload(space.id);
        });
    });

    return io;
}

module.exports = { attachSockets, nextTimer };
