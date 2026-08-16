import { describe, expect, it } from "vitest";
import type { AggregateResult } from "../../src/harness/aggregate.js";
import { renderReport } from "../../src/harness/report.js";

const SAMPLE: AggregateResult = {
	fieldStats: [
		{ path: "currency", correct: 2, total: 2 },
		{ path: "vendor", correct: 1, total: 2 },
	],
	caseStats: [
		{ id: "inv-001", passed: true, failedFields: [] },
		{ id: "inv-002", passed: false, failedFields: ["vendor"] },
	],
	casesTotal: 2,
	casesErrored: 0,
	casesPassed: 1,
	fieldsCorrect: 3,
	fieldsTotal: 4,
};

describe("renderReport", () => {
	it("includes a title identifying the automation and mode", () => {
		const md = renderReport("invoice-extraction", "replay", SAMPLE);

		expect(md).toContain("invoice-extraction");
		expect(md).toContain("replay");
	});

	it("includes a per-field accuracy table with every field", () => {
		const md = renderReport("invoice-extraction", "replay", SAMPLE);

		expect(md).toContain("| currency | 2 | 2 | 100.0% |");
		expect(md).toContain("| vendor | 1 | 2 | 50.0% |");
	});

	it("includes a per-case table with pass/fail and failed fields", () => {
		const md = renderReport("invoice-extraction", "replay", SAMPLE);

		expect(md).toContain("inv-001");
		expect(md).toContain("PASS");
		expect(md).toContain("inv-002");
		expect(md).toContain("FAIL");
		expect(md).toContain("vendor");
	});

	it("includes an aggregate accuracy line", () => {
		const md = renderReport("invoice-extraction", "replay", SAMPLE);

		expect(md).toMatch(/75\.0%/); // 3/4 fields correct
		expect(md).toMatch(/50\.0%/); // 1/2 cases passed
	});

	it("marks errored cases distinctly from failed cases", () => {
		const withError: AggregateResult = {
			...SAMPLE,
			casesErrored: 1,
			caseStats: [
				...SAMPLE.caseStats,
				{
					id: "inv-003",
					passed: false,
					failedFields: [],
					errorMessage: "No fixture for inv-003",
				},
			],
		};

		const md = renderReport("invoice-extraction", "replay", withError);

		expect(md).toContain("ERROR");
		expect(md).toContain("No fixture for inv-003");
	});

	it("collapses a multi-line error message so it can't break the markdown table", () => {
		// AutomationOutputError.message embeds zod's multi-line pretty-printed
		// issue list — dropped verbatim into a `| ... |` cell it would break
		// the table across rows.
		const multiLine =
			'invoice-extraction: model output failed schema validation (cacheKey "invoice-extraction/inv-999"): [\n' +
			"  {\n" +
			'    "code": "invalid_type",\n' +
			'    "expected": "string",\n' +
			'    "path": [\n' +
			'      "vendor"\n' +
			"    ]\n" +
			"  }\n" +
			"]";
		const withMultiLineError: AggregateResult = {
			...SAMPLE,
			casesErrored: 1,
			caseStats: [
				{
					id: "inv-999",
					passed: false,
					failedFields: [],
					errorMessage: multiLine,
				},
			],
		};

		const md = renderReport("invoice-extraction", "replay", withMultiLineError);
		const rows = md.split("\n");
		const errorRow = rows.find((row) => row.startsWith("| inv-999"));

		expect(errorRow).toBeDefined();
		expect(errorRow).not.toMatch(/\n/);
		// The row itself has exactly 3 `|`-delimited data cells (4 pipes:
		// leading, between id/result, between result/detail, trailing) — no
		// stray pipes from the original message split it into extra columns.
		expect(errorRow?.split("|").length).toBe(5);
	});

	it("escapes pipe characters and truncates an overlong detail cell", () => {
		const longMessage = `oops | this looks like a column separator ${"x".repeat(300)}`;
		const withLongError: AggregateResult = {
			...SAMPLE,
			casesErrored: 1,
			caseStats: [
				{
					id: "inv-998",
					passed: false,
					failedFields: [],
					errorMessage: longMessage,
				},
			],
		};

		const md = renderReport("invoice-extraction", "replay", withLongError);

		expect(md).toContain("oops \\| this looks like a column separator");
		expect(md).not.toContain(`x`.repeat(300)); // truncated well before 300 x's
		expect(md).toContain("…");
	});

	it("includes a synthetic-fixtures disclosure line for replay mode", () => {
		const md = renderReport("invoice-extraction", "replay", SAMPLE);

		expect(md).toMatch(/synthetic fixtures/i);
		expect(md).toMatch(/not a measurement of model accuracy/i);
	});

	it("does not include the replay disclosure line for live or record mode", () => {
		const liveMd = renderReport("invoice-extraction", "live", SAMPLE);
		const recordMd = renderReport("invoice-extraction", "record", SAMPLE);

		expect(liveMd).not.toMatch(/synthetic fixtures/i);
		expect(recordMd).not.toMatch(/synthetic fixtures/i);
	});
});
