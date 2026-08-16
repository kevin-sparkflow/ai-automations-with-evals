import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { InvoiceExtractionSchema } from "../../src/automations/invoice-extraction/schema.js";
import { LeadIntakeSchema } from "../../src/automations/lead-intake/schema.js";

const ID_PATTERN = /^[a-z0-9-]+$/;

type DatasetCase = {
	id: string;
	input: string;
	expected: unknown;
};

function loadCases(relativePath: string): DatasetCase[] {
	const url = new URL(relativePath, import.meta.url);
	const raw = readFileSync(fileURLToPath(url), "utf8");
	const lines = raw.split("\n").filter((line) => line.trim().length > 0);

	return lines.map((line, index) => {
		let parsed: unknown;
		try {
			parsed = JSON.parse(line);
		} catch (error) {
			throw new Error(
				`${relativePath} line ${index + 1}: invalid JSON (${(error as Error).message})`,
			);
		}
		return parsed as DatasetCase;
	});
}

function expectValidCaseShape(cases: DatasetCase[], datasetName: string) {
	expect(
		cases.length,
		`${datasetName} should have at least 30 cases`,
	).toBeGreaterThanOrEqual(30);

	const seenIds = new Set<string>();
	for (const testCase of cases) {
		expect(typeof testCase.id, `${datasetName} case missing string id`).toBe(
			"string",
		);
		expect(
			testCase.id,
			`${datasetName} id "${testCase.id}" must be lowercase kebab-case`,
		).toMatch(ID_PATTERN);
		expect(
			seenIds.has(testCase.id),
			`${datasetName} has duplicate id "${testCase.id}"`,
		).toBe(false);
		seenIds.add(testCase.id);

		expect(
			typeof testCase.input,
			`${datasetName} case "${testCase.id}" missing string input`,
		).toBe("string");
		expect(
			testCase.input.length,
			`${datasetName} case "${testCase.id}" has empty input`,
		).toBeGreaterThan(0);

		expect(
			testCase.expected && typeof testCase.expected === "object",
			`${datasetName} case "${testCase.id}" missing object expected`,
		).toBe(true);
	}
}

describe("datasets/invoice-extraction/cases.jsonl", () => {
	const cases = loadCases("../../datasets/invoice-extraction/cases.jsonl");

	it("has 30+ well-formed, uniquely-identified cases", () => {
		expectValidCaseShape(cases, "invoice-extraction");
	});

	it("every expected value validates against InvoiceExtractionSchema", () => {
		for (const testCase of cases) {
			const result = InvoiceExtractionSchema.safeParse(testCase.expected);
			if (!result.success) {
				throw new Error(
					`invoice-extraction case "${testCase.id}" has an expected value that fails schema validation: ${result.error.message}`,
				);
			}
		}
	});
});

describe("datasets/lead-intake/cases.jsonl", () => {
	const cases = loadCases("../../datasets/lead-intake/cases.jsonl");
	const ExpectedLeadSchema = LeadIntakeSchema.omit({ summary: true });

	it("has 30+ well-formed, uniquely-identified cases", () => {
		expectValidCaseShape(cases, "lead-intake");
	});

	it("does not include the unscored summary field in expected", () => {
		for (const testCase of cases) {
			expect(
				testCase.expected &&
					typeof testCase.expected === "object" &&
					"summary" in testCase.expected,
				`lead-intake case "${testCase.id}" should omit summary from expected`,
			).toBe(false);
		}
	});

	it("every expected value validates against LeadIntakeSchema minus summary", () => {
		for (const testCase of cases) {
			const result = ExpectedLeadSchema.safeParse(testCase.expected);
			if (!result.success) {
				throw new Error(
					`lead-intake case "${testCase.id}" has an expected value that fails schema validation: ${result.error.message}`,
				);
			}
		}
	});
});
