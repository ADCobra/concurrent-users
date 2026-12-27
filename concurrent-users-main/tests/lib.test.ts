import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import type { SpaceEvent } from "@/lib/api";
import { accessKey, nextAccessKey, readStored, writeStored } from "@/lib/browser-storage";
import { findMistake } from "@/lib/format";
import { replaceAccess, switchAccess } from "@/lib/host-access";
import { fileName, findLanguage } from "@/lib/languages";
import { cssString, memberColors } from "@/lib/member-style";
import { buildTimeline, createReplay, stepsDone } from "@/lib/playback";
import { splitProblem } from "@/lib/problem";
import { findChange } from "@/lib/shared-text";
import { getCode, getSettings, switchLanguage } from "@/lib/space-doc";
import { formatDuration, timeLeft } from "@/lib/timer";
import { cleanUserName } from "@/lib/user-name";

describe("cleanUserName", () => {
	it("trims, and rejects blank or short names", () => {
		expect(cleanUserName("  Dana ")).toBe("Dana");
		expect(cleanUserName("      ")).toBeNull();
		expect(cleanUserName("Al")).toBeNull();
	});
});

describe("cssString", () => {
	it("escapes characters that could end the string", () => {
		expect(cssString('a"; }')).toBe('"a\\22 \\3b \\20 \\7d "');
	});
});

describe("findChange", () => {
	it.each([
		["", "abc"],
		["abc", ""],
		["abc", "abXc"],
		["aaa", "aa"],
		["hello world", "hello there world"],
		["same", "same"],
	])("turns %j into %j", (before, after) => {
		const { index, remove, insert } = findChange(before, after);
		expect(before.slice(0, index) + insert + before.slice(index + remove)).toBe(after);
	});

	it("changes no more than it has to", () => {
		expect(findChange("one two", "one 2 two")).toEqual({ index: 4, remove: 0, insert: "2 " });
	});
});

describe("timer", () => {
	it("formats durations", () => {
		expect(formatDuration(65_000)).toBe("1:05");
		expect(formatDuration(3_665_000)).toBe("1:01:05");
		expect(formatDuration(1)).toBe("0:01");
	});

	it("counts down while running and holds while paused", () => {
		expect(timeLeft({ endsAt: 5_000, remainingMs: null }, 2_000)).toBe(3_000);
		expect(timeLeft({ endsAt: 5_000, remainingMs: null }, 9_000)).toBe(0);
		expect(timeLeft({ endsAt: null, remainingMs: 4_000 }, 9_000)).toBe(4_000);
	});
});

describe("playback", () => {
	const doc = new Y.Doc();
	const events: SpaceEvent[] = [];
	doc.on("update", (update: Uint8Array) => {
		events.push({
			at: events.length * 1_000,
			kind: "edit",
			update: btoa(String.fromCharCode(...update)),
			data: null,
		});
	});
	doc.getText("code").insert(0, "one");
	doc.getText("code").insert(3, " two");
	doc.getText("code").delete(0, 4);
	events.push({ at: 1_000_000, kind: "chat", update: null, data: { text: "hi" } });
	const steps = buildTimeline(events);

	it("shortens long pauses", () => {
		expect(steps.map((step) => step.offset)).toEqual([0, 1_000, 2_000, 5_000]);
	});

	it("finds what has happened by a position", () => {
		expect(stepsDone(steps, 0)).toBe(1);
		expect(stepsDone(steps, 1_999)).toBe(2);
		expect(stepsDone(steps, 5_000)).toBe(4);
	});

	it("rebuilds the code forwards and backwards", () => {
		const codeAfter = createReplay(steps);
		expect(codeAfter(2).code).toBe("one two");
		expect(codeAfter(4).code).toBe("two");
		expect(codeAfter(1).code).toBe("one");
		expect(codeAfter(0).code).toBe("");
	});
});

describe("splitProblem", () => {
	it("takes a short first line as the title", () => {
		expect(splitProblem("Two sum\n\nFind them.\n\nPrint both.")).toEqual({
			title: "Two sum",
			text: "Find them.\n\nPrint both.",
		});
		expect(splitProblem(" Reverse a string\n")).toEqual({ title: "Reverse a string", text: "" });
	});

	it("leaves other text as it is", () => {
		const list = "Write a function that:\n- sorts\n- prints";
		expect(splitProblem(list)).toEqual({ title: "", text: list });
		const long = `${"long ".repeat(30)}line\n\nMore.`;
		expect(splitProblem(long)).toEqual({ title: "", text: long });
	});
});

