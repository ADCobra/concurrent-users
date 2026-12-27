const problems = require('./problems');
const { writeStarters } = require('./starters');

/** Ready-made problems, with starter code in every language and test cases. */
const LIBRARY = problems.map(({ id, title, level, topic, text, signature, examples, hidden }) => ({
    id,
    title,
    level,
    topic,
    text,
    starters: writeStarters(signature),
    tests: [
        ...examples.map(([input, expected]) => ({ input, expected, hidden: false })),
        ...hidden.map(([input, expected]) => ({ input, expected, hidden: true })),
    ],
}));

module.exports = { LIBRARY };
