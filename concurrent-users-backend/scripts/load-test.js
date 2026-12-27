/**
 * Fills spaces with people who type, and measures how long it takes until the others see it.
 *
 *   node scripts/load-test.js [options] http://localhost:4000 [more servers]
 *
 * With several servers, each space is on one of them, as deploy/nginx.conf does it. Aim it at
 * the servers themselves: a load balancer hides that these people have different addresses,
 * and the server then stops them for joining too fast.
 */
const { fork } = require('child_process');
const { cpus } = require('os');
const { monitorEventLoopDelay } = require('perf_hooks');
const { parseArgs } = require('util');
const { io } = require('socket.io-client');
const Y = require('yjs');

const { values, positionals: urls } = parseArgs({
    allowPositionals: true,
    options: {
        spaces: { type: 'string', default: '100' },
        people: { type: 'string', default: '3' },
        /** Keys that one person in each space presses every second. Six is a fast typist. */
        keys: { type: 'string', default: '6' },
        seconds: { type: 'string', default: '15' },
        /** Puts the people in each space on different servers, so that every edit goes through Redis. */
        spread: { type: 'boolean', default: false },
        /** Also shows how busy each server is. This is its METRICS_TOKEN. */
        'metrics-token': { type: 'string' },
        /** How many processes play the people. */
        processes: { type: 'string', default: String(Math.max(1, Math.floor(cpus().length / 2))) },
        json: { type: 'boolean', default: false },
    },
});
const [people, keys, seconds] = [values.people, values.keys, values.seconds].map(Number);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const percentile = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? NaN;

async function post(url, path, body) {
    const address = Array.from({ length: 4 }, () => Math.floor(Math.random() * 256)).join('.');
    const resp = await fetch(url + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': address },
        body: JSON.stringify(body),
    });
    if (!resp.ok) throw new Error(`${path} answered with HTTP ${resp.status}`);
    return resp.json();
}

async function connect(url, collabId, token) {
    const socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    const doc = new Y.Doc();
    const joined = await socket.emitWithAck('join', {
        collabId, token, clientId: doc.clientID, stateVector: Y.encodeStateVector(doc),
    });
    if (!joined.ok) throw new Error(`Could not join: ${joined.error}`);
    return { socket, doc };
}

/** Opens one space. The first person types and the others watch. */
async function openSpace(number, delays) {
    const urlOf = (person) => urls[(values.spread ? person : number) % urls.length];
    const { collabId, token } = await post(urlOf(0), '/collab/createRoom', { name: 'Load test' });
    const typist = await connect(urlOf(0), collabId, token);
    const watchers = [];
    for (let i = 1; i < people; i++) {
        const access = await post(urlOf(i), '/collab/joinRoom', { name: `Watcher ${i}`, collabId });
        watchers.push(await connect(urlOf(i), collabId, access.token));
    }

    // Edits from one person arrive in order, so counting them is enough to match them up.
    const sentAt = [];
    const seen = watchers.map(() => 0);
    watchers.forEach(({ socket }, i) => {
        socket.on('edit', () => delays.push(performance.now() - sentAt[seen[i]++]));
    });
    // About as large as a real one. Browsers send one each time the cursor moves.
    const cursor = Buffer.alloc(180, 1);
    const code = typist.doc.getText('code');
    typist.doc.on('update', (update) => {
        sentAt.push(performance.now());
        typist.socket.emit('edit', update, () => {});
        typist.socket.emit('awareness', cursor);
    });

    return {
        async type(until) {
            // Not everyone in step with everyone else.
            await wait(Math.random() * (1000 / keys));
            for (let next = performance.now(); next < until; next += 1000 / keys) {
                await wait(next - performance.now());
                code.insert(code.length, code.length % 40 === 39 ? '\n' : 'x');
            }
        },
        missing: () => seen.reduce((sum, count) => sum + sentAt.length - count, 0),
        sent: () => sentAt.length,
        close: () => [typist, ...watchers].forEach(({ socket }) => socket.disconnect()),
    };
}

