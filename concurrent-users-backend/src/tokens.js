const { createHash, timingSafeEqual } = require('crypto');

const hash = (text) => createHash('sha256').update(text).digest();

/** The token that came with a request, or an empty string. */
const readToken = (req) => req.get('Authorization')?.replace(/^Bearer /i, '') ?? '';

/** Lets a request through only with this token. For other services, not for people. */
function requireToken(token) {
    return (req, res, next) => {
        // Hashes have the same length, which this comparison needs.
        if (timingSafeEqual(hash(readToken(req)), hash(token))) next();
        else res.status(401).json({ error: 'wrong-token' });
    };
}

module.exports = { readToken, requireToken };
