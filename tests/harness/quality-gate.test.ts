import { describe, expect, it } from "vitest";
import { main, parseArgs } from "../../src/harness/run.js";

describe("field accuracy gate", () => {
	it.each(["-0.1", "1.1", "NaN", "", "abc", "Infinity"])(
		"rejects invalid threshold %s",
		(value) => {
			expect(() => parseArgs(["--min-field-accuracy", value])).toThrow(
				/between 0 and 1/,
			);
		},
	);
	it("rejects a missing threshold", () => {
		expect(() => parseArgs(["--min-field-accuracy"])).toThrow(
			/between 0 and 1/,
		);
	});
	it("accepts the boundary values", () => {
		expect(parseArgs(["--min-field-accuracy", "0"]).minFieldAccuracy).toBe(0);
		expect(parseArgs(["--min-field-accuracy", "1"]).minFieldAccuracy).toBe(1);
	});
	it("fails a perfect-score gate on the deliberate replay errors, but passes a lower threshold", async () => {
		expect(await main(["--replay", "--min-field-accuracy", "1"])).toBe(1);
		expect(await main(["--replay", "--min-field-accuracy", "0.98"])).toBe(0);
	});
});
