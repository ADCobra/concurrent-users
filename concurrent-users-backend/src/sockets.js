const { Server } = require('socket.io');
const Y = require('yjs');
const { createLimiter } = require('./limits');
const { JOINING } = require('./spaces');

const MAX_UPDATE_BYTES = 900_000;
const MAX_AWARENESS_BYTES = 5_000;
const MAX_CHAT_LENGTH = 1_000;
const MAX_PROBLEM_LENGTH = 20_000;
const MAX_TIMER_MINUTES = 24 * 60;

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

function attachSockets(httpServer, { spaces, runner }) {
    const io = new Server(httpServer, { cors: { origin: '*' }, maxHttpBufferSize: 1_000_000 });
    const allowAction = createLimiter(20, 10_000);

    const sendState = (space) => io.to(space.id).emit('state', space.publicState());

    io.on('connection', (socket) => {
        /** Set once this connection has joined. */
        let space = null;
        let joining = false;
        const me = () => space.connections.get(socket.id).participant;

        /**
         * Registers a handler that answers { ok } or { ok: false, error }. The handler
         * returns an error code to refuse. `roles` limits who may use it.
         */
        function on(event, { roles, limited = true }, handler) {
            socket.on(event, async (payload, reply) => {
                const answer = typeof reply === 'function' ? reply : () => {};
                try {
                    if (!space?.connections.has(socket.id)) return answer({ ok: false, error: 'not-joined' });
                    if (roles && !roles.includes(me().role)) return answer({ ok: false, error: 'not-allowed' });
                    if (limited && !allowAction(socket.id)) return answer({ ok: false, error: 'too-fast' });
                    const error = await handler(payload ?? {});
                    answer(error ? { ok: false, error } : { ok: true });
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

        on('edit', { roles: ['host', 'editor'], limited: false }, (update) => {
            if (!Buffer.isBuffer(update) || update.length > MAX_UPDATE_BYTES) return 'invalid';
            if (space.isFull) return 'space-full';
            try {
                Y.applyUpdate(space.doc, new Uint8Array(update));
            } catch {
                return 'invalid';
            }
            socket.to(space.id).emit('edit', update);
        });

        on('awareness', { limited: false }, (update) => {
            if (!Buffer.isBuffer(update) || update.length > MAX_AWARENESS_BYTES) return 'invalid';
            socket.to(space.id).emit('awareness', update);
        });

        on('chat', {}, async ({ text }) => {
            if (typeof text !== 'string' || !text.trim() || text.length > MAX_CHAT_LENGTH) return 'invalid';
            const { id, name } = me();
            const message = { from: id, name, text: text.trim() };
            await space.record('chat', message);
            const sent = { at: Date.now(), ...message };
            space.chat = [...space.chat, sent].slice(-200);
            io.to(space.id).emit('chat', sent);
        });

        on('run', { roles: ['host', 'editor'] }, async () => {
            if (space.run?.running) return 'already-running';
            const { language } = space;
            const by = me().name;
            const target = space;
            target.run = { running: true, by, language, output: '' };
            sendState(target);
            const { ok, output } = await runner.run({
                language,
                code: target.text('code'),
                stdin: target.text('input'),
            });
            target.run = { running: false, by, language, ok, output };
            sendState(target);
            await target.record('run', { by, language, ok, output });
        });

        on('set-problem', { roles: ['host'] }, async ({ problem }) => {
            if (typeof problem !== 'string' || problem.length > MAX_PROBLEM_LENGTH) return 'invalid';
            await space.updateSettings({ problem });
            sendState(space);
            await space.record('problem', { problem });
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

        const connectionsOf = (id) =>
            [...space.connections].filter(([, connection]) => connection.participant.id === id);

        on('set-role', { roles: ['host'] }, async ({ id, role }) => {
            const [target] = connectionsOf(id);
            if (!target || !['host', 'editor', 'viewer'].includes(role)) return 'invalid';
            const { participant } = target[1];
            if (participant.role === 'host') return 'not-allowed';
            await spaces.setRole(id, role);
            participant.role = role;
            sendState(space);
        });

        on('remove', { roles: ['host'] }, async ({ id }) => {
            const targets = connectionsOf(id);
            if (!targets.length) return 'invalid';
            const { participant } = targets[0][1];
            if (participant.role === 'host') return 'not-allowed';
            await spaces.setRole(id, 'removed');
            // Otherwise they could come straight back through the link as someone new.
            await space.updateSettings({ joining: 'closed' });
            for (const [socketId] of targets) {
                space.connections.delete(socketId);
                io.to(socketId).emit('removed');
                io.in(socketId).disconnectSockets(true);
            }
            sendState(space);
            await space.record('removed', { name: participant.name });
        });

        socket.on('disconnect', () => {
            const connection = space?.connections.get(socket.id);
            if (!connection) return;
            space.connections.delete(socket.id);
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
