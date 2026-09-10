import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { OpenRouterClient } from "../client/openrouter.js";
import { aggregate, type CaseRunResult } from "./aggregate.js";
import { renderReport } from "./report.js";
import { AUTOMATIONS, loadCases, runCase } from "./run.js";

/** Interleave datasets so a partial free-quota run covers both automations.
 * Missing cases are pending, not failures or successes. Do not present a
 * partially completed dataset as a full accuracy measurement.
 */
export async function runOpenRouter(
	client: OpenRouterClient,
	directory = "reports/openrouter",
) {
	const datasets = await Promise.all(AUTOMATIONS.map(loadCases));
	const results: CaseRunResult[][] = AUTOMATIONS.map(() => []);
	for (let i = 0; i < Math.max(...datasets.map((cases) => cases.length)); i++) {
		for (let j = 0; j < AUTOMATIONS.length; j++) {
			const testCase = datasets[j][i];
			if (!testCase) continue;
			const outcome = await runCase(client, AUTOMATIONS[j], testCase);
			// Still score later cached cases after a pause; no new request is made.
			if (client.lastRequestPending) continue;
			results[j].push(outcome);
			console.log(
				`${AUTOMATIONS[j]}/${testCase.id}: ${outcome.status === "error" ? "output error" : "scored"}`,
			);
		}
	}
	await mkdir(directory, { recursive: true });
	const summary = {
		updatedAt: new Date().toISOString(),
		requestedModel: client.model,
		observedModels: [...client.observedModels],
		observedProviders: [...client.observedProviders],
		newRequests: client.requests,
		cacheHits: client.cacheHits,
		reportedCost: client.reportedCost,
		responsesWithoutCost: client.responsesWithoutCost,
		responsesWithoutAnswer: client.responsesWithoutAnswer,
		pausedReason: client.pausedReason ?? null,
		datasets: AUTOMATIONS.map((automation, j) => ({
			automation,
			planned: datasets[j].length,
			pending: datasets[j].length - results[j].length,
			...aggregate(results[j]),
		})),
	};
	for (const [j, automation] of AUTOMATIONS.entries()) {
		const pending = datasets[j].length - results[j].length;
		const header = `# OpenRouter recorded evaluation\n\nRequested model: ${client.model}\n\nActual models: ${[...client.observedModels].join(", ") || "none"}\n\nProviders: ${[...client.observedProviders].join(", ") || "none"}\n\nDataset coverage: ${results[j].length}/${datasets[j].length}. Pending: ${pending}. ${pending ? "**PARTIAL RUN — not a full dataset accuracy result.**" : "Complete dataset."}\n\nFirst saved responses are reused on resume, including invalid model output. Field accuracy excludes output errors; case accuracy includes them. Results describe this small synthetic dataset, not production accuracy.\n\n`;
		await writeFile(
			`${directory}/${automation}.md`,
			header +
				renderReport(automation, "recorded OpenRouter", aggregate(results[j])),
			"utf8",
		);
	}
	await writeFile(
		`${directory}/summary.json`,
		`${JSON.stringify(summary, null, 2)}\n`,
		"utf8",
	);
	console.log(
		JSON.stringify(
			{
				...summary,
				datasets: summary.datasets.map(
					({ fieldStats: _fields, caseStats: _cases, ...rest }) => rest,
				),
			},
			null,
			2,
		),
	);
	return summary.datasets.some((d) => d.pending > 0)
		? 2
		: summary.datasets.some((d) => d.casesErrored > 0)
			? 1
			: 0;
}

if (
	process.argv[1] &&
	pathToFileURL(process.argv[1]).href === import.meta.url
) {
	const client = new OpenRouterClient({
		apiKey: process.env.OPENROUTER_API_KEY ?? "",
		model: process.env.OPENROUTER_MODEL,
		maxRequests: Number(process.env.OPENROUTER_MAX_REQUESTS ?? 40),
	});
	runOpenRouter(client)
		.then((code) => {
			process.exitCode = code;
		})
		.catch(() => {
			console.error(
				"Evaluation stopped unexpectedly; saved responses are retained. Check local configuration and file permissions.",
			);
			process.exitCode = 1;
		});
}