/** One of the processes. Each has a share of the spaces. */
async function play({ numbers }) {
    const delays = [];
    const spaces = [];
    const work = async () => {
        while (numbers.length) spaces.push(await openSpace(numbers.shift(), delays));
    };
    await Promise.all(Array.from({ length: 10 }, work));
    process.send('ready');
    await new Promise((resolve) => process.once('message', resolve));

    const lag = monitorEventLoopDelay({ resolution: 5 });
    lag.enable();
    const until = performance.now() + seconds * 1000;
    await Promise.all(spaces.map((space) => space.type(until)));
    lag.disable();
    process.send('typed');
    await wait(2_000);
    const results = {
        delays,
        sent: spaces.reduce((sum, space) => sum + space.sent(), 0),
        missing: spaces.reduce((sum, space) => sum + space.missing(), 0),
        // What this process itself adds to the delays.
        lag: (lag.percentile(95) - 5e6) / 1e6,
    };
    spaces.forEach((space) => space.close());
    process.send(results, () => process.disconnect());
}

async function readProcessorTime() {
    if (!values['metrics-token']) return urls.map(() => NaN);
    const headers = { Authorization: `Bearer ${values['metrics-token']}` };
    return Promise.all(
        urls.map(async (url) => {
            const text = await (await fetch(`${url}/metrics`, { headers })).text();
            return Number(text.match(/^process_cpu_seconds_total (\S+)/m)?.[1]);
        })
    );
}

async function main() {
    if (!urls.length) throw new Error('Say which server to test, such as http://localhost:4000');
    const spaces = Number(values.spaces);
    const count = Math.min(spaces, Number(values.processes));
    const players = Array.from({ length: count }, (_, i) => {
        const player = fork(__filename, process.argv.slice(2), { env: { ...process.env, LOAD_TEST_PLAYER: '1' } });
        player.send({ numbers: Array.from({ length: spaces }, (_, n) => n).filter((n) => n % count === i) });
        player.on('exit', (code) => code && process.exit(code));
        return player;
    });
    const heard = () => Promise.all(players.map((player) => new Promise((resolve) => player.once('message', resolve))));

    await heard();
    const before = await readProcessorTime();
    const started = performance.now();
    players.forEach((player) => player.send('type'));
    await heard();
    const after = await readProcessorTime();
    const took = (performance.now() - started) / 1000;
    const results = await heard();

    const delays = Float64Array.from(results.flatMap((result) => result.delays)).sort();
    const sum = (name) => results.reduce((total, result) => total + result[name], 0);
    const summary = {
        servers: urls.length,
        spaces,
        people: spaces * people,
        editsPerSecond: Math.round(sum('sent') / took),
        p50: percentile(delays, 0.5),
        p95: percentile(delays, 0.95),
        p99: percentile(delays, 0.99),
        missing: sum('missing'),
        processor: after.map((time, i) => Math.round(((time - before[i]) / took) * 100)),
        testLag: Math.max(...results.map(({ lag }) => lag)),
    };
    if (values.json) {
        console.log(JSON.stringify(summary));
        return;
    }
    const ms = (value) => `${value.toFixed(1)} ms`;
    console.log(`${summary.people} people in ${spaces} spaces, ${summary.editsPerSecond} edits a second, on ${urls.length} server(s)`);
    console.log(`Until others saw an edit: half within ${ms(summary.p50)}, 95% within ${ms(summary.p95)}, 99% within ${ms(summary.p99)}`);
    console.log(`Edits that didn't arrive within 2 seconds of the end: ${summary.missing}`);
    if (values['metrics-token']) console.log(`Processor use: ${summary.processor.map((share) => `${share}%`).join(', ')} of one core`);
    if (summary.testLag > 5) console.log(`This test was slow itself, by up to ${ms(summary.testLag)}. The real delays are shorter.`);
}

if (process.env.LOAD_TEST_PLAYER) process.once('message', (share) => play(share).catch((e) => { console.error(e.message); process.exit(1); }));
else main().catch((e) => { console.error(e.message); process.exit(1); });
