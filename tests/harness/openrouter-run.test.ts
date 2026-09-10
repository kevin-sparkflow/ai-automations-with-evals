import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { OpenRouterClient } from "../../src/client/openrouter.js";
import { runOpenRouter } from "../../src/harness/openrouter-run.js";
import { loadCases, runCase } from "../../src/harness/run.js";

it("separates pending cases from invalid model output and resumes without resampling", async () => {
	const dir = await mkdtemp(path.join(os.tmpdir(), "openrouter-run-"));
	const log = vi.spyOn(console, "log").mockImplementation(() => {});
	try {
		const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
			new Response(
				JSON.stringify({
					model: "test/model",
					choices: [{ finish_reason: "stop", message: { content: "{}" } }],
				}),
			),
		);
		const opts = { apiKey: "test", cacheDir: path.join(dir, "cache"), fetcher };
		const reports = path.join(dir, "reports");
		expect(
			await runOpenRouter(
				new OpenRouterClient({ ...opts, maxRequests: 1 }),
				reports,
			),
		).toBe(2);
		const summary = JSON.parse(
			await readFile(path.join(reports, "summary.json"), "utf8"),
		);
		expect(summary.datasets[0]).toMatchObject({
			planned: 34,
			pending: 33,
			casesTotal: 1,
			casesErrored: 1,
		});
		expect(summary.datasets[1]).toMatchObject({
			planned: 34,
			pending: 34,
			casesTotal: 0,
			casesErrored: 0,
		});
		expect(
			await runOpenRouter(
				new OpenRouterClient({ ...opts, maxRequests: 0 }),
				reports,
			),
		).toBe(2);
		expect(fetcher).toHaveBeenCalledTimes(1);
		expect(
			await readFile(path.join(reports, "invoice-extraction.md"), "utf8"),
		).toContain("PARTIAL RUN");
	} finally {
		log.mockRestore();
		await rm(dir, { recursive: true, force: true });
	}
});

it("includes a later cached case when earlier cases are pending", async () => {
	const dir = await mkdtemp(path.join(os.tmpdir(), "openrouter-gap-"));
	const log = vi.spyOn(console, "log").mockImplementation(() => {});
	try {
		const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
			new Response(
				JSON.stringify({
					model: "test/model",
					choices: [{ finish_reason: "stop", message: { content: "{}" } }],
				}),
			),
		);
		const opts = { apiKey: "test", cacheDir: path.join(dir, "cache"), fetcher };
		const cases = await loadCases("lead-intake");
		await runCase(new OpenRouterClient(opts), "lead-intake", cases[1]);
		const reports = path.join(dir, "reports");
		expect(
			await runOpenRouter(
				new OpenRouterClient({ ...opts, maxRequests: 0 }),
				reports,
			),
		).toBe(2);
		const summary = JSON.parse(
			await readFile(path.join(reports, "summary.json"), "utf8"),
		);
		expect(summary.datasets[0]).toMatchObject({ pending: 34, casesTotal: 0 });
		expect(summary.datasets[1]).toMatchObject({ pending: 33, casesTotal: 1 });
		expect(summary.datasets[1].caseStats[0].id).toBe(cases[1].id);
		expect(fetcher).toHaveBeenCalledTimes(1);
	} finally {
		log.mockRestore();
		await rm(dir, { recursive: true, force: true });
	}
});
