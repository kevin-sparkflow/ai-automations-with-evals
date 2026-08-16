import { describe, expect, it } from "vitest";
import {
	generalizePath,
	normalizeCurrency,
	normalizeDate,
	normalizeNumber,
	normalizeString,
	scoreCase,
} from "../../src/harness/score.js";

describe("normalizeDate", () => {
	it("leaves an already-ISO date unchanged", () => {
		expect(normalizeDate("2026-03-14")).toBe("2026-03-14");
	});

	it("parses a non-ISO date string into ISO form", () => {
		expect(normalizeDate("March 14, 2026")).toBe("2026-03-14");
	});

	it("trims surrounding whitespace before parsing", () => {
		expect(normalizeDate("  2026-03-14  ")).toBe("2026-03-14");
	});

	it("returns the trimmed original when the value can't be parsed as a date", () => {
		expect(normalizeDate("not a date")).toBe("not a date");
	});

	it("parses a non-ISO date the same way regardless of the host time zone", () => {
		// Regression test: non-ISO formats like "March 14, 2026" are parsed by
		// `Date` in the *local* time zone. Reading the result back out via
		// `toISOString()` (UTC) used to shift the date back a day for any
		// positive UTC offset — e.g. Asia/Tokyo (UTC+9) turned "March 14"
		// into "2026-03-13". Exercise a positive-offset zone directly so this
		// can't silently regress on a UTC-based CI runner.
		const originalTz = process.env.TZ;
		try {
			process.env.TZ = "Asia/Tokyo";
			expect(normalizeDate("March 14, 2026")).toBe("2026-03-14");

			process.env.TZ = "Pacific/Kiritimati"; // UTC+14, the most extreme positive offset
			expect(normalizeDate("March 14, 2026")).toBe("2026-03-14");

			process.env.TZ = "Etc/GMT+12"; // UTC-12, a negative offset, for symmetry
			expect(normalizeDate("March 14, 2026")).toBe("2026-03-14");
		} finally {
			if (originalTz === undefined) {
				delete process.env.TZ;
			} else {
				process.env.TZ = originalTz;
			}
		}
	});
});

describe("normalizeNumber", () => {
	it("rounds to 2 decimal places", () => {
		expect(normalizeNumber(100.004)).toBe(100);
		expect(normalizeNumber(1642.505)).toBe(1642.51);
	});

	it("treats a near-miss beyond 2dp as equal after rounding", () => {
		expect(normalizeNumber(100.004)).toBe(normalizeNumber(100.0));
	});

	it("coerces numeric strings", () => {
		expect(normalizeNumber("42.1")).toBe(42.1);
	});

	it("returns NaN for values that aren't numeric", () => {
		expect(Number.isNaN(normalizeNumber("not a number"))).toBe(true);
	});
});

describe("normalizeString", () => {
	it("casefolds, trims, and collapses internal whitespace", () => {
		expect(normalizeString("  Nimbus   Cloud  Services  ")).toBe(
			"nimbus cloud services",
		);
	});

	it("is idempotent on already-normalized strings", () => {
		expect(normalizeString("acme corp")).toBe("acme corp");
	});
});

describe("normalizeCurrency", () => {
	it("uppercases and trims a currency code", () => {
		expect(normalizeCurrency("  usd ")).toBe("USD");
	});
});

describe("generalizePath", () => {
	it("collapses array indices so all elements of a field group together", () => {
		expect(generalizePath("line_items[0].amount")).toBe("line_items[].amount");
		expect(generalizePath("line_items[12].amount")).toBe("line_items[].amount");
	});

	it("leaves non-array paths unchanged", () => {
		expect(generalizePath("vendor")).toBe("vendor");
	});
});

