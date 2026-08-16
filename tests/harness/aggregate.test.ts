import { describe, expect, it } from "vitest";
import { aggregate } from "../../src/harness/aggregate.js";
import type { CaseScore } from "../../src/harness/score.js";

function scoreOf(fields: { path: string; correct: boolean }[]): CaseScore {
	return { fields, allCorrect: fields.every((f) => f.correct) };
}

describe("aggregate", () => {
	it("computes overall field and case accuracy across cases", () => {
		const result = aggregate([
			{
				id: "case-1",
				status: "ok",
				score: scoreOf([
					{ path: "vendor", correct: true },
					{ path: "total", correct: true },
				]),
			},
			{
				id: "case-2",
				status: "ok",
				score: scoreOf([
					{ path: "vendor", correct: true },
					{ path: "total", correct: false },
				]),
			},
		]);

		expect(result.casesTotal).toBe(2);
		expect(result.casesErrored).toBe(0);
		expect(result.casesPassed).toBe(1);
		expect(result.fieldsTotal).toBe(4);
		expect(result.fieldsCorrect).toBe(3);
	});

	it("groups array-indexed field paths together under one report row", () => {
		const result = aggregate([
			{
				id: "case-1",
				status: "ok",
				score: scoreOf([
					{ path: "line_items[0].amount", correct: true },
					{ path: "line_items[1].amount", correct: false },
				]),
			},
			{
				id: "case-2",
				status: "ok",
				score: scoreOf([{ path: "line_items[0].amount", correct: true }]),
			},
		]);

		expect(result.fieldStats).toEqual([
			{ path: "line_items[].amount", correct: 2, total: 3 },
		]);
	});

	it("marks errored cases as failed without affecting field accuracy", () => {
		const result = aggregate([
			{
				id: "case-1",
				status: "ok",
				score: scoreOf([{ path: "vendor", correct: true }]),
			},
			{
				id: "case-2",
				status: "error",
				errorMessage: "No fixture for case-2",
			},
		]);

		expect(result.casesTotal).toBe(2);
		expect(result.casesErrored).toBe(1);
		expect(result.casesPassed).toBe(1);
		expect(result.fieldsTotal).toBe(1);
		expect(result.fieldStats).toEqual([
			{ path: "vendor", correct: 1, total: 1 },
		]);

		const errored = result.caseStats.find((c) => c.id === "case-2");
		expect(errored).toEqual({
			id: "case-2",
			passed: false,
			failedFields: [],
			errorMessage: "No fixture for case-2",
		});
	});

	it("lists which fields failed per case", () => {
		const result = aggregate([
			{
				id: "case-1",
				status: "ok",
				score: scoreOf([
					{ path: "vendor", correct: true },
					{ path: "date", correct: false },
				]),
			},
		]);

		expect(result.caseStats).toEqual([
			{ id: "case-1", passed: false, failedFields: ["date"] },
		]);
	});

	it("returns empty aggregates for an empty result set", () => {
		const result = aggregate([]);

		expect(result).toEqual({
			fieldStats: [],
			caseStats: [],
			casesTotal: 0,
			casesErrored: 0,
			casesPassed: 0,
			fieldsCorrect: 0,
			fieldsTotal: 0,
		});
	});
});
