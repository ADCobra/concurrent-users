/**
 * Inputs of any size for the library's problems, to see how a solution slows down. They are
 * meant to be hard: a solution that is slow in the worst case should be slow on these.
 *
 * `limit` is the largest size that the problem promises.
 */

/** Numbers that look random, but are the same every time. */
function* scatter(seed = 7) {
    for (let value = seed; ; ) {
        value = (value * 1_103_515_245 + 12_345) % 2_147_483_648;
        yield value;
    }
}
const list = (count, make) => Array.from({ length: count }, (_, i) => make(i));
const numbers = (count, make) => list(count, make).join(' ');
const random = (count, below) => {
    const source = scatter();
    return list(count, () => (source.next().value >> 8) % below);
};
const rows = (count) => Math.max(2, Math.ceil(count / 200));

const SIZES = {
    'balanced-brackets': {
        unit: 'characters',
        limit: 10_000,
        make: (n) => '('.repeat(Math.ceil(n / 2)) + ')'.repeat(Math.ceil(n / 2)),
    },
    'pair-with-sum': {
        unit: 'numbers',
        limit: 10_000,
        // All but the last two are multiples of 3, so only those two can add up to the target.
        make: (n) => `${numbers(n - 2, (i) => 3 * i)} ${3 * n + 1} ${3 * n + 4}\n${6 * n + 5}`,
    },
    'squeeze-repeats': {
        unit: 'letters',
        limit: 10_000,
        make: (n) => list(Math.ceil(n / 50), (i) => 'abcdefghij'[i % 10].repeat(50)).join(''),
    },
    'most-common-word': {
        unit: 'words',
        limit: 10_000,
        make: (n) => random(n, 676).map((i) => `w${String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26))}`).join(' '),
    },
    'best-day-to-buy': { unit: 'prices', limit: 10_000, make: (n) => random(n, 10_000).join(' ') },
    'longest-stretch': {
        unit: 'characters',
        limit: 10_000,
        make: (n) => list(n, (i) => String.fromCharCode(33 + (i % 94))).join(''),
    },
    'tidy-path': { unit: 'characters', limit: 10_000, make: (n) => '/ab/./cd/..//ef'.repeat(Math.ceil(n / 15)) },
    'meeting-rooms': {
        unit: 'meetings',
        limit: 10_000,
        make(n) {
            const starts = random(n, 1_000_000);
            const lengths = random(n, 500);
            return `${starts.join(' ')}\n${starts.map((start, i) => start + 1 + lengths[n - 1 - i]).join(' ')}`;
        },
    },
    'rate-limiter': {
        unit: 'requests',
        limit: 10_000,
        make: (n) => `${numbers(n, (i) => i)}\n${Math.ceil(n / 4)}\n${Math.ceil(n / 2)}`,
    },
    'fewest-coins': { unit: 'as the amount', limit: 10_000, make: (n) => `1 5 12 19 25\n${n}` },
    'count-islands': {
        unit: 'squares',
        limit: 40_000,
        // Many islands of 3 by 3.
        make: (n) => list(rows(n), (row) => (row % 4 === 3 ? '.'.repeat(200) : '###.'.repeat(50))).join('\n'),
    },
    'rising-numbers': { unit: 'numbers', limit: 10_000, make: (n) => numbers(n, (i) => i + (i % 7) * 3) },
    'trapped-rain': { unit: 'buildings', limit: 10_000, make: (n) => random(n, 1_000).join(' ') },
    'fewest-edits': {
        unit: 'letters in each word',
        limit: 1_000,
        make(n) {
            const letters = random(2 * n, 26).map((i) => String.fromCharCode(97 + i)).join('');
            return `${letters.slice(0, n)}\n${letters.slice(n)}`;
        },
    },
    'way-out': {
        unit: 'squares',
        limit: 40_000,
        make(n) {
            const floor = list(rows(n), () => '.'.repeat(200));
            floor[0] = `S${floor[0].slice(1)}`;
            floor[floor.length - 1] = `${floor.at(-1).slice(1)}E`;
            return floor.join('\n');
        },
    },
};

const makeInput = ({ libraryId, size }) => `${SIZES[libraryId].make(size)}\n`;

module.exports = { SIZES, makeInput };
