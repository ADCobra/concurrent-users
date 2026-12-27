const swaggerUi = require('swagger-ui-express');

const json = (schema) => ({ content: { 'application/json': { schema } } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const object = (properties, { optional = [], ...rest } = {}) => ({
    type: 'object',
    additionalProperties: false,
    required: Object.keys(properties).filter((name) => !optional.includes(name)),
    properties,
    ...rest,
});
const text = (description, more) => ({ type: 'string', description, ...more });
const error = (description) => ({ description, ...json(ref('Error')) });

const NAME = text('Shown to everyone in the space. Spaces around it are removed, and it is cut at 40 characters.', {
    minLength: 3,
    example: 'Priya',
});
const SPACE_ID = text('The id of the space, as in its link.', { format: 'uuid' });
const TOKEN = text("Proves who this person is in this space. It is in no one else's answers.");

const tooMany = error('More than 60 requests in a minute from one address.');
const notFound = error('There is no such space, or nobody used it for 30 days.');

const DOCUMENT = {
    openapi: '3.1.0',
    info: {
        title: 'ConcUsers',
        version: '3.0.0',
        description: [
            'Creates spaces and lets people into them. Everything that happens inside a space goes over',
            'a live socket.io connection instead, whose events are listed in the README.',
            'AI assistants connect to `/mcp` with the Model Context Protocol.',
        ].join(' '),
    },
    components: {
        securitySchemes: {
            host: { type: 'http', scheme: 'bearer', description: "The host's token for this space." },
            service: { type: 'http', scheme: 'bearer', description: 'ASSISTANT_TOKEN or METRICS_TOKEN.' },
        },
        schemas: {
            Error: object({ error: text('A code, such as `not-found`.') }),
            Access: object({ collabId: SPACE_ID, token: TOKEN }),
            Event: object({
                at: { type: 'integer', description: 'When it happened, in milliseconds since 1970.' },
                kind: { type: 'string', enum: ['edit', 'run', 'chat', 'problem', 'tests', 'joined', 'left', 'removed'] },
                update: { type: ['string', 'null'], description: 'For edits: a Yjs update, in base64.' },
                data: { type: ['object', 'null'], description: 'For everything else: what happened.' },
            }),
        },
    },
    paths: {
        '/': {
            get: {
                summary: 'Check that the server is up',
                responses: {
                    200: {
                        description: 'It is.',
                        ...json(object({ message: { type: 'string' }, canRunCode: { type: 'boolean' } })),
                    },
                },
            },
        },
        '/collab/createRoom': {
            post: {
                summary: 'Create a space',
                requestBody: { required: true, ...json(object({ name: NAME })) },
                responses: {
                    200: { description: "The new space, and its host's token.", ...json(ref('Access')) },
                    400: error('The name is missing or too short.'),
                    429: tooMany,
                },
            },
        },
        '/collab/joinRoom': {
            post: {
                summary: 'Join a space, or come back to it',
                requestBody: {
                    required: true,
                    ...json(
                        object(
                            { collabId: SPACE_ID, name: NAME, token: text('From an earlier visit, to be the same person again.') },
                            { optional: ['token'] }
                        )
                    ),
                },
                responses: {
                    200: { description: "This person's token.", ...json(ref('Access')) },
                    400: error('The name is missing or too short.'),
                    403: error('The space is `closed` to new people, or a host `removed` this person.'),
                    404: notFound,
                    429: tooMany,
                },
            },
        },
        '/collab/hostAccess': {
            post: {
                summary: 'Check a private host link',
                requestBody: { required: true, ...json(object({ collabId: SPACE_ID, token: TOKEN })) },
                responses: {
                    200: { description: 'It works.', ...json(object({ name: text("The host's name.") })) },
                    403: error('The host has replaced this link with a new one.'),
                    404: notFound,
                    429: tooMany,
                },
            },
        },
        '/collab/playback/{id}': {
            get: {
                summary: 'Get everything that happened, to replay it',
                description: "Leaves out the hosts' notes and what the assistant said.",
                security: [{ host: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: SPACE_ID }],
                responses: {
                    200: {
                        description: 'All events, oldest first.',
                        ...json(object({ events: { type: 'array', items: ref('Event') } })),
                    },
                    403: error('Only hosts can replay a space.'),
                    404: notFound,
                    429: tooMany,
                },
            },
        },
        '/internal/run': {
            post: {
                summary: 'Run a program, for the assistant service',
                description: 'Only there when ASSISTANT_TOKEN is set.',
                security: [{ service: [] }],
                requestBody: {
                    required: true,
                    ...json(
                        object({
                            language: { type: 'string', enum: ['javascript', 'python', 'c', 'rust', 'java'] },
                            code: { type: 'string' },
                            stdin: { type: 'string' },
                        })
                    ),
                },
                responses: {
                    200: {
                        description: 'How it went.',
                        ...json(
                            object({
                                status: {
                                    type: 'string',
                                    enum: ['ok', 'error', 'compile-error', 'limit', 'output-limit', 'unavailable'],
                                },
                                output: { type: 'string' },
                            })
                        ),
                    },
                    400: error('Something is missing.'),
                    401: error('The token is wrong.'),
                },
            },
        },
        '/metrics': {
            get: {
                summary: 'Measurements, for Prometheus',
                description: 'Only there when METRICS_TOKEN is set.',
                security: [{ service: [] }],
                responses: {
                    200: { description: 'In the Prometheus text format.', content: { 'text/plain': { schema: { type: 'string' } } } },
                    401: error('The token is wrong.'),
                },
            },
        },
    },
};

/** Serves the description at /openapi.json, and pages to read and try it at /docs. */
function addDocs(app) {
    app.get('/openapi.json', (req, res) => res.json(DOCUMENT));
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(DOCUMENT, { customSiteTitle: 'ConcUsers API' }));
}

module.exports = { addDocs, DOCUMENT };
