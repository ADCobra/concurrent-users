import { afterEach, describe, expect, it, vi } from "vitest";
import { findLanguage } from "@/lib/languages";
import { describeRunResult, runCode } from "@/lib/run-code";

afterEach(() => vi.unstubAllGlobals());

describe("describeRunResult", () => {
	it("keeps line breaks in successful output", () => {
		expect(describeRunResult({ run: { code: 0, stdout: "a\nb\n" } })).toBe("a\nb\n");
	});

	it("says so when a program prints nothing", () => {
		expect(describeRunResult({ run: { code: 0, stdout: "" } })).toMatch(/no output/);
	});

	it("reports a time limit even though the exit code isn't 0", () => {
		for (const code of [null, 1]) {
			const text = describeRunResult({
				run: { code, signal: "SIGKILL", stdout: "partial", stderr: "" },
			});
			expect(text).toMatch(/limit exceeded/);
			expect(text).toContain("partial");
		}
	});

	it("shows compiler errors", () => {
		const text = describeRunResult({
			compile: { code: 1, stderr: "missing ;" },
			run: { code: 1, stdout: "", stderr: "" },
		});
		expect(text).toContain("missing ;");
	});

	it("shows the error output, or the exit code when there is none", () => {
		expect(describeRunResult({ run: { code: 1, stderr: "boom" } })).toBe("boom");
		expect(describeRunResult({ run: { code: 2 } })).toMatch(/exit code 2/);
	});

	it("handles a response with no run result", () => {
		expect(describeRunResult({ message: "runtime unknown" })).toBe("runtime unknown");
		expect(describeRunResult(null)).toMatch(/unexpected/);
	});
});

describe("runCode", () => {
	const js = findLanguage("javascript");

	it("explains a network failure", async () => {
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
		expect(await runCode(js, "1")).toMatch(/Couldn't reach/);
	});

	it("explains a server error that isn't JSON", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(new Response("<html>", { status: 502 })),
		);
		expect(await runCode(js, "1")).toMatch(/HTTP 502/);
	});
});
