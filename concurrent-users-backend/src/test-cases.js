const { randomUUID } = require('crypto');

const MAX_PROBLEM_LENGTH = 20_000;
const MAX_TESTS = 20;
const MAX_TEXT_LENGTH = 10_000;
const MAX_TOTAL_LENGTH = 100_000;
const MAX_SAVED_OUTPUT = 4_000;

const isText = (value) => typeof value === 'string' && value.length <= MAX_TEXT_LENGTH;

/**
 * Checks tests sent by a host. A test keeps its id only while its input and expected output
 * stay the same, so that a result never counts for a test that has changed since.
 *
 * @returns the tests to save, or null if they aren't valid.
 */
function cleanTests(sent, current) {
    if (!Array.isArray(sent) || sent.length > MAX_TESTS) return null;
    if (!sent.every((test) => isText(test?.input) && isText(test.expected))) return null;
    const total = sent.reduce((sum, { input, expected }) => sum + input.length + expected.length, 0);
    if (total > MAX_TOTAL_LENGTH) return null;
    return sent.map(({ id, input, expected, hidden }) => {
        const isSame = current.some((test) => test.id === id && test.input === input && test.expected === expected);
        return { id: isSame ? id : randomUUID(), input, expected, hidden: Boolean(hidden) };
    });
}

const trimLines = (text) =>
    text
        .split('\n')
        .map((line) => line.trimEnd())
        .join('\n')
        .trimEnd();

/** Spaces at the ends of lines and blank lines at the end are easy to miss, so they don't count. */
const matches = (output, expected) => trimLines(output) === trimLines(expected);

/**
 * Runs the code with the shared input, and once more for each test. Every run is separate,
 * so that a program can't keep a hidden test's input and print it later.
 *
 * @param onProgress gets the results so far, each time there are more.
 * @returns { ok, output, error, tests: [{ id, passed, output }] }. ok and output are for the
 *   shared input, and null if it wasn't used. error says why tests are missing from the list.
 */
async function runWithTests({ runner, language, code, input, tests, onProgress }) {
    const results = { ok: null, output: null, error: null, tests: [] };
    const visible = tests.filter((test) => !test.hidden);
    const jobs = [...visible, ...tests.filter((test) => test.hidden)].map((test) => ({ test, stdin: test.input }));
    if (input.trim() || !visible.length) jobs.unshift({ stdin: input });

    async function runJob({ test, stdin }, isFirst) {
        const result = await runner.run({ language, code, stdin });
        const ok = result.status === 'ok';
        if (!test) Object.assign(results, { ok, output: result.output });
        // Everyone sees this error. The first input is never a hidden test, so it can't leak one.
        if (result.status === 'unavailable' || (isFirst && result.status === 'compile-error')) {
            results.error = result.output;
        } else if (test) {
            const output = (ok ? result.stdout : result.output).slice(0, MAX_SAVED_OUTPUT);
            results.tests.push({ id: test.id, passed: ok && matches(result.stdout, test.expected), output });
        }
        onProgress(results);
    }

    await runJob(jobs.shift(), true);
    const work = async () => {
        while (jobs.length && !results.error) await runJob(jobs.shift(), false);
    };
    await Promise.all([work(), work()]);
    return results;
}

module.exports = { cleanTests, matches, runWithTests, MAX_PROBLEM_LENGTH, MAX_TESTS, MAX_TEXT_LENGTH };
