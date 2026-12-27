// How each language's name starts in Judge0's own list, which also has versions.
const NAME_PREFIXES = {
    javascript: 'JavaScript (Node.js',
    python: 'Python (3',
    c: 'C (GCC',
    rust: 'Rust (',
    java: 'Java (',
};
const REQUEST_TIMEOUT_MS = 40_000;

const encode = (text) => Buffer.from(text).toString('base64');
const decode = (text) => (text ? Buffer.from(text, 'base64').toString() : '');

function compareVersions(a, b) {
    const [x, y] = [a, b].map((name) => (name.match(/\d+/g) ?? []).map(Number));
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
    }
    return 0;
}

/** Runs programs on a Judge0 service: https://github.com/judge0/judge0 */
function createJudge0Runner({ url, key }) {
    const base = url.replace(/\/+$/, '');
    const { hostname } = new URL(base);
    const headers = { 'Content-Type': 'application/json' };
    if (key && hostname.endsWith('.rapidapi.com')) {
        headers['X-RapidAPI-Key'] = key;
        headers['X-RapidAPI-Host'] = hostname;
    } else if (key) {
        headers['X-Auth-Token'] = key;
    }

    async function request(path, options) {
        const resp = await fetch(`${base}${path}`, {
            ...options,
            headers,
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!resp.ok) throw new Error(`Judge0 answered with HTTP ${resp.status}`);
        return resp.json();
    }

    let languageIds = null;
    async function findLanguageId(language) {
        if (!languageIds) {
            const available = await request('/languages');
            languageIds = Object.fromEntries(
                Object.entries(NAME_PREFIXES).map(([name, prefix]) => {
                    const newest = available
                        .filter((entry) => entry.name.startsWith(prefix))
                        .sort((a, b) => compareVersions(b.name, a.name))[0];
                    return [name, newest?.id];
                })
            );
        }
        const id = languageIds[language];
        if (!id) throw new Error(`Judge0 has no ${language}`);
        return id;
    }

    return async function runOnJudge0({ language, code, stdin, measure = false }) {
        const result = await request('/submissions?base64_encoded=true&wait=true', {
            method: 'POST',
            body: JSON.stringify({
                language_id: await findLanguageId(language),
                source_code: encode(code),
                stdin: encode(stdin),
            }),
        });
        // Status ids: 3 accepted, 5 time limit, 6 compile error, 13 Judge0's own failure.
        const id = result.status?.id;
        if (!id || id < 3 || id === 13) {
            throw new Error(`Judge0 could not run this: ${result.status?.description ?? 'no status'}`);
        }
        const status = { 3: 'ok', 5: 'limit', 6: 'compile-error' }[id] ?? 'error';
        return {
            status,
            stdout: decode(result.stdout),
            stderr: decode(id === 6 ? result.compile_output : result.stderr) || (status === 'error' ? decode(result.message) : ''),
            exitCode: result.exit_code ?? null,
            ...(measure && { seconds: Number(result.time) || 0, memoryKb: result.memory ?? null }),
        };
    };
}

module.exports = { createJudge0Runner, compareVersions };
