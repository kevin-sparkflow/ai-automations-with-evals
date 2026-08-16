import { describe, expect, it } from "vitest";
import { ReplayClient } from "../../src/client/replay.js";
import { aggregate } from "../../src/harness/aggregate.js";
import { loadCases, runCase } from "../../src/harness/run.js";

/**
 * Pins the replay report's numbers to the deliberate errors documented in
 * `fixtures/README.md`. This runs the real scoring path over the committed
 * fixtures/datasets (via the same loaders `pnpm eval --replay` uses), not by
 * spawning the CLI, so it fails loudly if a fixture regeneration (or a
 * `pnpm eval --record`) silently erases or changes one of the five
 * deliberate mismatches without the README being updated to match.
 */
describe("deliberate errors (fixtures/README.md honesty check)", () => {
	it("invoice-extraction replay scores exactly 401/404 fields, failing only inv-006, inv-014, inv-025", async () => {
		const client = new ReplayClient();
		const cases = await loadCases("invoice-extraction");

		const results = [];
		for (const testCase of cases) {
			results.push(await runCase(client, "invoice-extraction", testCase));
		}

		const agg = aggregate(results);

		expect(agg.fieldsCorrect).toBe(401);
		expect(agg.fieldsTotal).toBe(404);

		const failingCaseIds = agg.caseStats
			.filter((stat) => !stat.passed)
			.map((stat) => stat.id)
			.sort();
		expect(failingCaseIds).toEqual(["inv-006", "inv-014", "inv-025"]);
	});

	it("lead-intake replay scores exactly 168/170 fields, failing only lead-005, lead-013", async () => {
		const client = new ReplayClient();
		const cases = await loadCases("lead-intake");

		const results = [];
		for (const testCase of cases) {
			results.push(await runCase(client, "lead-intake", testCase));
		}

		const agg = aggregate(results);

		expect(agg.fieldsCorrect).toBe(168);
		expect(agg.fieldsTotal).toBe(170);

		const failingCaseIds = agg.caseStats
			.filter((stat) => !stat.passed)
			.map((stat) => stat.id)
			.sort();
		expect(failingCaseIds).toEqual(["lead-005", "lead-013"]);
	});
});
