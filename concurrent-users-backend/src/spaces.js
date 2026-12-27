const { createHash, randomBytes, randomUUID } = require('crypto');
const Y = require('yjs');
const { LIBRARY } = require('./library');
const { LANGUAGES } = require('./runner');

const SAVE_DELAY_MS = 1_000;
const UNLOAD_DELAY_MS = 30_000;
// Stops one space from filling the database.
const MAX_SAVED_BYTES = 20 * 1024 * 1024;
const RECENT_CHAT = 200;
/** Longer than an outage of Redis should take. */
const RECENT_MS = 60 * 60_000;
/** Marks changes that another server sent, which that server also saves. */
const FROM_CLUSTER = 'cluster';
const HEARTBEAT_MS = 5_000;
/** A server that has been silent for this many heartbeats is gone. */
const MAX_SILENT_BEATS = 3;

const JOINING = ['editor', 'viewer', 'closed'];
const NEW_SETTINGS = {
    joining: 'editor',
    problem: '',
    timer: null,
    /** Each is { id, input, expected, hidden }. */
    tests: [],
    /** Code to start from, by language, when the problem came from the library. */
    starters: null,
    /** Which problem in the library that is. */
    libraryId: null,
};

const sizeOf = ({ update, data }) => (update?.length ?? 0) + (data ? JSON.stringify(data).length : 0);
const withoutServer = ({ server, ...job }) => job;
const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex');

/**
 * One space that people currently have open.
 *
 * Several servers can have the same space open, each with its own people. Everything that
 * happens on one of them goes to the others through the cluster:
 *
 * - Edits merge in any order, because the documents are Yjs documents.
 * - Settings are read again from the database, which has the final say.
 * - Each server tells the others who it has, every few seconds and whenever that changes.
 */
class LiveSpace {
    /** @param output sends things to the people on this server. See sockets.js. */
    constructor(id, settings, events, { store, cluster, output }) {
        this.id = id;
        // Spaces from before a setting existed don't have it.
        this.settings = { ...NEW_SETTINGS, ...settings };
        this.store = store;
        this.cluster = cluster;
        this.output = output;
        /** What everyone edits: the code, the input and the language. */
        this.doc = new Y.Doc();
        /** What only hosts see: their notes and the scorecard. */
        this.hostDoc = new Y.Doc();
        this.docs = { edit: this.doc, 'host-edit': this.hostDoc };
        this.savedBytes = 0;
        this.chat = [];
        this.run = null;
        /** How the code's time and memory grow. Only for hosts. */
        this.growth = null;
        /** Socket id to { participant, clientId }, for the people on this server. */
        this.connections = new Map();
        /** Socket id to { muted }, for those of them in the voice call. */
        this.call = new Map();
        /** Other servers' ids to { seenAt, connections, call, edits }. */
        this.peers = new Map();

        for (const [kind, doc] of Object.entries(this.docs)) {
            // All at once, which is about three times as fast. A long session has thousands.
            doc.transact(() => {
                for (const event of events) if (event.kind === kind) Y.applyUpdate(doc, new Uint8Array(event.update));
            });
        }
        for (const { kind, at, update, data } of events) {
            this.savedBytes += sizeOf({ update, data });
            if (kind === 'chat') this.chat.push({ at, ...data });
            else if (kind === 'run') this.run = { running: false, ...data };
            else if (kind === 'growth') this.growth = { running: false, ...data };
            else if (kind === 'problem' && data.startedOver) this.run = this.growth = null;
        }
        this.chat = this.chat.slice(-RECENT_CHAT);

        /** Updates waiting to be saved, by the kind of event they'll become. */
        this.unsaved = { edit: [], 'host-edit': [] };
        this.saveTimer = null;
        // Writes happen one at a time, so that events keep their order.
        this.writes = Promise.resolve();
        for (const [kind, doc] of Object.entries(this.docs)) {
            doc.on('update', (update, origin) => this.handleEdit(kind, update, origin));
        }
    }

    /** @param origin the id of the socket it came from, FROM_CLUSTER, or null for this server itself. */
    handleEdit(kind, update, origin) {
        this.savedBytes += sizeOf({ update });
        if (origin !== FROM_CLUSTER) {
            this.queueSave(kind, update);
            this.cluster.send(this.id, { type: 'edit', kind, update });
        }
        this.output.toEveryone(this, kind, update, { except: origin, onlyHosts: kind === 'host-edit' });
    }

