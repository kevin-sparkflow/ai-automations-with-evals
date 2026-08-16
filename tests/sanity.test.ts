import { describe, expect, it } from "vitest";
import { add } from "../src/lib/sanity.js";

describe("sanity", () => {
	it("adds two numbers using a strictly typed function", () => {
		expect(add(2, 3)).toBe(5);
	});
});
