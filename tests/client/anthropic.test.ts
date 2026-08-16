import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnthropicClient } from "../../src/client/anthropic.js";

describe("AnthropicClient", () => {
	const originalEvalModel = process.env.EVAL_MODEL;
	const originalEvalRecord = process.env.EVAL_RECORD;

	beforeEach(() => {
		delete process.env.EVAL_MODEL;
		delete process.env.EVAL_RECORD;
	});

	afterEach(() => {
		if (originalEvalModel === undefined) {
			delete process.env.EVAL_MODEL;
		} else {
			process.env.EVAL_MODEL = originalEvalModel;
		}
		if (originalEvalRecord === undefined) {
			delete process.env.EVAL_RECORD;
		} else {
			process.env.EVAL_RECORD = originalEvalRecord;
		}
	});

	it("shapes the request per the structured-output contract and parses the JSON response", async () => {
		const create = vi.fn().mockResolvedValue({
			model: "claude-haiku-4-5",
			content: [{ type: "text", text: JSON.stringify({ answer: 42 }) }],
		});
		const client = new AnthropicClient({ messages: { create } });

		const result = await client.complete({
			system: "You are terse.",
			user: "What is the answer?",
			schemaName: "Answer",
			schema: { type: "object", properties: { answer: { type: "number" } } },
			cacheKey: "demo/case-1",
		});

		expect(create).toHaveBeenCalledWith({
			model: "claude-haiku-4-5",
			max_tokens: 2048,
			system: "You are terse.",
			messages: [{ role: "user", content: "What is the answer?" }],
			output_config: {
				format: {
					type: "json_schema",
					schema: {
						type: "object",
						properties: { answer: { type: "number" } },
					},
				},
			},
		});
		expect(result).toEqual({ json: { answer: 42 }, model: "claude-haiku-4-5" });
	});

	it("uses EVAL_MODEL to override the default model", async () => {
		process.env.EVAL_MODEL = "claude-opus-5";
		const create = vi.fn().mockResolvedValue({
			model: "claude-opus-5",
			content: [{ type: "text", text: "{}" }],
		});
		const client = new AnthropicClient({ messages: { create } });

		await client.complete({
			system: "s",
			user: "u",
			schemaName: "Empty",
			schema: {},
			cacheKey: "demo/case-2",
		});

		expect(create).toHaveBeenCalledWith(
			expect.objectContaining({ model: "claude-opus-5" }),
		);
	});

	describe("fixture recording", () => {
		let fixturesRoot: string;

		beforeEach(async () => {
			fixturesRoot = await mkdtemp(
				path.join(os.tmpdir(), "anthropic-fixtures-"),
			);
		});

		afterEach(async () => {
			await rm(fixturesRoot, { recursive: true, force: true });
		});

		it("writes a fixture after the call when EVAL_RECORD=1", async () => {
			process.env.EVAL_RECORD = "1";
			const create = vi.fn().mockResolvedValue({
				model: "claude-haiku-4-5",
				content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
			});
			const client = new AnthropicClient(
				{ messages: { create } },
				fixturesRoot,
			);

			await client.complete({
				system: "s",
				user: "u",
				schemaName: "Ok",
				schema: {},
				cacheKey: "demo/case-3",
			});

			const written = await readFile(
				path.join(fixturesRoot, "demo", "case-3.json"),
				"utf8",
			);
			expect(JSON.parse(written)).toEqual({
				model: "claude-haiku-4-5",
				json: { ok: true },
			});
		});

		it("does not write a fixture when EVAL_RECORD is unset", async () => {
			const create = vi.fn().mockResolvedValue({
				model: "claude-haiku-4-5",
				content: [{ type: "text", text: "{}" }],
			});
			const client = new AnthropicClient(
				{ messages: { create } },
				fixturesRoot,
			);

			await client.complete({
				system: "s",
				user: "u",
				schemaName: "Empty",
				schema: {},
				cacheKey: "demo/case-4",
			});

			await expect(
				readFile(path.join(fixturesRoot, "demo", "case-4.json"), "utf8"),
			).rejects.toThrow();
		});

		it("rejects an invalid cacheKey instead of writing outside fixturesRoot when EVAL_RECORD=1", async () => {
			process.env.EVAL_RECORD = "1";
			const create = vi.fn().mockResolvedValue({
				model: "claude-haiku-4-5",
				content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
			});
			const client = new AnthropicClient(
				{ messages: { create } },
				fixturesRoot,
			);
			// Escapes fixturesRoot by one level if resolveFixturePath's validation
			// is ever bypassed — clean up defensively so a regression can't leak a
			// file into the shared OS temp dir across test runs.
			const escapePath = path.join(fixturesRoot, "..", "escaped.json");

			try {
				await expect(
					client.complete({
						system: "s",
						user: "u",
						schemaName: "Ok",
						schema: {},
						cacheKey: "../escaped",
					}),
				).rejects.toThrow(/Invalid cacheKey/);

				await expect(readFile(escapePath, "utf8")).rejects.toThrow();
			} finally {
				await rm(escapePath, { force: true });
			}
		});
	});
});
