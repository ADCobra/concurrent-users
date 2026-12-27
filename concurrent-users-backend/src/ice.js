const CLOUDFLARE = 'https://rtc.live.cloudflare.com';
const STUN_ONLY = [{ urls: ['stun:stun.cloudflare.com:3478'] }];
const LASTS_SECONDS = 24 * 60 * 60;

/**
 * Finds the servers that help two browsers in a call reach each other. STUN is enough on
 * most home networks. Strict ones, such as some offices, need a relay (TURN) too, which
 * takes a key: https://developers.cloudflare.com/realtime/turn/
 *
 * @returns a function that resolves to a list for the browser's RTCPeerConnection.
 */
function createIceServers({ keyId, apiToken, url = CLOUDFLARE } = {}) {
    if (!keyId || !apiToken) return async () => STUN_ONLY;
    return async function getIceServers() {
        try {
            const resp = await fetch(`${url}/v1/turn/keys/${keyId}/credentials/generate-ice-servers`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ ttl: LASTS_SECONDS }),
                signal: AbortSignal.timeout(5_000),
            });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            return (await resp.json()).iceServers;
        } catch (e) {
            console.error('Could not get a relay, so calls may fail on strict networks:', e.message);
            return STUN_ONLY;
        }
    };
}

module.exports = { createIceServers };