describe("scoreCase", () => {
	it("scores a fully-matching flat object as all-correct", () => {
		const expected = { vendor: "Acme Corp", currency: "USD", total: 100 };
		const actual = { vendor: "Acme Corp", currency: "USD", total: 100 };

		const score = scoreCase(expected, actual);

		expect(score.allCorrect).toBe(true);
		expect(score.fields).toEqual([
			{ path: "vendor", correct: true },
			{ path: "currency", correct: true },
			{ path: "total", correct: true },
		]);
	});

	it("normalizes dates, currency casing, and string whitespace before comparing", () => {
		const expected = {
			vendor: "Acme Corp",
			date: "2026-03-14",
			currency: "USD",
		};
		const actual = {
			vendor: "  ACME   Corp ",
			date: "March 14, 2026",
			currency: "usd",
		};

		const score = scoreCase(expected, actual);

		expect(score.allCorrect).toBe(true);
	});

	it("treats a near-miss number (100.004 vs 100.00) as correct after rounding", () => {
		const expected = { total: 100.0 };
		const actual = { total: 100.004 };

		const score = scoreCase(expected, actual);

		expect(score.fields).toEqual([{ path: "total", correct: true }]);
	});

	it("scores a genuinely different number as incorrect", () => {
		const expected = { total: 100.0 };
		const actual = { total: 101.0 };

		const score = scoreCase(expected, actual);

		expect(score.fields).toEqual([{ path: "total", correct: false }]);
	});

	it("scores a field missing from actual as incorrect", () => {
		const expected = { vendor: "Acme Corp", total: 100 };
		const actual = { vendor: "Acme Corp" };

		const score = scoreCase(expected, actual);

		expect(score.allCorrect).toBe(false);
		expect(score.fields).toContainEqual({ path: "total", correct: false });
	});

	it("scores a null-expected field correct only when actual is also null", () => {
		const expected = { company: null };

		expect(scoreCase(expected, { company: null }).fields).toEqual([
			{ path: "company", correct: true },
		]);
		expect(scoreCase(expected, { company: "Acme" }).fields).toEqual([
			{ path: "company", correct: false },
		]);
		expect(scoreCase(expected, {}).fields).toEqual([
			{ path: "company", correct: false },
		]);
	});

	it("compares enums exactly after casefolding", () => {
		const expected = { urgency: "high" };

		expect(scoreCase(expected, { urgency: "HIGH" }).allCorrect).toBe(true);
		expect(scoreCase(expected, { urgency: "medium" }).allCorrect).toBe(false);
	});

	it("flattens nested arrays of objects into per-index leaf paths", () => {
		const expected = {
			line_items: [
				{ description: "Widget", amount: 20 },
				{ description: "Gadget", amount: 30 },
			],
		};
		const actual = {
			line_items: [
				{ description: "Widget", amount: 20 },
				{ description: "Gadget", amount: 30 },
			],
		};

		const score = scoreCase(expected, actual);

		expect(score.fields.map((f) => f.path).sort()).toEqual([
			"line_items[0].amount",
			"line_items[0].description",
			"line_items[1].amount",
			"line_items[1].description",
		]);
		expect(score.allCorrect).toBe(true);
	});

	it("fails every element field in an array when actual is shorter than expected (missing element)", () => {
		const expected = {
			line_items: [
				{ description: "Widget", amount: 20 },
				{ description: "Gadget", amount: 30 },
			],
		};
		const actual = {
			line_items: [{ description: "Widget", amount: 20 }],
		};

		const score = scoreCase(expected, actual);

		expect(score.allCorrect).toBe(false);
		// Even the first element, which matches value-for-value, is marked
		// incorrect because the array's length doesn't match expected's.
		expect(score.fields).toEqual([
			{ path: "line_items[0].description", correct: false },
			{ path: "line_items[0].amount", correct: false },
			{ path: "line_items[1].description", correct: false },
			{ path: "line_items[1].amount", correct: false },
		]);
	});

	it("fails every element field in an array when actual has extra elements beyond expected", () => {
		const expected = {
			line_items: [{ description: "Widget", amount: 20 }],
		};
		const actual = {
			line_items: [
				{ description: "Widget", amount: 20 },
				{ description: "Hallucinated extra item", amount: 999 },
			],
		};

		const score = scoreCase(expected, actual);

		expect(score.allCorrect).toBe(false);
		expect(score.fields).toEqual([
			{ path: "line_items[0].description", correct: false },
			{ path: "line_items[0].amount", correct: false },
		]);
	});

	it("does not score fields absent from expected (e.g. lead-intake's unscored summary)", () => {
		const expected = { name: "Jordan Ellery" };
		const actual = { name: "Jordan Ellery", summary: "Some generated text." };

		const score = scoreCase(expected, actual);

		expect(score.fields).toEqual([{ path: "name", correct: true }]);
	});
});