    queueSave(kind, update) {
        this.unsaved[kind].push(update);
        this.saveTimer ??= setTimeout(() => this.saveEdits(), SAVE_DELAY_MS);
    }

    get hasUnsavedEdits() {
        return Object.values(this.unsaved).some((updates) => updates.length);
    }

    get isFull() {
        return this.savedBytes > MAX_SAVED_BYTES;
    }

    text(name) {
        return this.doc.getText(name).toString();
    }

    /** Any editor's browser can set this, so it could be something that isn't a language. */
    get language() {
        const language = this.doc.getMap('settings').get('language');
        return LANGUAGES.includes(language) ? language : 'javascript';
    }

    write(action) {
        const result = this.writes.then(action);
        this.writes = result.catch(() => {});
        return result;
    }

    async saveEdits() {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
        for (const [kind, updates] of Object.entries(this.unsaved)) {
            if (!updates.length) continue;
            const update = Y.mergeUpdates(updates);
            this.unsaved[kind] = [];
            const at = Date.now();
            this.write(() => this.store.addEvent(this.id, { at, kind, update })).catch((e) => {
                console.error('Could not save edits, will retry:', e.message);
                this.unsaved[kind].unshift(update);
                this.saveTimer ??= setTimeout(() => this.saveEdits(), SAVE_DELAY_MS * 5);
            });
        }
        await this.writes;
    }

    /** Adds something other than an edit to the space's history. */
    record(kind, data) {
        // Queue earlier edits first, so that playback shows things in order.
        this.saveEdits();
        this.savedBytes += sizeOf({ data });
        const at = Date.now();
        return this.write(() => this.store.addEvent(this.id, { at, kind, data }));
    }

    /** Changes only the settings it is given, because another server may be changing others. */
    async updateSettings(changes) {
        await this.write(async () => {
            await this.store.mergeSettings(this.id, changes);
            Object.assign(this.settings, changes);
        });
        this.cluster.send(this.id, { type: 'settings' });
        this.output.state(this);
    }

    async addChat({ from, name, text }) {
        const message = { id: randomUUID(), from, name, text };
        await this.record('chat', message);
        this.showChat({ at: Date.now(), ...message });
        this.cluster.send(this.id, { type: 'chat', message: this.chat.at(-1) });
    }

    showChat(message) {
        this.chat = [...this.chat, message].slice(-RECENT_CHAT);
        this.output.toEveryone(this, 'chat', message);
    }

    /** Shows a run, or how the code grows, as far as it has got. */
    show(kind, value) {
        this[kind] = value;
        this.cluster.send(this.id, { type: 'show', kind, value });
        this.output.state(this);
    }

    join(socketId, connection) {
        this.connections.set(socketId, connection);
        this.presenceChanged();
    }

    leave(socketIds) {
        for (const id of socketIds) {
            this.connections.delete(id);
            this.call.delete(id);
        }
        this.presenceChanged();
    }

    presenceChanged() {
        this.sendPresence();
        this.output.state(this);
    }

    sendPresence() {
        return this.cluster.send(this.id, {
            type: 'presence',
            connections: [...this.connections],
            call: [...this.call],
        });
    }

    /** Everyone's connections, on all servers. */
    allConnections() {
        return new Map([...[...this.peers.values()].flatMap((peer) => peer.connections), ...this.connections]);
    }

    wholeCall() {
        return new Map([...[...this.peers.values()].flatMap((peer) => peer.call), ...this.call]);
    }

    /** The ids of the connections that one person has to this server. */
    socketsOf(participantId) {
        return [...this.connections].filter(([, { participant }]) => participant.id === participantId).map(([id]) => id);
    }

    findParticipant(id) {
        return [...this.allConnections().values()].find(({ participant }) => participant.id === id)?.participant;
    }

    members() {
        const members = new Map();
        for (const { participant, clientId } of this.allConnections().values()) {
            const { id, name, role } = participant;
            if (!members.has(id)) members.set(id, { id, name, role, clientIds: [] });
            members.get(id).clientIds.push(clientId);
        }
        return [...members.values()];
    }

    changeRole(participantId, role) {
        this.cluster.send(this.id, { type: 'role', participantId, role });
        this.applyRole(participantId, role);
    }

