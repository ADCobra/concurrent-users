const express = require('express');
const cors = require('cors');
const { cleanName, createLimiter } = require('./limits');

function createHttpApp({ spaces, store, runner }) {
    const app = express();
    // Render and similar hosts put one proxy in front, which passes on the visitor's address.
    app.set('trust proxy', 1);
    app.use(cors());
    app.use(express.json({ limit: '10kb' }));

    const allowEntry = createLimiter(60, 60_000);
    const limitEntry = (req, res, next) => {
        if (allowEntry(req.ip)) next();
        else res.status(429).json({ error: 'too-many-requests' });
    };

    app.get('/', (req, res) => {
        res.json({ message: 'ConcUsers backend is running', canRunCode: runner.enabled });
    });

    app.post('/collab/createRoom', limitEntry, async (req, res) => {
        const name = cleanName(req.body?.name);
        if (!name) return res.status(400).json({ error: 'invalid-name' });
        const { id, token } = await spaces.create(name);
        res.json({ collabId: id, token });
    });

    app.post('/collab/joinRoom', limitEntry, async (req, res) => {
        const name = cleanName(req.body?.name);
        if (!name) return res.status(400).json({ error: 'invalid-name' });
        const space = await spaces.get(req.body.collabId);
        if (!space) return res.status(404).json({ error: 'not-found' });
        const { error, token } = await spaces.join(space, name, req.body.token);
        if (error) return res.status(403).json({ error });
        res.json({ collabId: space.id, token });
    });

    /** Checks a host link before the browser swaps the access it has for the link's. */
    app.post('/collab/hostAccess', limitEntry, async (req, res) => {
        const space = await spaces.get(req.body?.collabId);
        if (!space) return res.status(404).json({ error: 'not-found' });
        const participant = await spaces.authenticate(space, req.body.token);
        if (participant?.role !== 'host') return res.status(403).json({ error: 'old-host-link' });
        res.json({ name: participant.name });
    });

    app.get('/collab/playback/:id', limitEntry, async (req, res) => {
        const space = await spaces.get(req.params.id);
        if (!space) return res.status(404).json({ error: 'not-found' });
        const token = req.get('Authorization')?.replace(/^Bearer /, '') ?? '';
        const participant = await spaces.authenticate(space, token);
        if (participant?.role !== 'host') return res.status(403).json({ error: 'host-only' });
        await space.saveEdits();
        const events = await store.getEvents(space.id);
        res.json({
            events: events
                // Hosts may show a replay to other people, so it leaves out their notes.
                .filter(({ kind }) => kind !== 'host-edit')
                .map(({ update, ...event }) => ({
                    ...event,
                    update: update ? Buffer.from(update).toString('base64') : null,
                })),
        });
    });

    app.use((err, req, res, next) => {
        if (res.headersSent) return next(err);
        const status = err.status ?? 500;
        if (status >= 500) console.error('Request failed:', err);
        res.status(status).json({ error: status >= 500 ? 'server-error' : 'bad-request' });
    });

    return app;
}

module.exports = { createHttpApp };
