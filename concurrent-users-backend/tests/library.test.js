const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { describe, it } = require('node:test');
const { LIBRARY } = require('../src/library');
const problems = require('../src/library/problems');
const { IMAGES, runInDocker } = require('../src/runner/docker');
const { matches } = require('../src/test-cases');
const solutions = require('./solutions');

const read = {
    int: Number,
    ints: (line) => line.split(' ').map(Number),
    text: (line) => line,
    words: (line) => line.split(' '),
};

describe('the problem library', () => {
    it('has the right answer for every test', () => {
        for (const { id, signature: { name, args }, examples, hidden } of problems) {
            for (const [input, expected] of [...examples, ...hidden]) {
                const lines = input.split('\n');
                const answer = solutions[name](...args.map(({ type }, i) => (type === 'lines' ? lines : read[type](lines[i]))));
                assert.equal(Array.isArray(answer) ? answer.join(' ') : String(answer), expected, `${id}: ${input}`);
            }
        }
    });

    it('has examples, hidden tests and a unique id for every problem', () => {
        assert.equal(new Set(LIBRARY.map(({ id }) => id)).size, LIBRARY.length);
        for (const { id, tests } of LIBRARY) {
            assert.ok(tests.filter((test) => !test.hidden).length >= 2, id);
            assert.ok(tests.filter((test) => test.hidden).length >= 3, id);
        }
    });

    const hasImages = IMAGES.every((image) => spawnSync('docker', ['image', 'inspect', image]).status === 0);
    it('has starter code that runs', { skip: !hasImages && 'needs Docker and "npm run runner:setup"' }, async () => {
        const jobs = LIBRARY.flatMap(({ id, starters, tests }) =>
            Object.entries(starters).map(([language, code]) => ({ id, language, code, stdin: tests[0].input }))
        );
        const work = async () => {
            for (let job = jobs.pop(); job; job = jobs.pop()) {
                const { status, stderr } = await runInDocker(job);
                assert.deepEqual([status, stderr], ['ok', ''], `${job.id} in ${job.language}`);
            }
        };
        await Promise.all([work(), work(), work()]);
    });
});

it("ignores spaces and blank lines that people can't see", () => {
    assert.ok(matches('a  \nb\n\n', 'a\nb'));
    assert.ok(!matches('a\n\nb', 'a\nb'));
    assert.ok(!matches(' a', 'a'));
});
