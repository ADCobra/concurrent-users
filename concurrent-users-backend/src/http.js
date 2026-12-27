const express = require('express');
const cors = require('cors');
const { cleanName } = require('./limits');
const { createMcpEndpoint } = require('./mcp');
const { readToken, requireToken } = require('./tokens');
const { addDocs } = require('./openapi');

const MINUTE_MS = 60_000;

/** @param env has ASSISTANT_TOKEN and METRICS_TOKEN. What needs one that is missing is left out. */
function createHttpApp({ spaces, store, runner, cluster, metrics, env }) {
    const app = express();
    // Render and similar hosts put one proxy in front, which passes on the visitor's address.
    app.set('trust proxy', 1);
    app.use(cors());
    app.use((req, res, next) => {
        const done = metrics.httpSeconds.startTimer({ method: req.method });
        // The route and not the address, which has ids of spaces in it.
        res.on('finish', () => done({ route: req.route?.path ?? 'other', status: res.statusCode }));
        next();
    });

    const limit = (name, max) => async (req, res, next) => {
        if (await cluster.allow(`${name}:${req.ip}`, max, MINUTE_MS)) next();
        else res.status(429).json({ error: 'too-many-requests' });
    };
    const limitEntry = limit('entry', 60);

    app.get('/', (req, res) => {
        res.json({ message: 'ConcUsers backend is running', canRunCode: runner.enabled });
    });
    addDocs(app);

    if (env.METRICS_TOKEN) {
        app.get('/metrics', requireToken(env.METRICS_TOKEN), async (req, res) => {
            res.type(metrics.registry.contentType).send(await metrics.registry.metrics());
        });
    }

    // Lets the assistant try the code with other inputs. See ../concurrent-users-assistant.
    if (env.ASSISTANT_TOKEN) {
        app.post(
            '/internal/run',
            requireToken(env.ASSISTANT_TOKEN),
            express.json({ limit: '1mb' }),
            async (req, res) => {
                const { language, code, stdin } = req.body ?? {};
                if (typeof code !== 'string' || typeof stdin !== 'string') {
                    return res.status(400).json({ error: 'bad-request' });
                }
                const { status, output } = await runner.run({ language, code, stdin });
                res.json({ status, output });
            }
        );
    }

    app.all('/mcp', limit('mcp', 120), express.json({ limit: '1mb' }), createMcpEndpoint({ spaces, store }));

    app.use(express.json({ limit: '10kb' }));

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
        const participant = await spaces.authenticate(space, readToken(req));
        if (participant?.role !== 'host') return res.status(403).json({ error: 'host-only' });
        await space.saveEdits();
        const events = await store.getEvents(space.id);
        res.json({
            events: events
                // Hosts may show a replay to other people, so it leaves out what only they see.
                .filter(({ kind }) => !['host-edit', 'growth'].includes(kind))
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
