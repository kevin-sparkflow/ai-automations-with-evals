import type { CaseScore } from "./score.js";
import { generalizePath } from "./score.js";

/**
 * The outcome of running one dataset case through an automation. `status`
 * is "error" for anything that stopped the case from producing a scorable
 * output: a missing replay fixture, an `AutomationOutputError` (schema
 * validation failure), or any other IO/network error.
 */
export interface CaseRunResult {
	id: string;
	status: "ok" | "error";
	errorMessage?: string;
	score?: CaseScore;
}

export interface FieldStat {
	path: string;
	correct: number;
	total: number;
}

export interface CaseStat {
	id: string;
	passed: boolean;
	failedFields: string[];
	errorMessage?: string;
}

export interface AggregateResult {
	fieldStats: FieldStat[];
	caseStats: CaseStat[];
	casesTotal: number;
	casesErrored: number;
	casesPassed: number;
	fieldsCorrect: number;
	fieldsTotal: number;
}

/**
 * Rolls up per-case `scoreCase` results into per-field and per-case
 * accuracy. Array-indexed field paths (`line_items[0].amount`,
 * `line_items[1].amount`, ...) are grouped into one report row
 * (`line_items[].amount`) via `generalizePath`. Errored cases (no score)
 * count as failed but don't contribute to field accuracy — there's no
 * output to compare.
 */
export function aggregate(results: CaseRunResult[]): AggregateResult {
	const fieldStatsByPath = new Map<string, FieldStat>();
	const caseStats: CaseStat[] = [];
	let casesErrored = 0;
	let casesPassed = 0;
	let fieldsCorrect = 0;
	let fieldsTotal = 0;

	for (const result of results) {
		if (result.status === "error" || !result.score) {
			casesErrored++;
			caseStats.push({
				id: result.id,
				passed: false,
				failedFields: [],
				errorMessage: result.errorMessage,
			});
			continue;
		}

		const failedFields: string[] = [];
		for (const field of result.score.fields) {
			const groupedPath = generalizePath(field.path);
			const stat = fieldStatsByPath.get(groupedPath) ?? {
				path: groupedPath,
				correct: 0,
				total: 0,
			};
			stat.total++;
			fieldsTotal++;
			if (field.correct) {
				stat.correct++;
				fieldsCorrect++;
			} else {
				failedFields.push(field.path);
			}
			fieldStatsByPath.set(groupedPath, stat);
		}

		const passed = failedFields.length === 0;
		if (passed) {
			casesPassed++;
		}
		caseStats.push({ id: result.id, passed, failedFields });
	}

	const fieldStats = [...fieldStatsByPath.values()].sort((a, b) =>
		a.path.localeCompare(b.path),
	);

	return {
		fieldStats,
		caseStats,
		casesTotal: results.length,
		casesErrored,
		casesPassed,
		fieldsCorrect,
		fieldsTotal,
	};
}
