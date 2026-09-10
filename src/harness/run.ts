import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runInvoiceExtraction } from "../automations/invoice-extraction/run.js";
import { runLeadIntake } from "../automations/lead-intake/run.js";
import { AnthropicClient } from "../client/anthropic.js";
import { ReplayClient } from "../client/replay.js";
import type { LlmClient } from "../client/types.js";
import { aggregate, type CaseRunResult } from "./aggregate.js";
import { renderReport } from "./report.js";
import { scoreCase } from "./score.js";

/** The automations the harness knows how to run. Keep in sync with
 * `src/automations/*`. */
export const AUTOMATIONS = ["invoice-extraction", "lead-intake"] as const;
export type Automation = (typeof AUTOMATIONS)[number];

export type Mode = "replay" | "live" | "record";

export interface CliOptions {
	mode: Mode;
	automations: Automation[];
	minFieldAccuracy?: number;
}

function isAutomation(value: string): value is Automation {
	return (AUTOMATIONS as readonly string[]).includes(value);
}

/**
 * Parses harness CLI flags: `--replay` (offline ReplayClient), `--record`
 * (live AnthropicClient with fixture recording turned on), `--automation
 * <name>` (limit the run to one automation instead of both). No flag means
 * live mode without recording.
 */
export function parseArgs(argv: string[]): CliOptions {
	let mode: Mode = "live";
	let automation: string | undefined;
	let minFieldAccuracy: number | undefined;

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--replay") {
			mode = "replay";
		} else if (arg === "--record") {
			mode = "record";
		} else if (arg === "--min-field-accuracy") {
			const value = argv[++i];
			minFieldAccuracy =
				value === undefined || value.trim() === "" ? Number.NaN : Number(value);
			if (
				!Number.isFinite(minFieldAccuracy) ||
				minFieldAccuracy < 0 ||
				minFieldAccuracy > 1
			) {
				throw new Error(
					"--min-field-accuracy requires a number between 0 and 1",
				);
			}
		} else if (arg === "--automation") {
			i++;
			automation = argv[i];
			if (automation === undefined) {
				throw new Error("--automation requires a value");
			}
		} else {
			throw new Error(
				`Unknown argument: "${arg}". Supported flags: --replay, --record, --automation <name>, --min-field-accuracy <0..1>.`,
			);
		}
	}

	if (automation !== undefined && !isAutomation(automation)) {
		throw new Error(
			`Unknown automation "${automation}". Expected one of: ${AUTOMATIONS.join(", ")}.`,
		);
	}

	return {
		mode,
		automations: automation ? [automation] : [...AUTOMATIONS],
		...(minFieldAccuracy === undefined ? {} : { minFieldAccuracy }),
	};
}

export interface DatasetCase {
	id: string;
	input: string;
	expected: unknown;
}

/** Loads and parses `datasets/<automation>/cases.jsonl` (one JSON object per
 * line), resolved relative to the current working directory — matching
 * ReplayClient/AnthropicClient's default `fixtures/` root convention, so the
 * harness is meant to be run from the repo root (as `pnpm eval` does). */
export async function loadCases(
	automation: Automation,
): Promise<DatasetCase[]> {
	const filePath = path.join("datasets", automation, "cases.jsonl");
	const raw = await readFile(filePath, "utf8");
	return raw
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as DatasetCase);
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/** Runs one dataset case through the given automation's `runX` function and
 * scores it. Never throws — execution or validation failures come back as
 * an `"error"` result so a bad case doesn't abort the rest of the run. */
export async function runCase(
	client: LlmClient,
	automation: Automation,
	testCase: DatasetCase,
): Promise<CaseRunResult> {
	const cacheKey = `${automation}/${testCase.id}`;
	try {
		const actual =
			automation === "invoice-extraction"
				? await runInvoiceExtraction(client, testCase.input, { cacheKey })
				: await runLeadIntake(client, testCase.input, { cacheKey });

		return {
			id: testCase.id,
			status: "ok",
			score: scoreCase(testCase.expected, actual),
		};
	} catch (error) {
		return {
			id: testCase.id,
			status: "error",
			errorMessage: messageOf(error),
		};
	}
}

