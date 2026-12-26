const { createHash, randomBytes, randomUUID } = require('crypto');
const Y = require('yjs');

const SAVE_DELAY_MS = 1_000;
const UNLOAD_DELAY_MS = 30_000;
// Stops one space from filling the database.
const MAX_SAVED_BYTES = 20 * 1024 * 1024;
const RECENT_CHAT = 200;

const ROLES = ['host', 'editor', 'viewer'];
const JOINING = ['editor', 'viewer', 'closed'];

const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex');

/** One space that people currently have open. */
class LiveSpace {
    constructor(id, settings, events, store) {
        this.id = id;
        this.settings = settings;
        this.store = store;
        this.doc = new Y.Doc();
        this.savedBytes = 0;
        this.chat = [];
        this.run = null;
        /** Socket id to { participant, clientId }. */
        this.connections = new Map();

        for (const { kind, at, update, data } of events) {
            if (kind === 'edit') {
                Y.applyUpdate(this.doc, new Uint8Array(update));
                this.savedBytes += update.length;
            } else if (kind === 'chat') {
                this.chat.push({ at, ...data });
            } else if (kind === 'run') {
                this.run = { running: false, ...data };
            }
        }
        this.chat = this.chat.slice(-RECENT_CHAT);

        this.unsavedEdits = [];
        this.saveTimer = null;
        // Writes happen one at a time, so that events keep their order.
        this.writes = Promise.resolve();
        this.doc.on('update', (update) => {
            this.unsavedEdits.push(update);
            this.savedBytes += update.length;
            this.saveTimer ??= setTimeout(() => this.saveEdits(), SAVE_DELAY_MS);
        });
    }

    get isFull() {
        return this.savedBytes > MAX_SAVED_BYTES;
    }

    text(name) {
        return this.doc.getText(name).toString();
    }

    get language() {
        return this.doc.getMap('settings').get('language') ?? 'javascript';
    }

    write(action) {
        const result = this.writes.then(action);
        this.writes = result.catch(() => {});
        return result;
    }

    async saveEdits() {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
        if (this.unsavedEdits.length) {
            const update = Y.mergeUpdates(this.unsavedEdits);
            this.unsavedEdits = [];
            const at = Date.now();
            try {
                await this.write(() => this.store.addEvent(this.id, { at, kind: 'edit', update }));
            } catch (e) {
                console.error('Could not save edits, will retry:', e.message);
                this.unsavedEdits.unshift(update);
                this.saveTimer ??= setTimeout(() => this.saveEdits(), SAVE_DELAY_MS * 5);
            }
        }
        await this.writes;
    }

    /** Adds something other than an edit to the space's history. */
    record(kind, data) {
        // Queue earlier edits first, so that playback shows things in order.
        this.saveEdits();
        const at = Date.now();
        return this.write(() => this.store.addEvent(this.id, { at, kind, data }));
    }

    async updateSettings(changes) {
        Object.assign(this.settings, changes);
        await this.write(() => this.store.saveSettings(this.id, this.settings));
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

    /** What every member's screen shows, apart from the code and chat. */
    publicState() {
        const { joining, problem, timer } = this.settings;
        return { members: this.members(), joining, problem, timer, run: this.run, now: Date.now() };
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
        if (space.unsavedEdits.length || space.run?.running) scheduleUnload(id);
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
            await store.createSpace(id, { joining: 'editor', problem: '', timer: null }, Date.now());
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

module.exports = { createSpaces, ROLES, JOINING };
