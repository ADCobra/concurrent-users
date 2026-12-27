const Y = require('yjs');
const { KINDS } = require('./assistant');
const { addCallEvents } = require('./calls');
const { measureGrowth } = require('./growth');
const { LIBRARY } = require('./library');
const { createLimiter } = require('./limits');
const { JOINING } = require('./spaces');
const { cleanTests, runWithTests, MAX_PROBLEM_LENGTH } = require('./test-cases');

const MAX_UPDATE_BYTES = 900_000;
const MAX_AWARENESS_BYTES = 5_000;
const MAX_CHAT_LENGTH = 1_000;
const MAX_TIMER_MINUTES = 24 * 60;
// The most that a run with all its tests can take. After this, others may start one.
const MAX_JOB_MS = 10 * 60_000;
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
function applyEdit(doc, update, socketId) {
    if (!Buffer.isBuffer(update) || update.length > MAX_UPDATE_BYTES) return 'invalid';
    try {
        Y.applyUpdate(doc, new Uint8Array(update), socketId);
    } catch {
        return 'invalid';
    }
}

const withoutRunning = ({ running, ...results }) => results;

/** How spaces reach the people who are connected to this server. */
function createOutput(io) {
    return {
        toEveryone(space, event, payload, { except = '', onlyHosts = false } = {}) {
            if (!onlyHosts) {
                io.to(space.id).except(except ?? '').emit(event, payload);
                return;
            }
            for (const [id, { participant }] of space.connections) {
                if (participant.role === 'host' && id !== except) io.to(id).emit(event, payload);
            }
        },
        toSocket: (id, event, payload) => io.to(id).emit(event, payload),
        state(space) {
            for (const [id, { participant }] of space.connections) {
                io.to(id).emit('state', space.stateFor(participant.role));
            }
        },
        disconnect(id, reason) {
            io.to(id).emit(reason);
            io.in(id).disconnectSockets(true);
        },
    };
}