/** Builds the LlmClient for the requested mode. Live and record modes need
 * ANTHROPIC_API_KEY (the Anthropic SDK would otherwise throw an opaque
 * error at construction time); replay mode needs no credentials at all. */
export function buildClient(mode: Mode): LlmClient {
	if (mode === "replay") {
		return new ReplayClient();
	}

	if (!process.env.ANTHROPIC_API_KEY) {
		const flag = mode === "record" ? "--record" : "(live)";
		throw new Error(
			`ANTHROPIC_API_KEY is required for ${flag} mode. Set it and rerun, e.g.: ANTHROPIC_API_KEY=<key> pnpm eval ${mode === "record" ? "--record" : ""}`.trimEnd(),
		);
	}

	if (mode === "record") {
		process.env.EVAL_RECORD = "1";
	}
	return new AnthropicClient();
}

export interface AutomationRunOutcome {
	automation: Automation;
	mode: Mode;
	reportMarkdown: string;
	casesTotal: number;
	casesErrored: number;
	fieldsCorrect: number;
	fieldsTotal: number;
}

/** Runs every case for one automation, scores each, aggregates the results,
 * and renders the markdown report. Does not write anything to disk or
 * stdout — that's `main`'s job, so this stays easy to unit test. */
export async function runAutomation(
	client: LlmClient,
	automation: Automation,
	mode: Mode,
): Promise<AutomationRunOutcome> {
	const cases = await loadCases(automation);
	const results: CaseRunResult[] = [];
	for (const testCase of cases) {
		results.push(await runCase(client, automation, testCase));
	}

	const agg = aggregate(results);
	const reportMarkdown = renderReport(automation, mode, agg);

	return {
		automation,
		mode,
		reportMarkdown,
		casesTotal: agg.casesTotal,
		casesErrored: agg.casesErrored,
		fieldsCorrect: agg.fieldsCorrect,
		fieldsTotal: agg.fieldsTotal,
	};
}

function summaryLine(outcome: AutomationRunOutcome): string {
	const accuracy =
		outcome.fieldsTotal === 0
			? "n/a"
			: `${((outcome.fieldsCorrect / outcome.fieldsTotal) * 100).toFixed(1)}%`;
	return `${outcome.automation} (${outcome.mode}): ${outcome.casesTotal} cases, ${outcome.casesErrored} errored, field accuracy ${accuracy} (${outcome.fieldsCorrect}/${outcome.fieldsTotal})`;
}

export async function main(argv: string[]): Promise<number> {
	const { mode, automations, minFieldAccuracy } = parseArgs(argv);
	const client = buildClient(mode);

	await mkdir("reports", { recursive: true });

	let anyError = false;
	for (const automation of automations) {
		const outcome = await runAutomation(client, automation, mode);
		anyError ||= outcome.casesErrored > 0;
		if (
			minFieldAccuracy !== undefined &&
			(outcome.fieldsTotal === 0 ||
				outcome.fieldsCorrect / outcome.fieldsTotal < minFieldAccuracy)
		) {
			anyError = true;
			console.error(
				`${automation}: field accuracy below required threshold ${minFieldAccuracy} (or no fields scored)`,
			);
		}

		const reportPath = path.join("reports", `${automation}-${mode}.md`);
		await writeFile(reportPath, outcome.reportMarkdown, "utf8");

		console.log(summaryLine(outcome));
		console.log(`  report: ${reportPath}`);
	}

	return anyError ? 1 : 0;
}

function isMainModule(): boolean {
	const entry = process.argv[1];
	return entry !== undefined && pathToFileURL(entry).href === import.meta.url;
}

if (isMainModule()) {
	main(process.argv.slice(2))
		.then((exitCode) => {
			process.exitCode = exitCode;
		})
		.catch((error) => {
			console.error(messageOf(error));
			process.exitCode = 1;
		});
}