describe("fileName", () => {
	it("names Java files after their public class", () => {
		const java = findLanguage("java");
		expect(fileName(java, "import java.util.*;\n\npublic class Solver {\n}")).toBe("Solver.java");
		expect(fileName(java, "class Helper {}\npublic final class Main {}")).toBe("Main.java");
		expect(fileName(java, "record Point(int x, int y) {}")).toBe("Main.java");
		expect(fileName(findLanguage("python"), "")).toBe("main.py");
	});
});

describe("switchLanguage", () => {
	const starters = { javascript: "// js", python: "# py" };
	const open = (text: string) => {
		const doc = new Y.Doc();
		getCode(doc).insert(0, text);
		return doc;
	};

	it.each(["", " \n", "// js"])("swaps the starter code when the code is %j", (text) => {
		const doc = open(text);
		switchLanguage(doc, "python", starters);
		expect(getSettings(doc).get("language")).toBe("python");
		expect(getCode(doc).toString()).toBe("# py");
	});

	it("keeps code that someone has worked on", () => {
		const doc = open("// js\nlet a;");
		switchLanguage(doc, "python", starters);
		expect(getSettings(doc).get("language")).toBe("python");
		expect(getCode(doc).toString()).toBe("// js\nlet a;");
	});

	it("works without starter code", () => {
		const doc = open("");
		switchLanguage(doc, "rust", null);
		expect(getCode(doc).toString()).toBe("");
	});
});

describe("findMistake", () => {
	it("reads the line from each formatter's own kind of error", () => {
		const code = "é = 1\nx = (1,\nreturn 3\n";
		expect(findMistake(Object.assign(new Error("Unexpected token (3:5)"), { loc: { start: { line: 3 } } }), code)).toBe(3);
		expect(findMistake(new Error("error: unexpected closing delimiter\n --> main.rs:12:1"), code)).toBe(12);
		expect(findMistake(new Error("Expected `)`, found newline at byte range 14..15"), code)).toBe(2);
		expect(findMistake(new Error("unreachable"), code)).toBeNull();
	});
});

describe("replacing a host link", () => {
	const id = "space";
	const stored = () => [readStored(accessKey(id)), readStored(nextAccessKey(id))];
	const start = () => {
		writeStored(accessKey(id), "old");
		writeStored(nextAccessKey(id), null);
	};

	it("keeps the new access once the backend has it", async () => {
		start();
		let sent = "";
		const error = await replaceAccess(id, async (_event, payload) => {
			sent = (payload as { token: string }).token;
			return null;
		});
		expect(error).toBeNull();
		expect(sent).toMatch(/^[\w-]{32}$/);
		expect(stored()).toEqual([sent, null]);
	});

	it("keeps both when the answer gets lost, and can switch later", async () => {
		start();
		await replaceAccess(id, async () => "offline");
		const [now, next] = stored();
		expect(now).toBe("old");
		expect(next).toMatch(/^[\w-]{32}$/);
		expect(switchAccess(id, "old")).toBe(true);
		expect(stored()).toEqual([next, null]);
		expect(switchAccess(id, next)).toBe(false);
	});

	it("forgets the new access when the backend refuses it", async () => {
		start();
		expect(await replaceAccess(id, async () => "too-fast")).toBe("too-fast");
		expect(stored()).toEqual(["old", null]);
	});
});

describe("memberColors", () => {
	const people = Array.from({ length: 12 }, (_, i) => ({ id: `person-${i}` }));

	it("gives everyone their own colour, as long as there are enough", () => {
		expect(new Set(memberColors(people.slice(0, 8)).values()).size).toBe(8);
		expect(memberColors(people).size).toBe(12);
	});

	it("doesn't change anyone's colour when someone joins", () => {
		const before = memberColors(people.slice(0, 5));
		const after = memberColors(people.slice(0, 6));
		before.forEach((color, id) => expect(after.get(id)).toBe(color));
	});
});
