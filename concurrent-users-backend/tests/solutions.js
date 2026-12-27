/** One working solution for each problem in the library, to check its tests with. */
module.exports = {
    isBalanced(text) {
        const open = [];
        const pairs = { ')': '(', ']': '[', '}': '{' };
        for (const char of text) {
            if ('([{'.includes(char)) open.push(char);
            else if (pairs[char] && open.pop() !== pairs[char]) return false;
        }
        return open.length === 0;
    },

    pairWithSum(numbers, target) {
        const seen = new Map();
        for (const [i, number] of numbers.entries()) {
            if (seen.has(target - number)) return [seen.get(target - number), i];
            seen.set(number, i);
        }
    },

    squeeze: (word) => word.replace(/(.)\1*/g, (run) => run[0] + run.length),

    mostCommonWord(words) {
        const counts = new Map();
        for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
        const most = Math.max(...counts.values());
        return [...counts.keys()].find((word) => counts.get(word) === most);
    },

    bestProfit(prices) {
        let lowest = Infinity;
        let best = 0;
        for (const price of prices) {
            lowest = Math.min(lowest, price);
            best = Math.max(best, price - lowest);
        }
        return best;
    },

    longestStretch(text) {
        const lastSeen = new Map();
        let start = 0;
        let best = 0;
        for (let i = 0; i < text.length; i++) {
            start = Math.max(start, (lastSeen.get(text[i]) ?? -1) + 1);
            lastSeen.set(text[i], i);
            best = Math.max(best, i - start + 1);
        }
        return best;
    },

    tidyPath(path) {
        const folders = [];
        for (const part of path.split('/')) {
            if (part === '..') folders.pop();
            else if (part && part !== '.') folders.push(part);
        }
        return `/${folders.join('/')}`;
    },

    roomsNeeded(starts, ends) {
        const changes = [...starts.map((time) => [time, 1]), ...ends.map((time) => [time, -1])];
        changes.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        let rooms = 0;
        let most = 0;
        for (const [, change] of changes) most = Math.max(most, (rooms += change));
        return most;
    },

    allowedRequests(times, limit, window) {
        const allowed = [];
        for (const time of times) {
            const oldest = allowed[allowed.length - limit];
            if (oldest === undefined || oldest <= time - window) allowed.push(time);
        }
        return allowed.length;
    },

    fewestCoins(coins, amount) {
        const fewest = [0];
        for (let value = 1; value <= amount; value++) {
            fewest[value] = 1 + Math.min(...coins.map((coin) => fewest[value - coin] ?? Infinity));
        }
        return Number.isFinite(fewest[amount]) ? fewest[amount] : -1;
    },

    countIslands(grid) {
        const seen = new Set();
        function visit(row, column) {
            const key = `${row},${column}`;
            if (grid[row]?.[column] !== '#' || seen.has(key)) return false;
            seen.add(key);
            for (const [down, right] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) visit(row + down, column + right);
            return true;
        }
        return grid.flatMap((line, row) => [...line].filter((_, column) => visit(row, column))).length;
    },

    longestRise(numbers) {
        // The smallest number that a rise of each length can end with.
        const ends = [];
        for (const number of numbers) {
            const i = ends.findIndex((end) => end >= number);
            ends[i === -1 ? ends.length : i] = number;
        }
        return ends.length;
    },

    trappedRain: (heights) =>
        heights
            .map((height, i) => Math.min(Math.max(...heights.slice(0, i + 1)), Math.max(...heights.slice(i))) - height)
            .reduce((total, water) => total + water, 0),

    fewestEdits(from, to) {
        let previous = Array.from({ length: to.length + 1 }, (_, i) => i);
        for (let i = 1; i <= from.length; i++) {
            const current = [i];
            for (let j = 1; j <= to.length; j++) {
                const change = previous[j - 1] + (from[i - 1] === to[j - 1] ? 0 : 1);
                current[j] = Math.min(change, previous[j] + 1, current[j - 1] + 1);
            }
            previous = current;
        }
        return previous[to.length];
    },

    stepsToExit(maze) {
        const row = maze.findIndex((line) => line.includes('S'));
        let squares = [[row, maze[row].indexOf('S')]];
        const seen = new Set([String(squares[0])]);
        for (let steps = 0; squares.length; steps++) {
            if (squares.some(([r, c]) => maze[r][c] === 'E')) return steps;
            squares = squares
                .flatMap(([r, c]) => [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]])
                .filter(([r, c]) => {
                    if ((maze[r]?.[c] ?? '#') === '#' || seen.has(`${r},${c}`)) return false;
                    return seen.add(`${r},${c}`);
                });
        }
        return -1;
    },
};
