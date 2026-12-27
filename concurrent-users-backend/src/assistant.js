const { createHash } = require('crypto');
const { describeInterview } = require('./interview');

const KINDS = ['questions', 'scorecard'];
const MAX_PER_HOUR = 20;
const HOUR_MS = 60 * 60_000;
const HEALTH_TIMEOUT_MS = 5_000;
// A model that thinks and runs code a few times can need minutes.
const ANSWER_TIMEOUT_MS = 170_000;
/** What the service may answer when something is wrong. Everything else is just a failure. */
const KNOWN_ERRORS = ['assistant-key', 'assistant-busy', 'no-code'];

/**
 * Asks the service in ../concurrent-users-assistant for help with an interview. Its answers
 * are drafts for the host. Nothing else happens with them.
 */
function createAssistant({ url, token, store, cluster, runner, metrics }) {
    if (!url) return { enabled: false, describe: () => 'assistant-off', ask: async () => 'assistant-off' };
    if (!token) throw new Error('ASSISTANT_URL also needs ASSISTANT_TOKEN');
    const base = url.replace(/\/+$/, '');

    async function request(kind, interview) {
        const done = metrics.assistantSeconds.startTimer({ kind });
        try {
            const resp = await fetch(`${base}/answers/${kind}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify(interview),
                signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
            });
            const body = await resp.json();
            if (resp.ok) return { answer: body };
            console.error(`The assistant answered with HTTP ${resp.status}:`, JSON.stringify(body.detail).slice(0, 300));
            return KNOWN_ERRORS.includes(body.detail) ? body.detail : 'assistant-failed';
        } catch (e) {
            console.error('Could not reach the assistant:', e.message);
            return e.name === 'TimeoutError' ? 'assistant-busy' : 'assistant-down';
        } finally {
            done();
        }
    }

    return {
        enabled: true,

        /** Which model it uses, so that the host knows where the code goes. */
        async describe() {
            try {
                const resp = await fetch(`${base}/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
                const { model } = await resp.json();
                return { model };
            } catch {
                return 'assistant-down';
            }
        },

        /** @returns { answer }, or an error code. */
        async ask(kind, space) {
            const release = await cluster.lock(`assistant:${space.id}`, ANSWER_TIMEOUT_MS + 10_000);
            if (!release) return 'assistant-working';
            try {
                const interview = await describeInterview(space, { store, canRun: runner.enabled });
                if (!interview.code.trim()) return 'no-code';
                // Asking again about the same code would cost money and say the same.
                const key = createHash('sha256').update(JSON.stringify([space.id, kind, interview])).digest('hex');
                const known = await cluster.recall(key);
                if (known) return known;
                if (!(await cluster.allow(`assistant:${space.id}`, MAX_PER_HOUR, HOUR_MS))) return 'assistant-limit';
                const result = await request(kind, interview);
                if (result.answer) await cluster.remember(key, result);
                return result;
            } finally {
                await release();
            }
        },
    };
}

module.exports = { createAssistant, KINDS };