    applyRole(participantId, role) {
        const [socketId] = this.socketsOf(participantId);
        // All the connections of one person share this object.
        if (socketId) this.connections.get(socketId).participant.role = role;
        this.presenceChanged();
    }

    /** Closes one person's connections on every server, after telling them why. */
    disconnect(participantId, reason, except = null) {
        this.cluster.send(this.id, { type: 'disconnect', participantId, reason });
        this.disconnectHere(participantId, reason, except);
    }

    disconnectHere(participantId, reason, except = null) {
        const socketIds = this.socketsOf(participantId).filter((id) => id !== except);
        this.leave(socketIds);
        for (const id of socketIds) this.output.disconnect(id, reason);
    }

    /** Takes someone's other connections out of the call. */
    hangUp(participantId) {
        this.cluster.send(this.id, { type: 'hang-up', participantId });
        for (const id of this.socketsOf(participantId)) this.call.delete(id);
        for (const peer of this.peers.values()) {
            const theirs = new Set(peer.connections.filter(([, c]) => c.participant.id === participantId).map(([id]) => id));
            peer.call = peer.call.filter(([id]) => !theirs.has(id));
        }
    }

    /** Sends something to one connection, on whichever server it is. */
    toSocket(to, event, payload) {
        if (this.connections.has(to)) this.output.toSocket(to, event, payload);
        else this.cluster.send(this.id, { type: 'to-socket', to, event, payload });
    }

    /**
     * Asks the other servers for what this one doesn't have yet. Resolves to how many there are.
     *
     * @param afterOutage also asks for what is normally in the database by then.
     */
    askForNews({ afterOutage = false } = {}) {
        const vectors = Object.fromEntries(
            Object.entries(this.docs).map(([kind, doc]) => [kind, Y.encodeStateVector(doc)])
        );
        return this.cluster.send(this.id, { type: 'hello', vectors, afterOutage });
    }

    /** After an outage. The others may have missed edits from here too. */
    catchUp() {
        for (const [kind, doc] of Object.entries(this.docs)) {
            this.cluster.send(this.id, { type: 'edit', kind, update: Y.encodeStateAsUpdate(doc) });
        }
        this.write(() => this.reloadSettings()).catch(() => {});
        this.cluster.send(this.id, { type: 'settings' });
        this.sendRecent();
        this.sendPresence();
        this.askForNews({ afterOutage: true });
    }

    /** Sends chat and results that others may have missed. They skip what they have. */
    sendRecent() {
        const isRecent = ({ id, at }) => id && Date.now() - at < RECENT_MS;
        for (const message of this.chat.filter(isRecent)) this.cluster.send(this.id, { type: 'chat', message });
        for (const kind of ['run', 'growth']) this.sendOwn(kind);
    }

    /** Sends a run, or how the code grows, unless it's from another server. */
    sendOwn(kind) {
        const value = this[kind];
        if (value && !value.server) this.cluster.send(this.id, { type: 'show', kind, value });
    }

    async reloadSettings() {
        const row = await this.store.getSpace(this.id);
        if (row) this.settings = { ...NEW_SETTINGS, ...row.settings };
        this.output.state(this);
    }

    /** Handles a message from another server. */
    receive({ from, type, ...message }) {
        const handlers = {
            hello: ({ vectors, afterOutage }) => {
                for (const [kind, doc] of Object.entries(this.docs)) {
                    const update = Y.encodeStateAsUpdate(doc, vectors[kind]);
                    this.cluster.send(this.id, { type: 'edit', kind, update });
                }
                if (afterOutage) this.sendRecent();
                else for (const kind of ['run', 'growth']) if (this[kind]?.running) this.sendOwn(kind);
                this.sendPresence();
            },
            edit: ({ kind, update }) => {
                this.peers.get(from)?.edits.push({ at: Date.now(), kind, update });
                Y.applyUpdate(this.docs[kind], update, FROM_CLUSTER);
            },
            settings: () => {
                this.write(() => this.reloadSettings()).catch((e) => console.error('Could not reload settings:', e.message));
            },
            chat: ({ message: chat }) => {
                // It may also have been in the history that this server just loaded.
                if (!this.chat.some(({ id }) => id === chat.id)) this.showChat(chat);
            },
            show: ({ kind, value }) => {
                const isOlder = value && this[kind]?.startedAt > (value.startedAt ?? 0);
                if (isOlder) return;
                this[kind] = value && { ...value, server: from };
                this.output.state(this);
            },
            /** The last person there left, and everything is saved. */
            bye: () => {
                this.peers.delete(from);
                this.output.state(this);
            },
            presence: ({ connections, call }) => {
                const edits = this.peers.get(from)?.edits ?? [];
                const isSame = JSON.stringify([connections, call]) === this.peers.get(from)?.summary;
                this.peers.set(from, {
                    seenAt: Date.now(),
                    connections,
                    call,
                    summary: JSON.stringify([connections, call]),
                    edits,
                });
                if (!isSame) this.output.state(this);
            },
            role: ({ participantId, role }) => this.applyRole(participantId, role),
            disconnect: ({ participantId, reason }) => this.disconnectHere(participantId, reason),
            'hang-up': ({ participantId }) => {
                for (const id of this.socketsOf(participantId)) this.call.delete(id);
                this.presenceChanged();
            },
            'to-socket': ({ to, event, payload }) => {
                if (this.connections.has(to)) this.output.toSocket(to, event, payload);
            },
            relay: ({ event, payload }) => this.output.toEveryone(this, event, payload),
        };
        handlers[type]?.(message);
    }

