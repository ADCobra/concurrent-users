import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import type { SpaceEvent } from "@/lib/api";
import { cssString } from "@/lib/member-style";
import { buildTimeline, createReplay, stepsDone } from "@/lib/playback";
import { findChange } from "@/lib/shared-text";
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
