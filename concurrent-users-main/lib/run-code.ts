import type { Language } from "./languages";

const MAX_OUTPUT_LENGTH = 10_000;

type Stage = {
	code?: number | null;
	signal?: string | null;
	stdout?: string;
	stderr?: string;
};

function limit(text: string) {
	return text.length > MAX_OUTPUT_LENGTH
		? `${text.slice(0, MAX_OUTPUT_LENGTH)}\n... output truncated`
		: text;
}

function joinLines(...parts: (string | undefined)[]) {
	return parts.filter((part) => part?.trim()).join("\n");
}

/** Turns a Piston-style response from /execute into the text for the output panel. */
export function describeRunResult(response: unknown): string {
	const { run, compile, message } = (response ?? {}) as {
		run?: Stage;
		compile?: Stage;
		message?: string;
	};

	if (compile && compile.code !== undefined && compile.code !== 0) {
		return limit(joinLines("Compilation failed", compile.stderr || compile.stdout));
	}
	if (!run) {
		return message || "The code runner sent back an unexpected response.";
	}
	// A killed process has no exit code of its own, so check the signal first.
	if (run.signal === "SIGKILL") {
		return limit(
			joinLines("Stopped: time or memory limit exceeded", run.stdout, run.stderr),
		);
	}
	const text = joinLines(run.stdout, run.stderr);
	if (run.code === 0) {
		return text ? limit(text) : "Finished with no output.";
	}
	return text
		? limit(text)
		: `Failed with ${run.signal ? `signal ${run.signal}` : `exit code ${run.code}`}.`;
}

/** Runs the code on the backend. Always resolves to text to show, including for failures. */
export async function runCode(lang: Language, code: string): Promise<string> {
	let resp: Response;
	try {
		resp = await fetch(`${process.env.NEXT_PUBLIC_API_URI}/execute`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				language: lang.val,
				version: lang.version,
				files: [{ name: `sample_code.${lang.val}`, content: code }],
				stdin: "",
				args: ["1", "2", "3"],
				compile_timeout: 10000,
				run_timeout: 3000,
				compile_memory_limit: -1,
				run_memory_limit: -1,
			}),
		});
	} catch {
		return "Couldn't reach the code runner. Check your connection and try again.";
	}

	const body: unknown = await resp.json().catch(() => null);
	const message = (body as { message?: string } | null)?.message;
	if (!resp.ok) {
		return `The code runner failed (HTTP ${resp.status}).${message ? ` ${message}` : ""}`;
	}
	return describeRunResult(body);
}
