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
});
