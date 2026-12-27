const fs = require('fs');
const path = require('path');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS spaces (
    id text PRIMARY KEY,
    settings jsonb NOT NULL,
    last_used bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS participants (
    id text PRIMARY KEY,
    space_id text NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    name text NOT NULL,
    role text NOT NULL
);
CREATE INDEX IF NOT EXISTS participants_space ON participants(space_id);
CREATE TABLE IF NOT EXISTS events (
    id bigserial PRIMARY KEY,
    space_id text NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    at bigint NOT NULL,
    kind text NOT NULL,
    doc_update bytea,
    data jsonb
);
CREATE INDEX IF NOT EXISTS events_space ON events(space_id, id);
`;

/** Any number will do, as long as nothing else in this database uses it. */
const SCHEMA_LOCK = 71_402_113;

/** Postgres can't keep these characters, which a program's output may have. */
const cleanText = (text) => text.replaceAll('\0', '').toWellFormed();
const toJson = (value) => JSON.stringify(value, (key, part) => (typeof part === 'string' ? cleanText(part) : part));

async function connect({ databaseUrl, dataDir }) {
    if (databaseUrl) {
        const { Pool } = require('pg');
        const pool = new Pool({ connectionString: databaseUrl, max: 5 });
        // Hosted databases drop idle connections; the pool replaces them.
        pool.on('error', (e) => console.error('Idle database connection failed:', e.message));
        return { query: (sql, params) => pool.query(sql, params), exec: (sql) => pool.query(sql), close: () => pool.end() };
    }
    const { PGlite } = require('@electric-sql/pglite');
    if (dataDir) fs.mkdirSync(path.dirname(dataDir), { recursive: true });
    const db = await PGlite.create(dataDir);
    return { query: (sql, params) => db.query(sql, params), exec: (sql) => db.exec(sql), close: () => db.close() };
}

/**
 * Everything that has to outlive a restart. A space's code is stored as the list
 * of edits that produced it, which is also what playback replays.
 *
 * @param options databaseUrl for Postgres, or dataDir for a local database.
 *   With neither, data is kept in memory, for tests.
 */
async function openStore(options = {}) {
    const db = await connect(options);
    // Servers that start together take turns, because Postgres can't create the same table twice at once.
    await db.exec(`BEGIN; SELECT pg_advisory_xact_lock(${SCHEMA_LOCK}); ${SCHEMA} COMMIT;`);

    return {
        async createSpace(id, settings, now) {
            await db.query('INSERT INTO spaces (id, settings, last_used) VALUES ($1, $2, $3)', [
                id, toJson(settings), now,
            ]);
        },

        async getSpace(id) {
            const { rows } = await db.query('SELECT settings FROM spaces WHERE id = $1', [id]);
            return rows[0] ?? null;
        },

        /** Leaves the settings that aren't in `changes` as they are. */
        async mergeSettings(id, changes) {
            await db.query('UPDATE spaces SET settings = settings || $2::jsonb WHERE id = $1', [id, toJson(changes)]);
        },

        async touchSpace(id, now) {
            await db.query('UPDATE spaces SET last_used = $2 WHERE id = $1', [id, now]);
        },

        async addParticipant({ id, spaceId, tokenHash, name, role }) {
            await db.query(
                'INSERT INTO participants (id, space_id, token_hash, name, role) VALUES ($1, $2, $3, $4, $5)',
                [id, spaceId, tokenHash, name, role]
            );
        },

        async findParticipant(spaceId, tokenHash) {
            const { rows } = await db.query(
                'SELECT id, name, role FROM participants WHERE space_id = $1 AND token_hash = $2',
                [spaceId, tokenHash]
            );
            return rows[0] ?? null;
        },

        async updateParticipant(id, { name, role }) {
            await db.query(
                'UPDATE participants SET name = COALESCE($2, name), role = COALESCE($3, role) WHERE id = $1',
                [id, name ?? null, role ?? null]
            );
        },

        async setTokenHash(id, tokenHash) {
            await db.query('UPDATE participants SET token_hash = $2 WHERE id = $1', [id, tokenHash]);
        },

        async addEvent(spaceId, { at, kind, update = null, data = null }) {
            await db.query(
                'INSERT INTO events (space_id, at, kind, doc_update, data) VALUES ($1, $2, $3, $4, $5)',
                [spaceId, at, kind, update, data === null ? null : toJson(data)]
            );
        },

        async getEvents(spaceId) {
            const { rows } = await db.query(
                'SELECT at, kind, doc_update, data FROM events WHERE space_id = $1 ORDER BY id',
                [spaceId]
            );
            // Postgres returns bigint as text.
            return rows.map(({ at, kind, doc_update: update, data }) => ({ at: Number(at), kind, update, data }));
        },

        async deleteSpacesUnusedSince(time) {
            await db.query('DELETE FROM spaces WHERE last_used < $1', [time]);
        },

        close: () => db.close(),
    };
}

module.exports = { openStore };
