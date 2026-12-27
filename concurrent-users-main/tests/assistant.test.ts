import { describe, expect, it } from "vitest";
import { describeAssistantError, toScore } from "@/lib/assistant";
import { AREAS } from "@/lib/scorecard";

describe("toScore", () => {
	it("turns the model's words into the scorecard's numbers", () => {
		expect((["weak", "mixed", "good", "strong"] as const).map(toScore)).toEqual([1, 2, 3, 4]);
		expect(toScore("unknown")).toBeNull();
	});
	it("drafts areas that the scorecard has", () => {
		const ids = AREAS.map(({ id }) => id);
		expect(ids).toEqual(expect.arrayContaining(["problem-solving", "code-quality", "testing"]));
	});
});

it("explains errors it doesn't know too", () => {
	expect(describeAssistantError("no-code")).toMatch(/no code/);
	expect(describeAssistantError("something-new")).toMatch(/try again/);
});