    /** Runs every few seconds. Notices servers that stopped without saying so. */
    beat(heartbeatMs) {
        this.sendPresence();
        const now = Date.now();
        const lostAfterMs = (MAX_SILENT_BEATS + 0.5) * heartbeatMs;
        for (const [id, peer] of this.peers) {
            if (now - peer.seenAt < lostAfterMs) {
                // Whatever is older than this has been saved by now.
                peer.edits = peer.edits.filter(({ at }) => now - at < lostAfterMs + SAVE_DELAY_MS * 5);
                continue;
            }
            this.peers.delete(id);
            // It may not have saved its last edits. Saving one twice does no harm.
            for (const { kind, update } of peer.edits) this.queueSave(kind, update);
            for (const kind of ['run', 'growth']) {
                if (this[kind]?.running && this[kind].server === id) this[kind] = null;
            }
            this.output.state(this);
        }
    }

    /** The library's problem that people are working on, unless a host has since written another. */
    get libraryProblem() {
        const { libraryId, problem } = this.settings;
        const found = LIBRARY.find(({ id }) => id === libraryId);
        return found && problem.startsWith(found.title) ? found : null;
    }

    async setProblem(problem) {
        await this.updateSettings({ problem });
        await this.record('problem', { problem });
    }

    async setTests(tests) {
        await this.updateSettings({ tests });
        await this.record('tests', { count: tests.length, hidden: tests.filter((test) => test.hidden).length });
    }

    /** Starts over with a problem from the library. */
    async useProblem({ id, title, text, tests, starters }) {
        const problem = `${title}\n\n${text}`;
        this.show('run', null);
        this.show('growth', null);
        await this.updateSettings({
            problem,
            tests: tests.map((test) => ({ id: randomUUID(), ...test })),
            starters,
            libraryId: id,
        });
        await this.record('problem', { problem, startedOver: true });
        this.doc.transact(() => {
            for (const [name, content] of [['code', starters[this.language]], ['input', '']]) {
                const shared = this.doc.getText(name);
                shared.delete(0, shared.length);
                shared.insert(0, content);
            }
        });
    }

    /**
     * What someone's screen shows, apart from the code and chat. This is where hidden tests
     * stay hidden: only hosts get their input, expected output and results.
     */
    stateFor(role) {
        const { joining, problem, timer, tests, starters } = this.settings;
        const isHost = role === 'host';
        const isSecret = (id) => !isHost && tests.some((test) => test.id === id && test.hidden);
        const results = this.run?.tests?.filter(({ id }) => tests.some((test) => test.id === id)) ?? [];
        const everyone = this.allConnections();
        return {
            members: this.members(),
            joining,
            problem,
            timer,
            starters,
            tests: tests.map((test) => (isSecret(test.id) ? { id: test.id, hidden: true } : test)),
            run: this.run && {
                ...withoutServer(this.run),
                tests: results.map(({ id, passed, output }) => (isSecret(id) ? { id, passed } : { id, passed, output })),
            },
            ...(isHost && {
                growth: this.growth && withoutServer(this.growth),
                canMeasureGrowth: Boolean(this.libraryProblem),
            }),
            call: [...this.wholeCall()]
                .filter(([id]) => everyone.has(id))
                .map(([id, { muted }]) => ({ id, member: everyone.get(id).participant.id, muted })),
            now: Date.now(),
        };
    }
}

