/**
 * The ready-made problems. `signature` is the function people write; starters.js turns it
 * into starter code. Tests are [input, expected output].
 *
 * Expected outputs are checked against tests/solutions.js, so add a solution there too.
 */
module.exports = [
    {
        id: 'balanced-brackets',
        title: 'Balanced brackets',
        level: 'Easy',
        topic: 'Stacks',
        text: `A line of text is balanced when every opening bracket, ( [ or {, is closed by the same kind of bracket, in the right order. Ignore everything else in the line.

The input is one line of up to 10,000 characters. Print true if it's balanced, or false if it isn't.`,
        signature: { name: 'isBalanced', args: [{ name: 'text', type: 'text' }], returns: 'bool' },
        examples: [['total = (a + b) * [c]', 'true'], ['(a + b] * c', 'false']],
        hidden: [['([)]', 'false'], ['(((', 'false'], [')(', 'false'], ['{[(x)]}[]()', 'true'], ['no brackets here', 'true']],
    },
    {
        id: 'pair-with-sum',
        title: 'Two numbers that add up',
        level: 'Easy',
        topic: 'Hash maps',
        text: `Exactly two numbers in a list add up to the target. Find their positions, counting from 0.

The first line of the input is the list, with 2 to 10,000 numbers. The second line is the target. Print the two positions, smaller one first.`,
        signature: {
            name: 'pairWithSum',
            args: [{ name: 'numbers', type: 'ints' }, { name: 'target', type: 'int' }],
            returns: 'ints',
        },
        examples: [['4 9 1 15 6\n16', '2 3'], ['8 3 5 11\n8', '1 2']],
        hidden: [['3 3\n6', '0 1'], ['-5 10 4 20 1\n-4', '0 4'], ['0 4 3 0\n0', '0 3'], ['1 5 9 14 23 2\n25', '4 5']],
    },
    {
        id: 'squeeze-repeats',
        title: 'Squeeze the repeats',
        level: 'Easy',
        topic: 'Strings',
        text: `Shorten a word by writing each run of the same letter as the letter and the length of the run. For example, aaabcc becomes a3b1c2.

The input is one word of 1 to 10,000 lowercase letters. Print the shortened word.`,
        signature: { name: 'squeeze', args: [{ name: 'word', type: 'text' }], returns: 'text' },
        examples: [['aaabcc', 'a3b1c2'], ['abc', 'a1b1c1']],
        hidden: [['z', 'z1'], ['wwwwwwwwwwww', 'w12'], ['aabbaa', 'a2b2a2'], ['bookkeeper', 'b1o2k2e2p1e1r1']],
    },
    {
        id: 'most-common-word',
        title: 'Most common word',
        level: 'Easy',
        topic: 'Hash maps',
        text: `Find the word that appears most often. If several words are tied, choose the one that appears first.

The input is one line of 1 to 10,000 lowercase words with spaces between them. Print the word.`,
        signature: { name: 'mostCommonWord', args: [{ name: 'words', type: 'words' }], returns: 'text' },
        examples: [['the cat and the dog', 'the'], ['red blue green', 'red']],
        hidden: [['only', 'only'], ['one two two three three three', 'three'], ['b a a b', 'b'], ['stop go go stop go stop stop', 'stop']],
    },
    {
        id: 'best-day-to-buy',
        title: 'Best day to buy',
        level: 'Easy',
        topic: 'Arrays',
        text: `You know the price of a share on each day. You may buy it on one day and sell it on a later day, once. Find the biggest profit you could have made. If every trade would lose money, the best choice is not to trade, and the profit is 0.

The input is one line of 1 to 10,000 prices, in order. Print the profit.`,
        signature: { name: 'bestProfit', args: [{ name: 'prices', type: 'ints' }], returns: 'int' },
        examples: [['8 3 6 2 9 5', '7'], ['9 7 4 1', '0']],
        hidden: [['5', '0'], ['3 3 3', '0'], ['1 10 2 20', '19'], ['10 2 8 1 6', '6']],
    },
    {
        id: 'longest-stretch',
        title: 'Longest stretch without repeats',
        level: 'Medium',
        topic: 'Sliding window',
        text: `Find the longest stretch of neighbouring characters in which no character appears twice.

The input is one line of 1 to 10,000 characters. Print the length of that stretch.`,
        signature: { name: 'longestStretch', args: [{ name: 'text', type: 'text' }], returns: 'int' },
        examples: [['concurrent', '5'], ['aaaa', '1']],
        hidden: [['x', '1'], ['abba', '2'], ['the quick brown fox', '11'], ['abcdefghijklmnopqrstuvwxyz', '26'], ['abcadbe', '5']],
    },
    {
        id: 'tidy-path',
        title: 'Tidy up a file path',
        level: 'Medium',
        topic: 'Stacks',
        text: `Simplify a file path that starts at the root folder:

- . means this folder, so it can go
- .. means the folder above, so it removes the folder before it, if there is one
- several slashes in a row count as one
- the result starts with / and doesn't end with one, unless it is just /

The input is one path of up to 10,000 characters. Print the shortest path to the same place.`,
        signature: { name: 'tidyPath', args: [{ name: 'path', type: 'text' }], returns: 'text' },
        examples: [['/home//hanna/./code/', '/home/hanna/code'], ['/home/hanna/../eddie', '/home/eddie']],
        hidden: [['/', '/'], ['/../..', '/'], ['/a/b/c/../../d/.//e', '/a/d/e'], ['/.../notes..txt', '/.../notes..txt']],
    },
    {
        id: 'meeting-rooms',
        title: 'Meeting rooms',
        level: 'Medium',
        topic: 'Sorting',
        text: `You have a list of meetings, each with a start and an end time in minutes after midnight. Find the smallest number of rooms that lets every meeting go ahead. A room is free again in the minute a meeting ends.

The first line of the input has the start times of 1 to 10,000 meetings. The second line has their end times, in the same order. Print the number of rooms.`,
        signature: {
            name: 'roomsNeeded',
            args: [{ name: 'starts', type: 'ints' }, { name: 'ends', type: 'ints' }],
            returns: 'int',
        },
        examples: [['540 570 660\n600 630 720', '2'], ['540 600\n600 660', '1']],
        hidden: [['0\n1', '1'], ['10 10 10\n20 20 20', '3'], ['1 2 3 4\n10 3 4 5', '2'], ['600 540 570 555\n630 560 580 610', '2']],
    },
    {
        id: 'rate-limiter',
        title: 'Rate limiter',
        level: 'Medium',
        topic: 'Queues',
        text: `A server lets each visitor make a limited number of requests in any window of time. When a request arrives, it's allowed if fewer than limit requests were allowed in the window milliseconds before it. A request exactly window milliseconds old no longer counts. Refused requests don't count at all.

The first line of the input has the arrival times of 1 to 10,000 requests in milliseconds, in order. The second line is limit and the third is window. Print how many requests are allowed.`,
        signature: {
            name: 'allowedRequests',
            args: [{ name: 'times', type: 'ints' }, { name: 'limit', type: 'int' }, { name: 'window', type: 'int' }],
            returns: 'int',
        },
        examples: [['0 100 200 1000 1050\n2\n1000', '3'], ['0 10 20\n5\n100', '3']],
        hidden: [['5\n1\n1', '1'], ['0 0 0 0\n3\n10', '3'], ['0 1 2 3 4 5 6 7 8 9\n1\n3', '4'], ['0 500 999 1000 1400 1500 1999 2000\n2\n1000', '5']],
    },
    {
        id: 'fewest-coins',
        title: 'Fewest coins',
        level: 'Medium',
        topic: 'Dynamic programming',
        text: `Pay an exact amount with as few coins as possible. You have as many of each coin as you like.

The first line of the input has the values of 1 to 20 kinds of coin. The second line is the amount, from 0 to 10,000. Print the number of coins, or -1 if the amount can't be paid exactly.`,
        signature: {
            name: 'fewestCoins',
            args: [{ name: 'coins', type: 'ints' }, { name: 'amount', type: 'int' }],
            returns: 'int',
        },
        examples: [['1 4 5\n8', '2'], ['5 10\n3', '-1']],
        hidden: [['2\n0', '0'], ['9 6 5 1\n11', '2'], ['3 8\n13', '-1'], ['7 13 29\n500', '18'], ['1\n10000', '10000']],
    },
    {
        id: 'count-islands',
        title: 'Islands on a map',
        level: 'Medium',
        topic: 'Graphs',
        text: `On this map, # is land and . is water. Squares of land that touch side by side, or one above the other, are part of the same island. Squares that only touch at a corner are not.

The input is a map of up to 200 rows, one per line, all the same length of up to 200. Print the number of islands.`,
        signature: { name: 'countIslands', args: [{ name: 'grid', type: 'lines' }], returns: 'int' },
        examples: [['##..\n#..#\n..##', '2'], ['#.#\n.#.\n#.#', '5']],
        hidden: [['...', '0'], ['#', '1'], ['#####\n#...#\n#.#.#\n#...#\n#####', '2'], ['#.###\n#.#.#\n###.#', '1'], ['.#.#.#\n#.#.#.', '6']],
    },
    {
        id: 'rising-numbers',
        title: 'Keep it rising',
        level: 'Medium',
        topic: 'Dynamic programming',
        text: `Cross out numbers in a list so that each number left is bigger than the one before it. You can't change the order. Find the most numbers you can keep.

The input is one line of 1 to 10,000 numbers. Print how many you can keep.`,
        signature: { name: 'longestRise', args: [{ name: 'numbers', type: 'ints' }], returns: 'int' },
        examples: [['3 1 4 1 5 9 2 6', '4'], ['5 4 3', '1']],
        hidden: [['7', '1'], ['2 2 2', '1'], ['1 2 3 4 5', '5'], ['10 1 11 2 12 3 4', '4'], ['-3 5 -2 0 8 -1 7', '4']],
    },
    {
        id: 'trapped-rain',
        title: 'Rain between the rooftops',
        level: 'Hard',
        topic: 'Two pointers',
        text: `Buildings stand in a row, wall to wall, each one block wide. When it rains, water stays on a roof if there's a taller building somewhere on its left and somewhere on its right, and it fills up to the lower of the two. Find how many blocks of water stay after a storm.

The input is one line with the heights of 1 to 10,000 buildings, in blocks. Print the number of blocks of water.`,
        signature: { name: 'trappedRain', args: [{ name: 'heights', type: 'ints' }], returns: 'int' },
        examples: [['3 0 2 0 4', '7'], ['1 2 3', '0']],
        hidden: [['5', '0'], ['4 4 4', '0'], ['5 1 3 1 4 1 2', '8'], ['2 0 2 0 2', '4'], ['6 0 0 0 0 0 1', '5']],
    },
    {
        id: 'fewest-edits',
        title: 'Fewest edits',
        level: 'Hard',
        topic: 'Dynamic programming',
        text: `Turn one word into another. In each step you may add a letter, remove a letter, or change a letter into a different one. Find the smallest number of steps.

The input is two lines with one word each, of 1 to 1,000 lowercase letters. Print the number of steps.`,
        signature: {
            name: 'fewestEdits',
            args: [{ name: 'first', type: 'text' }, { name: 'second', type: 'text' }],
            returns: 'int',
        },
        examples: [['editor\nauditor', '2'], ['code\ncode', '0']],
        hidden: [['a\nb', '1'], ['abc\nxyzw', '4'], ['saturday\nsunday', '3'], ['interview\ninternet', '3'], ['aaaaa\na', '4']],
    },
    {
        id: 'way-out',
        title: 'The way out',
        level: 'Hard',
        topic: 'Graphs',
        text: `Find the shortest way out of a maze. S is where you start, E is the exit, # is a wall and . is open floor. In one step you can move up, down, left or right, but not through walls or off the edge.

The input is a maze of up to 200 rows, one per line, all the same length of up to 200, with one S and one E. Print the number of steps, or -1 if there's no way out.`,
        signature: { name: 'stepsToExit', args: [{ name: 'maze', type: 'lines' }], returns: 'int' },
        examples: [['S.#\n..#\n#.E', '4'], ['S#E', '-1']],
        hidden: [['SE', '1'], ['S...\n###.\nE...', '8'], ['.....\n.###.\nS#E..\n.###.\n.....', '10'], ['S.\n##\n.E', '-1']],
    },
];
