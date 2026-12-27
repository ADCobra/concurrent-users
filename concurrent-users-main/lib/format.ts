type Format = (code: string) => string | Promise<string>;

async function loadClangFormat(file: string, style: Record<string, unknown>): Promise<Format> {
	const clangFormat = await import("@wasm-fmt/clang-format/web");
	await clangFormat.default();
	// The other formatters end files with a new line without being asked.
	const options = JSON.stringify({ ...style, InsertNewlineAtEOF: true });
	return (code) => clangFormat.format(code, file, options);
}

/** The usual formatter for each language. They're large, so each is loaded when it's needed. */
const LOADERS: Record<string, () => Promise<Format>> = {
	async javascript() {
		const [prettier, babel, estree] = await Promise.all([
			import("prettier/standalone"),
			import("prettier/plugins/babel"),
			import("prettier/plugins/estree"),
		]);
		return (code) =>
			prettier.format(code, {
				parser: "babel",
				plugins: [babel, estree],
				tabWidth: 4,
			});
	},
	async python() {
		const ruff = await import("@wasm-fmt/ruff_fmt/web");
		await ruff.default();
		return (code) => ruff.format(code, "main.py");
	},
	c: () =>
		loadClangFormat("main.c", {
			BasedOnStyle: "LLVM",
			IndentWidth: 4,
			ColumnLimit: 100,
			AllowShortIfStatementsOnASingleLine: "WithoutElse",
			AllowShortLoopsOnASingleLine: true,
		}),
	async rust() {
		const url = new URL("@dprint/rustfmt/plugin.wasm", import.meta.url);
		const [{ createFromWasmModule }, rustfmt] = await Promise.all([
			import("@dprint/formatter"),
			fetch(url)
				.then((resp) => resp.arrayBuffer())
				.then((bytes) => WebAssembly.compile(bytes)),
		]);
		return (code) => {
			// A new one each time, because rustfmt can't go on after a mistake in the code.
			const formatter = createFromWasmModule(rustfmt);
			formatter.setConfig({}, { edition: "2021" });
			return formatter.formatText({ filePath: "main.rs", fileText: code });
		};
	},
	java: () =>
		loadClangFormat("Main.java", {
			BasedOnStyle: "Google",
			IndentWidth: 4,
			ContinuationIndentWidth: 8,
			ColumnLimit: 120,
		}),
};

const loading = new Map<string, Promise<Format>>();

function load(language: string) {
	const format = loading.get(language) ?? LOADERS[language]();
	loading.set(language, format);
	return format.catch(() => {
		loading.delete(language);
		throw new Error("Couldn't load the formatter. Check your connection, then try again.");
	});
}

/** Finds the line that stopped a formatter. Each of them says it in its own way. */
export function findMistake(error: unknown, code: string): number | null {
	const { loc, message = "" } = error as { loc?: { start: { line: number } }; message?: string };
	if (loc) return loc.start.line;
	const line = /main\.rs:(\d+)/.exec(message);
	if (line) return Number(line[1]);
	const offset = /byte range (\d+)/.exec(message);
	if (!offset) return null;
	const before = new TextEncoder().encode(code).slice(0, Number(offset[1]));
	return new TextDecoder().decode(before).split("\n").length;
}

/** Lays code out neatly. Rejects with an Error whose message is for the person. */
export async function formatCode(language: string, code: string) {
	const format = await load(language);
	try {
		return await format(code);
	} catch (e) {
		const line = findMistake(e, code);
		if (!line) console.error("The formatter stopped:", e);
		throw new Error(
			`Can't format this yet. ${line ? `There's a mistake around line ${line}.` : "Check the code for mistakes."}`,
		);
	}
}
