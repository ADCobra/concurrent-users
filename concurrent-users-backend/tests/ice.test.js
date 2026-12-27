const assert = require('node:assert/strict');
const http = require('node:http');
const { it } = require('node:test');
const { createIceServers } = require('../src/ice');

it('asks for a relay when there is a key, and does without one if that fails', async () => {
    let status = 201;
    const requests = [];
    const relay = { urls: ['turn:relay.example'], username: 'u', credential: 'c' };
    const fake = http.createServer((req, res) => {
        requests.push([req.url, req.headers.authorization]);
        res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ iceServers: [relay] }));
    });
    await new Promise((resolve) => fake.listen(0, resolve));
    try {
        const getIceServers = createIceServers({
            keyId: 'key',
            apiToken: 'secret',
            url: `http://127.0.0.1:${fake.address().port}`,
        });
        assert.deepEqual(await getIceServers(), [relay]);
        assert.deepEqual(requests, [['/v1/turn/keys/key/credentials/generate-ice-servers', 'Bearer secret']]);
        status = 500;
        assert.match((await getIceServers())[0].urls[0], /^stun:/);
        assert.match((await createIceServers()())[0].urls[0], /^stun:/);
    } finally {
        fake.close();
    }
});
