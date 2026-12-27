const assert = require('node:assert/strict');
const http = require('node:http');
const { after, before, describe, it } = require('node:test');
const Ajv = require('ajv/dist/2020');
const { Client, StreamableHTTPClientTransport } = require('@modelcontextprotocol/client');
const { DOCUMENT } = require('../src/openapi');
const { startServer, until } = require('./helpers');

const ASSISTANT_TOKEN = 'assistant-secret';
const METRICS_TOKEN = 'metrics-secret';

/** Stands in for the Python service. */
async function startAssistant() {
    const requests = [];
    const assistant = { requests, status: 200, detail: null, wait: null };
    const server = http.createServer(async (req, res) => {
        let body = '';
        for await (const chunk of req) body += chunk;
        const reply = (status, value) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
        if (req.url === '/health') return reply(200, { status: 'ok', model: 'test-model' });
        requests.push({ url: req.url, token: req.headers.authorization, interview: JSON.parse(body) });
        await assistant.wait;
        if (assistant.status !== 200) return reply(assistant.status, { detail: assistant.detail });
        reply(200, { model: 'test-model', questions: [], scores: [], warnings: [] });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return Object.assign(assistant, {
        url: `http://127.0.0.1:${server.address().port}`,
        stop: () => new Promise((resolve) => server.close(resolve).closeAllConnections()),
    });
}

describe('with the other services', { timeout: 40_000 }, () => {
    let assistant;
    let server;
    before(async () => {
        assistant = await startAssistant();
        server = await startServer({
            execute: async ({ stdin, size }) => ({
                status: 'ok',
                stdout: `got ${stdin}`,
                stderr: '',
                exitCode: 0,
                ...(size && { seconds: size.size * 2e-6, memoryKb: 40_000 }),
            }),
            env: { ASSISTANT_URL: `${assistant.url}/`, ASSISTANT_TOKEN, METRICS_TOKEN },
        });
    });
    after(async () => {
        await server.stop();
        await assistant.stop();
    });

    async function openSpace() {
        const { body } = await server.post('/collab/createRoom', { name: 'Hanna' });
        const host = await server.connect(body.collabId, body.token);
        const joined = await server.post('/collab/joinRoom', { name: 'Eddie', collabId: body.collabId });
        const eddie = await server.connect(body.collabId, joined.body.token);
        await until(() => host.state?.members.length === 2 && eddie.state);
        return { id: body.collabId, token: body.token, eddieToken: joined.body.token, host, eddie };
    }

    describe('the assistant', () => {
        it('gets the interview, without names, chat or notes', async () => {
            const { host, eddie } = await openSpace();
            assert.equal(host.joined.canAssist, true);
            assert.deepEqual(await host.send('assistant-info'), { ok: true, model: 'test-model' });
            assert.equal((await host.send('assistant', { kind: 'questions' })).error, 'no-code');
            await host.send('set-problem', { problem: 'Echo it' });
            await host.send('set-tests', { tests: [{ input: 'a', expected: 'got a', hidden: true }] });
            await host.send('chat', { text: 'SECRET chat' });
            eddie.code.insert(0, 'first try');
            await eddie.lastEdit;
            await eddie.send('run');
            await until(() => host.state.run?.running === false);
            eddie.code.insert(0, 'second ');
            await eddie.lastEdit;

            const { answer } = await host.send('assistant', { kind: 'questions' });
            assert.equal(answer.model, 'test-model');
            const { url, token, interview } = assistant.requests.at(-1);
            assert.equal(url, '/answers/questions');
            assert.equal(token, `Bearer ${ASSISTANT_TOKEN}`);
            assert.equal(interview.code, 'second first try');
            assert.deepEqual(interview.attempts.map(({ code, passed, total }) => [code, passed, total]), [['first try', 1, 1]]);
            assert.deepEqual(interview.tests, [{ input: 'a', expected: 'got a', hidden: true, passed: true, output: 'got a' }]);
            assert.equal(interview.can_run, true);
            assert.doesNotMatch(JSON.stringify(interview), /Hanna|Eddie|SECRET/);

            // The same question about the same code costs nothing.
            const count = assistant.requests.length;
            assert.equal((await host.send('assistant', { kind: 'questions' })).ok, true);
            assert.equal(assistant.requests.length, count);
            await host.send('assistant', { kind: 'scorecard' });
            assert.equal(assistant.requests.length, count + 1);
        });

        it('is only for hosts, and does one thing at a time', async () => {
            const { host, eddie } = await openSpace();
            host.code.insert(0, 'x');
            await host.lastEdit;
            for (const event of ['assistant', 'assistant-info', 'check-growth']) {
                assert.equal((await eddie.send(event, { kind: 'questions' })).error, 'not-allowed');
            }
            assert.equal((await host.send('assistant', { kind: 'poem' })).error, 'invalid');
            let finish;
            assistant.wait = new Promise((resolve) => (finish = resolve));
            const count = assistant.requests.length;
            const first = host.send('assistant', { kind: 'questions' });
            await until(() => assistant.requests.length === count + 1);
            assert.equal((await host.send('assistant', { kind: 'scorecard' })).error, 'assistant-working');
            finish();
            assert.equal((await first).ok, true);
        });

        it('says what is wrong, without the details', async () => {
            const { host } = await openSpace();
            host.code.insert(0, 'x');
            await host.lastEdit;
            for (const [status, detail, error] of [
                [502, 'assistant-key', 'assistant-key'],
                [503, 'assistant-busy', 'assistant-busy'],
                [422, [{ msg: 'x' }], 'assistant-failed'],
            ]) {
                Object.assign(assistant, { status, detail });
                assert.equal((await host.send('assistant', { kind: 'questions' })).error, error);
            }
            assistant.status = 200;
            assert.equal((await host.send('assistant', { kind: 'questions' })).ok, true);
        });

        it('can try the code, with the right token', async () => {
            const run = (token, body) =>
                fetch(`${server.url}/internal/run`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                    body: JSON.stringify(body),
                });
            const job = { language: 'c', code: 'x'.repeat(200_000), stdin: '5' };
            assert.equal((await run('wrong', job)).status, 401);
            assert.equal((await run('', job)).status, 401);
            assert.equal((await run(ASSISTANT_TOKEN, { language: 'c' })).status, 400);
            assert.deepEqual(await (await run(ASSISTANT_TOKEN, job)).json(), { status: 'ok', output: 'got 5' });
        });
    });

    it('shows only hosts how the code grows, for problems from the library', async () => {
        const { id, token, host, eddie } = await openSpace();
        assert.equal(host.state.canMeasureGrowth, false);
        assert.equal((await host.send('check-growth')).error, 'invalid');
        await host.send('use-problem', { id: 'pair-with-sum' });
        await until(() => host.state.canMeasureGrowth);
        assert.equal((await host.send('check-growth')).ok, true);
        await until(() => host.state.growth?.running === false);
        assert.equal(host.state.growth.time, 'linear');
        assert.ok(!('growth' in eddie.state) && !('canMeasureGrowth' in eddie.state));
        const replay = await fetch(`${server.url}/collab/playback/${id}`, { headers: { Authorization: `Bearer ${token}` } });
        assert.ok((await replay.json()).events.every(({ kind }) => kind !== 'growth'));

        await host.send('assistant', { kind: 'scorecard' });
        assert.match(assistant.requests.at(-1).interview.growth, /^Time grows about as fast as the input/);
        // Another problem has other inputs.
        await host.send('set-problem', { problem: 'Something else' });
        await until(() => !host.state.canMeasureGrowth);
    });

    describe('the endpoint for AI assistants', () => {
        async function connect(token) {
            const client = new Client({ name: 'test', version: '1.0.0' });
            const requestInit = { headers: { Authorization: `Bearer ${token}` } };
            await client.connect(new StreamableHTTPClientTransport(new URL(`${server.url}/mcp`), { requestInit }));
            const call = async (name, args = {}) => {
                const { content, isError = false } = await client.callTool({ name, arguments: args });
                return { text: content[0].text, isError };
            };
            return { client, call };
        }

        it('writes a problem that everyone sees', async () => {
            const { id, token, host, eddie } = await openSpace();
            const { client, call } = await connect(`${id}.${token}`);
            const { tools } = await client.listTools();
            assert.deepEqual(
                tools.map(({ name, annotations }) => [name, annotations.readOnlyHint]),
                [['get_interview', true], ['list_problems', true], ['use_library_problem', false], ['write_problem', false]]
            );
            host.code.insert(0, 'my code');
            await host.lastEdit;
            const written = await call('write_problem', {
                title: 'Echo',
                text: 'Print the input.',
                tests: [{ input: 'a', expected: 'a', hidden: false }, { input: 'b', expected: 'SECRET' }],
            });
            assert.match(written.text, /2 tests, 1 of them hidden/);
            await until(() => eddie.state.problem === 'Echo\n\nPrint the input.' && eddie.state.tests.length === 2);
            assert.doesNotMatch(JSON.stringify(eddie.received), /SECRET/);
            assert.equal(eddie.code.toString(), 'my code');
            const interview = JSON.parse((await call('get_interview')).text);
            assert.equal(interview.code, 'my code');
            assert.equal(interview.tests[1].expected, 'SECRET');
            await client.close();
        });

        it('uses the library, and refuses what is not valid', async () => {
            const { id, token, eddie } = await openSpace();
            const { client, call } = await connect(`${id}.${token}`);
            const list = JSON.parse((await call('list_problems')).text);
            assert.equal((await call('use_library_problem', { id: list[0].id })).isError, false);
            await until(() => eddie.state.problem.startsWith(list[0].title) && eddie.code.length > 0);
            const invalid = async (name, args) => {
                const result = await call(name, args).catch(() => ({ isError: true }));
                assert.equal(result.isError, true);
            };
            await invalid('use_library_problem', { id: 'nope' });
            await invalid('write_problem', { title: '', text: 'x', tests: [] });
            await invalid('write_problem', { title: 'x', text: 'x', tests: Array(21).fill({ input: '', expected: '' }) });
            await client.close();
        });

        it("only accepts a host's token, for that host's own space", async () => {
            const [a, b] = [await openSpace(), await openSpace()];
            for (const token of ['', a.token, `${a.id}.${a.eddieToken}`, `${b.id}.${a.token}`, `nope.${a.token}`]) {
                await assert.rejects(connect(token), undefined, token);
            }
        });
    });

    it('serves metrics to those with the token', async () => {
        const { host } = await openSpace();
        host.code.insert(0, 'x');
        await host.lastEdit;
        const get = (token) => fetch(`${server.url}/metrics`, { headers: { Authorization: `Bearer ${token}` } });
        assert.equal((await get('wrong')).status, 401);
        const text = await (await get(METRICS_TOKEN)).text();
        assert.match(text, /concusers_event_seconds_count\{event="edit"\} [1-9]/);
        assert.match(text, /concusers_http_seconds_count\{method="POST",route="\/collab\/createRoom",status="200"\} [1-9]/);
        assert.match(text, /concusers_query_seconds_count\{query="addEvent"\} [1-9]/);
        assert.match(text, /concusers_open_spaces [1-9]/);
    });

    it('answers as the API docs say', async () => {
        assert.match(await (await fetch(`${server.url}/docs/`)).text(), /ConcUsers API/);
        const docs = await (await fetch(`${server.url}/openapi.json`)).json();
        assert.deepEqual(docs, DOCUMENT);
        const ajv = new Ajv({ strict: false, validateFormats: false });
        ajv.addSchema(docs, 'docs');

        const { id, token } = await openSpace();
        const unknown = '00000000-0000-0000-0000-000000000000';
        const seen = new Set();
        async function check(method, path, status, { body, bearer, params = {} } = {}) {
            const url = path.replace(/\{(\w+)\}/g, (_, name) => params[name]);
            const resp = await fetch(server.url + url, {
                method: method.toUpperCase(),
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` },
                body: body && JSON.stringify(body),
            });
            assert.equal(resp.status, status, `${method} ${path}`);
            const pointer = [path, method, 'responses', status, 'content', 'application/json', 'schema']
                .map((part) => encodeURIComponent(String(part).replaceAll('~', '~0').replaceAll('/', '~1')))
                .join('/');
            const validate = ajv.compile({ $ref: `docs#/paths/${pointer}` });
            assert.ok(validate(await resp.json()), `${method} ${path} ${status}: ${ajv.errorsText(validate.errors)}`);
            seen.add(`${method} ${path}`);
        }
        await check('get', '/', 200);
        await check('post', '/collab/createRoom', 200, { body: { name: 'Hanna' } });
        await check('post', '/collab/createRoom', 400, { body: { name: '' } });
        await check('post', '/collab/joinRoom', 200, { body: { name: 'Eddie', collabId: id } });
        await check('post', '/collab/joinRoom', 404, { body: { name: 'Eddie', collabId: unknown } });
        await check('post', '/collab/hostAccess', 200, { body: { collabId: id, token } });
        await check('post', '/collab/hostAccess', 403, { body: { collabId: id, token: 'old' } });
        await check('get', '/collab/playback/{id}', 200, { params: { id }, bearer: token });
        await check('get', '/collab/playback/{id}', 403, { params: { id }, bearer: 'x' });
        await check('post', '/internal/run', 200, { body: { language: 'c', code: 'x', stdin: '' }, bearer: ASSISTANT_TOKEN });
        await check('get', '/metrics', 401);
        const all = Object.entries(docs.paths).flatMap(([path, methods]) => Object.keys(methods).map((method) => `${method} ${path}`));
        assert.deepEqual([...seen].sort(), all.sort());
    });
});

it('leaves out what is turned off', async () => {
    const server = await startServer();
    try {
        const { body } = await server.post('/collab/createRoom', { name: 'Hanna' });
        const host = await server.connect(body.collabId, body.token);
        assert.equal(host.joined.canAssist, false);
        assert.equal((await host.send('assistant', { kind: 'questions' })).error, 'assistant-off');
        assert.equal((await host.send('assistant-info')).error, 'assistant-off');
        for (const path of ['/metrics', '/internal/run']) assert.equal((await fetch(server.url + path)).status, 404);
    } finally {
        await server.stop();
    }
});
