import { describe, expect, it } from "vitest";
import { cssString } from "@/lib/member-style";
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
