/**
 * Generates synthetic replay fixtures for both automations from the
 * datasets' `expected` labels — NOT recordings of real model output. Run
 * with: `npx tsx scripts/generate-fixtures.ts`.
 *
 * invoice-extraction's `expected` is already shaped exactly like the
 * automation's full output schema, so its fixture is a straight clone.
 * lead-intake's `expected` omits the unscored, generative `summary` field,
 * so this script synthesizes a plausible one from the other fields.
 *
 * A small, fixed set of cases gets a deliberate, documented, schema-valid
 * error injected (see DELIBERATE_ERRORS below and fixtures/README.md) so
 * the harness's replay report demonstrably catches failures instead of
 * reporting a suspicious 100% on every field.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

interface DatasetCase {
	id: string;
	input: string;
	expected: Record<string, unknown>;
}

type Mutator = (json: Record<string, unknown>) => void;

const SERVICE_LABELS: Record<string, string> = {
	fullstack: "a fullstack rebuild",
	ai_integration: "an AI integration",
	automation: "a workflow automation",
	other: "a technical consulting engagement",
};

const URGENCY_LABELS: Record<string, string> = {
	low: "no firm timeline",
	medium: "a soft timeline of a few weeks",
	high: "an urgent, time-sensitive need",
};

function synthesizeLeadSummary(expected: Record<string, unknown>): string {
	const name = String(expected.name);
	const company = expected.company ? ` at ${expected.company}` : "";
	const service =
		SERVICE_LABELS[String(expected.service)] ?? "a technical project";
	const urgency =
		URGENCY_LABELS[String(expected.urgency)] ?? "an unclear timeline";
	return `${name}${company} is inquiring about ${service}, with ${urgency}.`;
}

/**
 * Deliberate, documented errors — see fixtures/README.md for the exact
 * field and reasoning behind each one. Five total across both automations:
 * three invoice-extraction, two lead-intake, covering a string field, a
 * number field, a currency code, and two enum fields.
 */
const DELIBERATE_ERRORS: Record<string, Record<string, Mutator>> = {
	"invoice-extraction": {
		"inv-006": (json) => {
			json.vendor = "Taller Grafico Mendoza"; // dropped the accent: "Gráfico" -> "Grafico"
		},
		"inv-014": (json) => {
			json.total = 131; // correct total is 129 (subtotal 120 + tax 9)
		},
		"inv-025": (json) => {
			json.currency = "USD"; // correct currency is EUR
		},
	},
	"lead-intake": {
		"lead-005": (json) => {
			json.urgency = "medium"; // correct urgency is "high"
		},
		"lead-013": (json) => {
			json.service = "other"; // correct service is "automation"
		},
	},
};

async function loadCases(automation: string): Promise<DatasetCase[]> {
	const filePath = path.join("datasets", automation, "cases.jsonl");
	const raw = await readFile(filePath, "utf8");
	return raw
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as DatasetCase);
}

async function generateInvoiceExtractionFixtures(): Promise<void> {
	const cases = await loadCases("invoice-extraction");
	const outDir = path.join("fixtures", "invoice-extraction");
	await mkdir(outDir, { recursive: true });

	for (const testCase of cases) {
		const json = structuredClone(testCase.expected);
		DELIBERATE_ERRORS["invoice-extraction"]?.[testCase.id]?.(json);

		await writeFile(
			path.join(outDir, `${testCase.id}.json`),
			`${JSON.stringify({ model: "synthetic", json }, null, "\t")}\n`,
			"utf8",
		);
	}
}

async function generateLeadIntakeFixtures(): Promise<void> {
	const cases = await loadCases("lead-intake");
	const outDir = path.join("fixtures", "lead-intake");
	await mkdir(outDir, { recursive: true });

	for (const testCase of cases) {
		const json = structuredClone(testCase.expected);
		DELIBERATE_ERRORS["lead-intake"]?.[testCase.id]?.(json);
		// Synthesize the summary from the (possibly mutated) fields so a
		// deliberate error stays internally consistent with the free text.
		json.summary = synthesizeLeadSummary(json);

		await writeFile(
			path.join(outDir, `${testCase.id}.json`),
			`${JSON.stringify({ model: "synthetic", json }, null, "\t")}\n`,
			"utf8",
		);
	}
}

async function main(): Promise<void> {
	await generateInvoiceExtractionFixtures();
	await generateLeadIntakeFixtures();
	console.log(
		"Generated synthetic fixtures for invoice-extraction and lead-intake.",
	);
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
