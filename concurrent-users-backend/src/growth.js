const { SIZES } = require('./library/sizes');

const START = 100;
const STEP = 4;
const LARGEST = START * STEP ** 6;
/** For solutions that can't even finish the first size in time. */
const SMALL = [10, 20, 40];
/**
 * Smaller differences than these come from the language or the clock, and not from the code.
 * A language that needs more to start, such as Java, also varies more.
 */
const MIN_SECONDS = 0.05;
const MIN_MEMORY_KB = 4_096;
const MIN_SHARE_OF_START = 0.25;

const NAMES = {
    flat: 'stays about the same',
    linear: 'grows about as fast as the input (n or n log n)',
    faster: 'grows a bit faster than the input (about n^1.5)',
    quadratic: 'grows with the square of the input (about n²)',
    cubic: 'grows with the cube of the input (about n³)',
    explosive: 'explodes: a little more input takes many times as long',
};

const formatCount = (count) => count.toLocaleString('en-US');

/**
 * How fast something grows, from its two largest measurements. If the input grows 4 times and
 * the time 16 times, the exponent is 2, so it's quadratic.
 *
 * @param points [size, value] pairs, by size. The first is what the program needs for nothing.
 * @returns null when there is too little to go by.
 */
function findExponent(points, minimum) {
    if (points.length < 3) return null;
    const [, base] = points[0];
    const least = Math.max(minimum, base * MIN_SHARE_OF_START);
    const above = points.slice(1).map(([size, value]) => [size, value - base]).filter(([, value]) => value >= least);
    if (above.length < 2) return null;
    const [[n1, v1], [n2, v2]] = above.slice(-2);
    return Math.log(v2 / v1) / Math.log(n2 / n1);
}

function nameExponent(exponent) {
    if (exponent < 1.3) return 'linear';
    if (exponent < 1.7) return 'faster';
    if (exponent < 2.5) return 'quadratic';
    if (exponent < 3.5) return 'cubic';
    return 'explosive';
}

function nameTime(points, stop) {
    const exponent = findExponent(points.map(({ size, seconds }) => [size, seconds]), MIN_SECONDS);
    if (exponent !== null) return nameExponent(exponent);
    // Anything slower would have taken minutes for the largest input.
    if (points.at(-1)?.size === LARGEST) return 'linear';
    // It went from too fast to measure to too slow to finish.
    const isSudden = stop?.status === 'limit' && points.length > 0 && stop.size <= points.at(-1).size * 2;
    return isSudden ? 'explosive' : null;
}

function nameMemory(points) {
    const known = points.filter(({ memoryKb }) => memoryKb).map(({ size, memoryKb }) => [size, memoryKb]);
    if (known.length < 3) return null;
    const [base, most] = [known[0][1], known.at(-1)[1]];
    if (most - base < Math.max(MIN_MEMORY_KB, base * MIN_SHARE_OF_START)) return 'flat';
    const exponent = findExponent(known, MIN_MEMORY_KB);
    if (exponent !== null) return exponent < 0.3 ? 'flat' : nameExponent(exponent);
    return known.at(-1)[0] === LARGEST ? 'linear' : null;
}

/** Says it in words, for the host and for the assistant. */
function describeGrowth({ unit, limit, points, stop, time, memory }) {
    const sentences = [];
    if (time) sentences.push(`Time ${NAMES[time]}.`);
    else if (points.length) sentences.push('There were too few measurements to say how the time grows.');
    const largest = points.at(-1);
    if (largest) {
        sentences.push(`With ${formatCount(largest.size)} ${unit} it took ${largest.seconds.toFixed(2)} s.`);
        const most = Math.max(...points.map(({ memoryKb }) => memoryKb ?? 0));
        if (memory) sentences.push(`Memory ${NAMES[memory]}, up to ${Math.round(most / 1024)} MB.`);
    }
    if (stop) {
        const what = { limit: 'It ran out of time or memory', 'output-limit': 'It printed too much' }[stop.status] ?? 'It crashed';
        const allowed = `the problem's limit of ${formatCount(limit)}`;
        const where = stop.size > limit ? `which is more than ${allowed}` : `which is within ${allowed}`;
        sentences.push(`${what} with ${formatCount(stop.size)} ${unit}, ${where}.`);
    }
    return sentences.join(' ');
}

/**
 * Runs a solution to a library problem with larger and larger inputs, to see how its time and
 * memory grow. It doesn't check the answers, which is what tests are for.
 *
 * @param onProgress gets the points so far.
 * @returns { error } if it couldn't run at all, or what describeGrowth takes, with a summary.
 */
async function measureGrowth({ runner, language, code, libraryId, onProgress }) {
    const { unit, limit } = SIZES[libraryId];
    const points = [];
    let error = null;

    /** @returns null if it worked, or else where it stopped and why. */
    async function measure(size) {
        const result = await runner.run({ language, code, size: { libraryId, size }, measure: true });
        const isBroken = result.status === 'error' && size === START;
        if (isBroken || ['unavailable', 'compile-error'].includes(result.status)) error = result.output;
        if (result.status !== 'ok') return { size, status: result.status };
        points.push({ size, seconds: result.seconds ?? 0, memoryKb: result.memoryKb });
        points.sort((a, b) => a.size - b.size);
        onProgress([...points]);
        return null;
    }
    /** Goes through the sizes until one doesn't work. */
    async function climb(sizes) {
        for (const size of sizes) {
            const stop = await measure(size);
            if (stop) return stop;
        }
        return null;
    }

    const sizes = [];
    for (let size = START; size <= LARGEST; size *= STEP) sizes.push(size);
    let stop = await climb(sizes);
    if (stop?.size === START && !error) stop = (await climb(SMALL)) ?? stop;
    // The steps are large, so there may be room for one more point below where it stopped.
    const between = stop && points.length && stop.size / 2;
    if (between > points.at(-1)?.size && !error) stop = (await measure(between)) ?? stop;
    if (error) return { error, points: [] };

    const result = { unit, limit, points, stop, time: nameTime(points, stop), memory: nameMemory(points) };
    return { error: null, ...result, summary: describeGrowth(result) };
}

module.exports = { describeGrowth, findExponent, measureGrowth };
