const { createHash, randomBytes, randomUUID } = require('crypto');
const Y = require('yjs');
const { LANGUAGES } = require('./runner');

const SAVE_DELAY_MS = 1_000;
const UNLOAD_DELAY_MS = 30_000;
// Stops one space from filling the database.
const MAX_SAVED_BYTES = 20 * 1024 * 1024;
const RECENT_CHAT = 200;

const JOINING = ['editor', 'viewer', 'closed'];
const NEW_SETTINGS = {
    joining: 'editor',
    problem: '',
    timer: null,
    /** Each is { id, input, expected, hidden }. */
    tests: [],
    /** Code to start from, by language, when the problem came from the library. */
    starters: null,
};

const sizeOf = ({ update, data }) => (update?.length ?? 0) + (data ? JSON.stringify(data).length : 0);
const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex');

/** One space that people currently have open. */
class LiveSpace {
    constructor(id, settings, events, store) {
        this.id = id;
        // Spaces from before a setting existed don't have it.
        this.settings = { ...NEW_SETTINGS, ...settings };
        this.store = store;
        /** What everyone edits: the code, the input and the language. */
        this.doc = new Y.Doc();
        /** What only hosts see: their notes and the scorecard. */
        this.hostDoc = new Y.Doc();
        this.savedBytes = 0;
        this.chat = [];
        this.run = null;
        /** Socket id to { participant, clientId }. */
        this.connections = new Map();
        /** Socket id to { muted }, for the people in the voice call. */
        this.call = new Map();

        const docs = { edit: this.doc, 'host-edit': this.hostDoc };
        for (const { kind, at, update, data } of events) {
            this.savedBytes += sizeOf({ update, data });
            if (docs[kind]) Y.applyUpdate(docs[kind], new Uint8Array(update));
            else if (kind === 'chat') this.chat.push({ at, ...data });
            else if (kind === 'run') this.run = { running: false, ...data };
            else if (kind === 'problem' && data.startedOver) this.run = null;
        }
        this.chat = this.chat.slice(-RECENT_CHAT);

        /** Updates waiting to be saved, by the kind of event they'll become. */
        this.unsaved = { edit: [], 'host-edit': [] };
        this.saveTimer = null;
        // Writes happen one at a time, so that events keep their order.
        this.writes = Promise.resolve();
        for (const [kind, doc] of Object.entries(docs)) {
            doc.on('update', (update) => {
                this.unsaved[kind].push(update);
                this.savedBytes += sizeOf({ update });
                this.saveTimer ??= setTimeout(() => this.saveEdits(), SAVE_DELAY_MS);
            });
        }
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

    async updateSettings(changes) {
        Object.assign(this.settings, changes);
        await this.write(() => this.store.saveSettings(this.id, this.settings));
    }

    leave(socketId) {
        this.connections.delete(socketId);
        this.call.delete(socketId);
    }

    /** The ids of all the connections one person has. */
    socketsOf(participantId) {
        return [...this.connections].filter(([, { participant }]) => participant.id === participantId).map(([id]) => id);
    }

    members() {
        const members = new Map();
        for (const { participant, clientId } of this.connections.values()) {
            const { id, name, role } = participant;
            if (!members.has(id)) members.set(id, { id, name, role, clientIds: [] });
            members.get(id).clientIds.push(clientId);
        }
        return [...members.values()];
    }

    /** Starts over with a problem from the library. */
    async useProblem({ title, text, tests, starters }) {
        const problem = `${title}\n\n${text}`;
        this.run = null;
        await this.updateSettings({
            problem,
            tests: tests.map((test) => ({ id: randomUUID(), ...test })),
            starters,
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
        return {
            members: this.members(),
            joining,
            problem,
            timer,
            starters,
            tests: tests.map((test) => (isSecret(test.id) ? { id: test.id, hidden: true } : test)),
            run: this.run && {
                ...this.run,
                tests: results.map(({ id, passed, output }) => (isSecret(id) ? { id, passed } : { id, passed, output })),
            },
            call: [...this.call].map(([id, { muted }]) => ({
                id,
                member: this.connections.get(id).participant.id,
                muted,
            })),
            now: Date.now(),
        };
    }
}

function createSpaces(store) {
    /** Space id to a promise of its LiveSpace, or of null. */
    const live = new Map();

    async function load(id) {
        const row = await store.getSpace(id);
        if (!row) return null;
        await store.touchSpace(id, Date.now());
        return new LiveSpace(id, row.settings, await store.getEvents(id), store);
    }

    async function unload(id) {
        const space = await live.get(id)?.catch(() => null);
        if (!space || space.connections.size) return;
        await space.saveEdits();
        await store.touchSpace(id, Date.now());
        // Someone may have come back, or saving may have failed, in the meantime.
        if (space.connections.size) return;
        if (space.hasUnsavedEdits || space.run?.running) scheduleUnload(id);
        else live.delete(id);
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

        async saveAll() {
            const open = await Promise.all([...live.values()].map((space) => space.catch(() => null)));
            await Promise.all(open.map((space) => space?.saveEdits()));
        },
    };
    return spaces;
}

module.exports = { createSpaces, JOINING };
