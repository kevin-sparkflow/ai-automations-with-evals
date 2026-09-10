import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OpenRouterClient } from "../../src/client/openrouter.js";

let cacheDir: string;
const req = {
	system: "Extract JSON",
	user: "Synthetic invoice",
	schemaName: "Test",
	schema: { type: "object" },
	cacheKey: "invoice/case-1",
};
const response = (content = '{"value":1}', finish = "stop") =>
	new Response(
		JSON.stringify({
			id: "test-id",
			model: "vendor/model",
			provider: "test-provider",
			usage: { cost: 0 },
			choices: [{ finish_reason: finish, message: { content } }],
		}),
	);
beforeEach(async () => {
	cacheDir = await mkdtemp(path.join(os.tmpdir(), "openrouter-test-"));
});
afterEach(async () => {
	await rm(cacheDir, { recursive: true, force: true });
});

it.each(["vendor/paid-model", "openrouter/free", "../escape:free"])(
	"rejects model %s before network use",
	(model) => {
		expect(() => new OpenRouterClient({ apiKey: "test", model })).toThrow(
			"specific :free",
		);
	},
);

it("enforces zero prices, fixed endpoint, no fallback and saves no credentials", async () => {
	const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response());
	const client = new OpenRouterClient({
		apiKey: "secret-test-key",
		model: "vendor/model:free",
		cacheDir,
		fetcher,
	});
	expect((await client.complete(req)).json).toEqual({ value: 1 });
	const [endpoint, options] = fetcher.mock.calls[0];
	expect(endpoint).toBe("https://openrouter.ai/api/v1/chat/completions");
	expect(options?.redirect).toBe("error");
	const body = JSON.parse(options?.body as string);
	expect(body.provider).toEqual({
		allow_fallbacks: false,
		require_parameters: true,
		max_price: { prompt: 0, completion: 0, request: 0, image: 0 },
	});
	expect(body.response_format.type).toBe("json_schema");
	const saved = await readFile(
		path.join(cacheDir, (await readdir(cacheDir))[0]),
		"utf8",
	);
	expect(saved).not.toContain("secret-test-key");
	expect(saved).toContain("test-provider");
});

it("resumes from saved responses with a zero request cap", async () => {
	const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response());
	await new OpenRouterClient({ apiKey: "test", cacheDir, fetcher }).complete(
		req,
	);
	const resumed = new OpenRouterClient({
		apiKey: "test",
		cacheDir,
		fetcher,
		maxRequests: 0,
	});
	expect((await resumed.complete(req)).json).toEqual({ value: 1 });
	expect(resumed.cacheHits).toBe(1);
	expect(fetcher).toHaveBeenCalledTimes(1);
	await expect(
		resumed.complete({ ...req, user: "Changed prompt" }),
	).rejects.toThrow("request cap");
	expect(fetcher).toHaveBeenCalledTimes(1);
});

it("retains malformed answers without resampling on resume", async () => {
	const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response("not JSON"));
	const options = { apiKey: "test", cacheDir, fetcher };
	await expect(new OpenRouterClient(options).complete(req)).rejects.toThrow(
		"not valid JSON",
	);
	await expect(new OpenRouterClient(options).complete(req)).rejects.toThrow(
		"not valid JSON",
	);
	expect(fetcher).toHaveBeenCalledTimes(1);
});

it("does not treat truncated output as a valid answer", async () => {
	const fetcher = vi
		.fn<typeof fetch>()
		.mockResolvedValue(response('{"value":1}', "length"));
	await expect(
		new OpenRouterClient({ apiKey: "test", cacheDir, fetcher }).complete(req),
	).rejects.toThrow("incomplete");
});

it("pauses after rate limits without exposing provider error bodies", async () => {
	const fetcher = vi
		.fn<typeof fetch>()
		.mockResolvedValue(
			new Response("sensitive upstream text", { status: 429 }),
		);
	const client = new OpenRouterClient({ apiKey: "test", cacheDir, fetcher });
	await expect(client.complete(req)).rejects.toThrow("HTTP 429");
	await expect(client.complete(req)).rejects.toThrow("HTTP 429");
	expect(fetcher).toHaveBeenCalledTimes(1);
	expect(client.pausedReason).not.toContain("sensitive");
});

it("does not automatically retry uncertain network failures", async () => {
	const fetcher = vi
		.fn<typeof fetch>()
		.mockRejectedValue(new Error("secret diagnostic"));
	const client = new OpenRouterClient({ apiKey: "test", cacheDir, fetcher });
	await expect(client.complete(req)).rejects.toThrow("no automatic retry");
	expect(client.pausedReason).not.toContain("secret");
	expect(client.requests).toBe(1);
});

it("records HTTP-200 provider errors, pauses new work and preserves them on resume", async () => {
	const fetcher = vi
		.fn<typeof fetch>()
		.mockResolvedValueOnce(
			new Response(
				JSON.stringify({
					id: "failed-id",
					error: { code: 502, message: "sensitive detail" },
				}),
			),
		)
		.mockResolvedValue(response());
	const opts = { apiKey: "test", cacheDir, fetcher, intervalMs: 0 };
	const client = new OpenRouterClient(opts);
	await expect(client.complete(req)).rejects.toThrow("error code: 502");
	expect(client.responsesWithoutAnswer).toBe(1);
	expect(client.responsesWithoutCost).toBe(1);
	await expect(client.complete({ ...req, cacheKey: "next" })).rejects.toThrow(
		"inspect",
	);
	expect(client.lastRequestPending).toBe(true);
	expect(fetcher).toHaveBeenCalledTimes(1);
	const saved = await readFile(
		path.join(cacheDir, (await readdir(cacheDir))[0]),
		"utf8",
	);
	expect(saved).not.toContain("sensitive detail");
	const resumed = new OpenRouterClient(opts);
	await expect(resumed.complete(req)).rejects.toThrow("error code: 502");
	expect(resumed.lastRequestPending).toBe(false);
	expect((await resumed.complete({ ...req, cacheKey: "next" })).json).toEqual({
		value: 1,
	});
	expect(fetcher).toHaveBeenCalledTimes(2);
});

it.each([-1, 51, Number.NaN, 1.5])(
	"refuses an invalid request cap %s",
	(maxRequests) => {
		expect(() => new OpenRouterClient({ apiKey: "test", maxRequests })).toThrow(
			"Request cap",
		);
	},
);