function attachSockets(io, { spaces, cluster, runner, assistant, getIceServers, metrics }) {
    const allowAction = createLimiter(20, 10_000);

    /** Does one long job at a time in each space, on all servers together. */
    async function startJob(space, kind, work) {
        let release = null;
        // One that just finished may still be saving its results.
        for (let tries = 0; !release; tries++) {
            if (tries === 5) return 'already-running';
            if (tries) await new Promise((resolve) => setTimeout(resolve, 100));
            release = await cluster.lock(`job:${space.id}`, MAX_JOB_MS);
        }
        work()
            .catch((e) => {
                console.error(`Could not finish "${kind}":`, e);
                if (space[kind]?.running) space.show(kind, null);
            })
            .finally(release);
    }

    async function runCode(space, by) {
        const { language } = space;
        let shown = { running: true, startedAt: Date.now(), by, language, tests: [] };
        const show = (results) => {
            // The host may have moved on to another problem in the meantime.
            if (space.run !== shown) return false;
            shown = { ...shown, ...results };
            space.show('run', shown);
            return true;
        };
        space.show('run', shown);
        const results = await runWithTests({
            runner,
            language,
            code: space.text('code'),
            input: space.text('input'),
            tests: space.settings.tests,
            onProgress: show,
        });
        if (show({ ...results, running: false })) await space.record('run', withoutRunning(shown));
    }

    async function checkGrowth(space, by) {
        const { language } = space;
        let shown = { running: true, startedAt: Date.now(), by, language, points: [] };
        const show = (results) => {
            if (space.growth !== shown) return false;
            shown = { ...shown, ...results };
            space.show('growth', shown);
            return true;
        };
        space.show('growth', shown);
        const results = await measureGrowth({
            runner,
            language,
            code: space.text('code'),
            libraryId: space.libraryProblem.id,
            onProgress: (points) => show({ points }),
        });
        if (show({ ...results, running: false })) await space.record('growth', withoutRunning(shown));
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
                const done = metrics.eventSeconds.startTimer({ event });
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
                } finally {
                    done();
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
                socket.join(space.id);
                reply({
                    ok: true,
                    update: missing,
                    stateVector: Y.encodeStateVector(space.doc),
                    myId: participant.id,
                    canEdit: participant.role !== 'viewer',
                    chat: space.chat,
                    canRunCode: runner.enabled,
                    canAssist: assistant.enabled,
                });
                space.join(socket.id, { participant: existing?.participant ?? participant, clientId });
                if (isNew) await space.record('joined', { name: participant.name });
            } catch (e) {
                console.error('"join" failed:', e);
                if (!space) reply({ ok: false, error: 'server-error' });
            } finally {
                joining = false;
            }
        });

        on('edit', { roles: ['host', 'editor'], limited: false, saves: true }, (update) =>
            applyEdit(space.doc, update, socket.id)
        );

        on('awareness', { limited: false }, (update) => {
            if (!Buffer.isBuffer(update) || update.length > MAX_AWARENESS_BYTES) return 'invalid';
            socket.to(space.id).emit('awareness', update);
            cluster.send(space.id, { type: 'relay', event: 'awareness', payload: update });
        });

        on('chat', { saves: true }, async ({ text }) => {
            if (typeof text !== 'string' || !text.trim() || text.length > MAX_CHAT_LENGTH) return 'invalid';
            const { id, name } = me();
            await space.addChat({ from: id, name, text: text.trim() });
        });

        // These two answer now. The results arrive as they come in.
        on('run', { roles: ['host', 'editor'], saves: true }, () => {
            const { name } = me();
            return startJob(space, 'run', () => runCode(space, name));
        });

        on('check-growth', { roles: ['host'], saves: true }, () => {
            if (!runner.enabled || !space.libraryProblem) return 'invalid';
            const { name } = me();
            return startJob(space, 'growth', () => checkGrowth(space, name));
        });

        on('assistant-info', { roles: ['host'] }, () => assistant.describe());

        on('assistant', { roles: ['host'] }, async ({ kind }) => {
            if (!KINDS.includes(kind)) return 'invalid';
            return assistant.ask(kind, space);
        });

        on('set-problem', { roles: ['host'], saves: true }, async ({ problem }) => {
            if (typeof problem !== 'string' || problem.length > MAX_PROBLEM_LENGTH) return 'invalid';
            await space.setProblem(problem);
        });

        on('set-tests', { roles: ['host'], saves: true }, async ({ tests: sent }) => {
            const tests = cleanTests(sent, space.settings.tests);
            if (!tests) return 'invalid';
            await space.setTests(tests);
        });

        on('library', { roles: ['host'] }, () => ({ problems: LIBRARY }));

        on('use-problem', { roles: ['host'], saves: true }, async ({ id }) => {
            const problem = LIBRARY.find((entry) => entry.id === id);
            if (!problem) return 'invalid';
            await space.useProblem(problem);
        });

        // Hosts' notes have their own events, so that they never go to anyone else.
        on('host-sync', { roles: ['host'], limited: false }, ({ stateVector }) => ({
            update: Y.encodeStateAsUpdate(space.hostDoc, new Uint8Array(stateVector)),
            stateVector: Y.encodeStateVector(space.hostDoc),
        }));

        on('host-edit', { roles: ['host'], limited: false, saves: true }, (update) =>
            applyEdit(space.hostDoc, update, socket.id)
        );

        on('timer', { roles: ['host'] }, async (change) => {
            const timer = nextTimer(space.settings.timer, change, Date.now());
            if (timer === undefined) return 'invalid';
            await space.updateSettings({ timer });
        });

        on('set-joining', { roles: ['host'] }, async ({ joining: value }) => {
            if (!JOINING.includes(value)) return 'invalid';
            await space.updateSettings({ joining: value });
        });

        // Everyone who isn't a host can be managed by hosts.
        on('set-role', { roles: ['host'] }, async ({ id, role }) => {
            const participant = space.findParticipant(id);
            if (!participant || !['host', 'editor', 'viewer'].includes(role)) return 'invalid';
            if (participant.role === 'host') return 'not-allowed';
            await spaces.setRole(id, role);
            space.changeRole(id, role);
        });

        on('remove', { roles: ['host'] }, async ({ id }) => {
            const participant = space.findParticipant(id);
            if (!participant) return 'invalid';
            if (participant.role === 'host') return 'not-allowed';
            await spaces.setRole(id, 'removed');
            // Otherwise they could come straight back through the link as someone new.
            await space.updateSettings({ joining: 'closed' });
            space.disconnect(id, 'removed');
            await space.record('removed', { name: participant.name });
        });

        // The browser makes the new token, so that it still has it if this answer gets lost.
        on('reset-access', { roles: ['host'] }, async ({ token }) => {
            if (typeof token !== 'string' || !TOKEN.test(token)) return 'invalid';
            const { id } = me();
            await spaces.setToken(id, token);
            space.disconnect(id, 'access-reset', socket.id);
        });

        addCallEvents({ on, socket, getSpace: () => space, getIceServers });

        socket.on('disconnect', () => {
            const connection = space?.connections.get(socket.id);
            if (!connection) return;
            space.leave([socket.id]);
            const { id, name } = connection.participant;
            if (!space.members().some((member) => member.id === id)) {
                space.record('left', { name }).catch((e) => console.error('Could not record a leave:', e.message));
            }
            if (!space.connections.size) spaces.scheduleUnload(space.id);
        });
    });
}

module.exports = { attachSockets, createOutput, nextTimer };
