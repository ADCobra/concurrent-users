/** Allows `max` calls per key in each window. */
function createLimiter(max, windowMs) {
    const counts = new Map();
    let windowStart = Date.now();
    return function allow(key) {
        const now = Date.now();
        if (now - windowStart > windowMs) {
            counts.clear();
            windowStart = now;
        }
        const count = (counts.get(key) ?? 0) + 1;
        counts.set(key, count);
        return count <= max;
    };
}

function cleanName(input) {
    if (typeof input !== 'string') return null;
    const name = input.trim().slice(0, 40);
    return name.length >= 3 ? name : null;
}

module.exports = { createLimiter, cleanName };
