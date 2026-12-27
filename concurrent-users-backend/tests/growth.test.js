const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { describe, it } = require('node:test');
const { measureGrowth } = require('../src/growth');
const { LIBRARY } = require('../src/library');
const problems = require('../src/library/problems');
const { SIZES, makeInput } = require('../src/library/sizes');
const { createRunner, findExecutor } = require('../src/runner');
const { IMAGES } = require('../src/runner/docker');
const solutions = require('./solutions');

/** Pretends to run a program that takes this long, and this much memory, for each size. */
function pretend(seconds, { memoryKb = () => 40_000, timeLimit = 5, failAbove = Infinity } = {}) {
    const sizes = [];
    const runner = createRunner(async ({ size: { size } }) => {
        sizes.push(size);
        const time = 0.04 + seconds(size);
        const status = size > failAbove ? 'error' : time > timeLimit ? 'limit' : 'ok';
        return { status, stdout: '', stderr: '', exitCode: 0, seconds: time, memoryKb: memoryKb(size) };
    });
    const measure = () =>
        measureGrowth({ runner, language: 'c', code: 'x', libraryId: 'pair-with-sum', onProgress: () => {} });
    return { measure, sizes };
}

describe('how the time grows', () => {
    const shapes = {
        linear: (n) => n * 2e-6,
        'n log n is close to linear': (n) => n * Math.log2(n) * 1e-7,
        quadratic: (n) => n * n * 1e-9,
        'quadratic and slow': (n) => n * n * 1e-7,
        cubic: (n) => n ** 3 * 1e-9,
        explosive: (n) => 2 ** n * 1e-8,
        'too fast to measure is close to linear': (n) => n * 1e-8,
    };
    const expected = ['linear', 'linear', 'quadratic', 'quadratic', 'cubic', 'explosive', 'linear'];
    Object.entries(shapes).forEach(([name, shape], i) => {
        it(name, async () => {
            const { time, summary } = await pretend(shape).measure();
            assert.equal(time, expected[i], summary);
        });
    });

    it('says when a solution stops too early', async () => {
        const { time, stop, summary } = await pretend((n) => n * 1e-8, { failAbove: 5_000 }).measure();
        assert.equal(time, null);
        assert.equal(stop.size, 6_400);
        assert.match(summary, /It crashed with 6,400 numbers, which is within the problem's limit of 10,000/);
        const later = await pretend((n) => n * 1e-8, { failAbove: 20_000 }).measure();
        assert.match(later.summary, /which is more than the problem's limit/);
    });

    it('says how the memory grows', async () => {
        const flat = await pretend((n) => n * 2e-6).measure();
        assert.equal(flat.memory, 'flat');
        const table = await pretend((n) => n * n * 1e-8, { memoryKb: (n) => 8_000 + (n * n) / 1_000 }).measure();
        assert.equal(table.memory, 'quadratic');
    });

    it('stops at a compile error', async () => {
        const runner = createRunner(async () => ({ status: 'compile-error', stdout: '', stderr: 'no ;', exitCode: 1 }));
        const result = await measureGrowth({ runner, language: 'c', code: '', libraryId: 'tidy-path', onProgress() {} });
        assert.match(result.error, /no ;/);
        assert.deepEqual(result.points, []);
    });
});

const read = {
    int: Number,
    ints: (line) => line.split(' ').map(Number),
    text: (line) => line,
    words: (line) => line.split(' '),
};

it('makes inputs of the right size for every problem', () => {
    assert.deepEqual(Object.keys(SIZES).sort(), LIBRARY.map(({ id }) => id).sort());
    for (const { id, signature: { name, args } } of problems) {
        const small = makeInput({ libraryId: id, size: 400 });
        assert.equal(small, makeInput({ libraryId: id, size: 400 }), `${id} is the same every time`);
        const lines = small.trimEnd().split('\n');
        const answer = solutions[name](...args.map(({ type }, i) => (type === 'lines' ? lines : read[type](lines[i]))));
        assert.ok(!Number.isNaN(answer) && answer !== undefined, id);
        const { length } = makeInput({ libraryId: id, size: 409_600 });
        assert.ok(length < 8_000_000, `${id}: ${length}`);
        if (id !== 'fewest-coins') assert.ok(length > small.length * 500, `${id}: ${length}`);
    }
});

const hasImages = IMAGES.every((image) => spawnSync('docker', ['image', 'inspect', image]).status === 0);
it('tells real solutions apart', { skip: !hasImages && 'needs Docker and "npm run runner:setup"' }, async () => {
    const runner = createRunner(findExecutor('docker', {}));
    const measure = (language, code) =>
        measureGrowth({ runner, language, code, libraryId: 'pair-with-sum', onProgress: () => {} });
    const [fast, slow] = await Promise.all([
        measure(
            'python',
            `numbers, target = list(map(int, input().split())), int(input())
seen = {}
for i, n in enumerate(numbers):
    if target - n in seen: print(seen[target - n], i)
    seen[n] = i`
        ),
        measure(
            'javascript',
            `const [a, b] = require('fs').readFileSync(0, 'utf8').split('\\n');
const n = a.split(' ').map(Number);
for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) if (n[i] + n[j] === +b) console.log(i, j);`
        ),
    ]);
    assert.equal(fast.time, 'linear', fast.summary);
    assert.equal(fast.memory, 'linear', fast.summary);
    assert.equal(slow.time, 'quadratic', slow.summary);
});
