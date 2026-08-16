import type { AggregateResult } from "./aggregate.js";

function pct(correct: number, total: number): string {
	if (total === 0) {
		return "n/a";
	}
	return `${((correct / total) * 100).toFixed(1)}%`;
}

/**
 * Renders one automation/mode run's aggregate results as a markdown report:
 * a headline accuracy summary, a per-field accuracy table (array indices
 * already grouped by `aggregate`), and a per-case pass/fail/error table.
 */
export function renderReport(
	automation: string,
	mode: string,
	agg: AggregateResult,
): string {
	const lines: string[] = [];

	lines.push(`# ${automation} — ${mode}`);
	lines.push("");
	lines.push(`Cases run: ${agg.casesTotal} (${agg.casesErrored} errored)`);
	lines.push(
		`Overall field accuracy: ${pct(agg.fieldsCorrect, agg.fieldsTotal)} (${agg.fieldsCorrect}/${agg.fieldsTotal})`,
	);
	lines.push(
		`Overall case accuracy: ${pct(agg.casesPassed, agg.casesTotal)} (${agg.casesPassed}/${agg.casesTotal})`,
	);
	lines.push("");

	lines.push("## Per-field accuracy");
	lines.push("");
	lines.push("| Field | Correct | Total | Accuracy |");
	lines.push("|---|---|---|---|");
	for (const stat of agg.fieldStats) {
		lines.push(
			`| ${stat.path} | ${stat.correct} | ${stat.total} | ${pct(stat.correct, stat.total)} |`,
		);
	}
	lines.push("");

	lines.push("## Per-case results");
	lines.push("");
	lines.push("| Case | Result | Failed fields |");
	lines.push("|---|---|---|");
	for (const caseStat of agg.caseStats) {
		const result = caseStat.errorMessage
			? "ERROR"
			: caseStat.passed
				? "PASS"
				: "FAIL";
		const detail = caseStat.errorMessage ?? caseStat.failedFields.join(", ");
		lines.push(`| ${caseStat.id} | ${result} | ${detail} |`);
	}
	lines.push("");

	return lines.join("\n");
}