/** @param output sends things to the people on this server. See sockets.js. */
function createSpaces({ store, cluster, output, heartbeatMs = HEARTBEAT_MS }) {
    /** Space id to a promise of its LiveSpace, or of null. */
    const live = new Map();
    const loaded = new Set();

    const heartbeat = setInterval(() => loaded.forEach((space) => space.beat(heartbeatMs)), heartbeatMs);
    heartbeat.unref();
    cluster.onReconnect(() => loaded.forEach((space) => space.catchUp()));

    async function load(id) {
        // Listens before reading the database, so that nothing falls between the two.
        const early = [];
        let space = null;
        await cluster.open(id, (message) => (space ? space.receive(message) : early.push(message)));
        try {
            const row = await store.getSpace(id);
            if (row) {
                await store.touchSpace(id, Date.now());
                const events = await store.getEvents(id);
                space = new LiveSpace(id, row.settings, events, { store, cluster, output });
            }
        } finally {
            if (!space) await cluster.leave(id);
        }
        if (!space) return null;
        early.forEach((message) => space.receive(message));
        const others = await space.askForNews();
        for (const end = Date.now() + 1_000; space.peers.size < others && Date.now() < end; ) {
            await new Promise((resolve) => setTimeout(resolve, 10));
        }
        loaded.add(space);
        return space;
    }

    async function unload(id) {
        const space = await live.get(id)?.catch(() => null);
        if (!space || space.connections.size) return;
        await space.saveEdits();
        await store.touchSpace(id, Date.now());
        // Someone may have come back, or saving may have failed, in the meantime.
        if (space.connections.size) return;
        const isBusy = [space.run, space.growth].some((job) => job?.running && !job.server);
        if (space.hasUnsavedEdits || isBusy) {
            scheduleUnload(id);
            return;
        }
        live.delete(id);
        loaded.delete(space);
        cluster.send(id, { type: 'bye' });
        await cluster.leave(id);
    }

    function scheduleUnload(id) {
        setTimeout(() => unload(id).catch((e) => console.error('Could not unload a space:', e.message)), UNLOAD_DELAY_MS).unref();
    }

    async function addParticipant(spaceId, name, role) {
        const token = randomBytes(24).toString('base64url');
        const id = randomUUID();
        await store.addParticipant({ id, spaceId, tokenHash: hashToken(token), name, role });
        return token;
    }

    const spaces = {
        /** The spaces that are in memory. */
        get open() {
            return loaded;
        },

        /** Finds a space and brings it into memory. Resolves to null if there is none. */
        get(id) {
            if (typeof id !== 'string') return Promise.resolve(null);
            if (!live.has(id)) {
                const loading = load(id);
                live.set(id, loading);
                loading.then(
                    (space) => (space ? scheduleUnload(id) : live.delete(id)),
                    () => live.delete(id)
                );
            }
            return live.get(id);
        },

        async create(hostName) {
            const id = randomUUID();
            await store.createSpace(id, NEW_SETTINGS, Date.now());
            return { id, token: await addParticipant(id, hostName, 'host') };
        },

        /** Lets someone in by link, or renames them if they already have a token. */
        async join(space, name, token) {
            const known = token && (await spaces.authenticate(space, token));
            if (known?.role === 'removed') return { error: 'removed' };
            if (known) {
                await store.updateParticipant(known.id, { name });
                return { token };
            }
            if (space.settings.joining === 'closed') return { error: 'closed' };
            return { token: await addParticipant(space.id, name, space.settings.joining) };
        },

        authenticate(space, token) {
            return store.findParticipant(space.id, hashToken(token));
        },

        /** Gives someone a new token, so that their old one stops working. */
        setToken(participantId, token) {
            return store.setTokenHash(participantId, hashToken(token));
        },

        setRole(participantId, role) {
            return store.updateParticipant(participantId, { role });
        },

        scheduleUnload,

        async close() {
            clearInterval(heartbeat);
            const open = await Promise.all([...live.values()].map((space) => space.catch(() => null)));
            await Promise.all(open.map((space) => space?.saveEdits()));
            await Promise.all(open.map((space) => space && cluster.send(space.id, { type: 'bye' })));
        },
    };
    return spaces;
}

module.exports = { createSpaces, JOINING };
