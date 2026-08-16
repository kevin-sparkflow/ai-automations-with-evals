import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ReplayClient } from "../../src/client/replay.js";

describe("ReplayClient", () => {
	let fixturesRoot: string;

	beforeEach(async () => {
		fixturesRoot = await mkdtemp(path.join(os.tmpdir(), "replay-fixtures-"));
	});

	afterEach(async () => {
		await rm(fixturesRoot, { recursive: true, force: true });
	});

	it("returns the fixture json and model on a cache hit", async () => {
		await mkdir(path.join(fixturesRoot, "summarize"), { recursive: true });
		await writeFile(
			path.join(fixturesRoot, "summarize", "case-1.json"),
			JSON.stringify({ model: "claude-haiku-4-5", json: { summary: "hi" } }),
		);

		const client = new ReplayClient(fixturesRoot);
		const result = await client.complete({
			system: "sys",
			user: "usr",
			schemaName: "Summary",
			schema: {},
			cacheKey: "summarize/case-1",
		});

		expect(result).toEqual({
			model: "claude-haiku-4-5",
			json: { summary: "hi" },
		});
	});

	it("throws a loud, actionable error naming the path and record command on a cache miss", async () => {
		const client = new ReplayClient(fixturesRoot);
		const expectedFixturePath = path.join(
			fixturesRoot,
			"summarize",
			"missing-case.json",
		);

		await expect(
			client.complete({
				system: "sys",
				user: "usr",
				schemaName: "Summary",
				schema: {},
				cacheKey: "summarize/missing-case",
			}),
		).rejects.toThrow(
			new RegExp(
				`No fixture for "summarize/missing-case".*${expectedFixturePath.replace(/[\\/]/g, "[\\\\/]")}.*EVAL_RECORD=1 ANTHROPIC_API_KEY=<key> pnpm eval --automation summarize`,
				"s",
			),
		);
	});

	it("throws a loud, actionable error naming the path and cache key on corrupt fixture JSON", async () => {
		await mkdir(path.join(fixturesRoot, "summarize"), { recursive: true });
		const corruptFixturePath = path.join(
			fixturesRoot,
			"summarize",
			"corrupt-case.json",
		);
		await writeFile(corruptFixturePath, "{ not valid json", "utf8");

		const client = new ReplayClient(fixturesRoot);

		await expect(
			client.complete({
				system: "sys",
				user: "usr",
				schemaName: "Summary",
				schema: {},
				cacheKey: "summarize/corrupt-case",
			}),
		).rejects.toThrow(
			new RegExp(
				`Corrupt fixture for "summarize/corrupt-case".*${corruptFixturePath.replace(/[\\/]/g, "[\\\\/]")}`,
				"s",
			),
		);
	});

	it("rejects cache keys outside the allowed pattern before touching the filesystem", async () => {
		const client = new ReplayClient(fixturesRoot);

		await expect(
			client.complete({
				system: "sys",
				user: "usr",
				schemaName: "Summary",
				schema: {},
				cacheKey: "../etc/passwd",
			}),
		).rejects.toThrow(/Invalid cacheKey/);
	});
});
