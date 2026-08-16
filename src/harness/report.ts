import type { AggregateResult } from "./aggregate.js";

const MAX_CELL_LENGTH = 200;

function pct(correct: number, total: number): string {
	if (total === 0) {
		return "n/a";
	}
	return `${((correct / total) * 100).toFixed(1)}%`;
}

/**
 * Makes free-text safe to drop into a markdown table cell: collapses all
 * whitespace runs (including newlines — error messages like
 * `AutomationOutputError`'s can embed zod's multi-line pretty-printed
 * issue list) to single spaces, escapes `|` so it can't be mistaken for a
 * column separator, and truncates so one pathological message can't blow
 * up the table's readability.
 */
function sanitizeCell(text: string): string {
	const collapsed = text.replace(/\s+/g, " ").trim().replace(/\|/g, "\\|");
	if (collapsed.length <= MAX_CELL_LENGTH) {
		return collapsed;
	}
	return `${collapsed.slice(0, MAX_CELL_LENGTH)}…`;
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
	if (mode === "replay") {
		lines.push(
			"**Replay mode: scored against synthetic fixtures — this is a harness self-check, not a measurement of model accuracy.**",
		);
		lines.push("");
	}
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
		const detail = sanitizeCell(
			caseStat.errorMessage ?? caseStat.failedFields.join(", "),
		);
		lines.push(`| ${caseStat.id} | ${result} | ${detail} |`);
	}
	lines.push("");

	return lines.join("\n");
}
