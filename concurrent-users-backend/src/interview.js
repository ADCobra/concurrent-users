const Y = require('yjs');

const MAX_ATTEMPTS = 12;
const MAX_CODE_LENGTH = 200_000;
const MAX_OUTPUT_LENGTH = 20_000;

/**
 * What an AI gets to see of an interview: the problem, the code, and how it got there. It has
 * no names, chat or notes. See Interview in ../concurrent-users-assistant/assistant/schemas.py.
 */
async function describeInterview(space, { store, canRun }) {
    await space.saveEdits();
    const events = await store.getEvents(space.id);
    const doc = new Y.Doc();
    let startedAt = null;
    let lastAt = null;
    let attempts = [];
    // As one change, because that is faster.
    doc.transact(() => {
        for (const { at, kind, update, data } of events) {
            if (kind === 'problem' && data.startedOver) {
                startedAt = at;
                attempts = [];
            }
            if (kind === 'edit') Y.applyUpdate(doc, new Uint8Array(update));
            if (kind !== 'edit' && kind !== 'run') continue;
            startedAt ??= at;
            lastAt = at;
            if (kind === 'run') {
                // Runs from before there were tests don't have any.
                const { tests = [] } = data;
                attempts.push({
                    minute: toMinutes(at - startedAt),
                    code: doc.getText('code').toString().slice(0, MAX_CODE_LENGTH),
                    passed: tests.filter(({ passed }) => passed).length,
                    total: tests.length,
                });
            }
        }
    });

    const { run, growth } = space;
    return {
        problem: space.settings.problem,
        language: space.language,
        code: space.text('code').slice(0, MAX_CODE_LENGTH),
        tests: space.settings.tests.map(({ id, input, expected, hidden }) => {
            const result = run?.tests?.find((test) => test.id === id);
            return { input, expected, hidden, passed: result?.passed ?? null, output: result?.output ?? null };
        }),
        run_output: run?.output?.slice(0, MAX_OUTPUT_LENGTH) ?? null,
        attempts: attempts.slice(-MAX_ATTEMPTS),
        growth: growth?.summary ?? null,
        minutes: startedAt === null ? 0 : toMinutes(lastAt - startedAt),
        can_run: canRun,
    };
}

const toMinutes = (ms) => Math.round(ms / 6_000) / 10;

module.exports = { describeInterview };
