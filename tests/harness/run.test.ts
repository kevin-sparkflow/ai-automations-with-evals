import { describe, expect, it } from "vitest";
import type {
	CompletionRequest,
	CompletionResponse,
	LlmClient,
} from "../../src/client/types.js";
import {
	AUTOMATIONS,
	loadCases,
	parseArgs,
	runCase,
} from "../../src/harness/run.js";

function stubClient(
	respond: (req: CompletionRequest) => CompletionResponse | Promise<never>,
): LlmClient {
	return {
		async complete(req) {
			return respond(req);
		},
	};
}

const VALID_INVOICE_JSON = {
	vendor: "Acme Corp",
	date: "2026-03-14",
	currency: "USD",
	line_items: [{ description: "Widget", qty: 2, unit_price: 10, amount: 20 }],
	subtotal: 20,
	tax: 2,
	total: 22,
};

const VALID_LEAD_JSON = {
	name: "Maria Lopez",
	company: "Lopez Consulting",
	service: "ai_integration",
	urgency: "high",
	summary: "Wants an AI intake automation built within a month.",
	language: "en",
};

describe("parseArgs", () => {
	it("defaults to live mode and both automations", () => {
		expect(parseArgs([])).toEqual({
			mode: "live",
			automations: [...AUTOMATIONS],
		});
	});

	it("recognizes --replay", () => {
		expect(parseArgs(["--replay"]).mode).toBe("replay");
	});

	it("recognizes --record", () => {
		expect(parseArgs(["--record"]).mode).toBe("record");
	});

	it("limits to one automation with --automation <name>", () => {
		expect(
			parseArgs(["--automation", "invoice-extraction"]).automations,
		).toEqual(["invoice-extraction"]);
	});

	it("combines --replay with --automation in either order", () => {
		expect(parseArgs(["--automation", "lead-intake", "--replay"])).toEqual({
			mode: "replay",
			automations: ["lead-intake"],
		});
		expect(parseArgs(["--replay", "--automation", "lead-intake"])).toEqual({
			mode: "replay",
			automations: ["lead-intake"],
		});
	});

	it("throws a clear error for an unknown automation name", () => {
		expect(() => parseArgs(["--automation", "not-a-thing"])).toThrow(
			/Unknown automation "not-a-thing"/,
		);
	});

	it("throws a clear error for an unrecognized flag", () => {
		expect(() => parseArgs(["--bogus"])).toThrow(/Unknown argument/);
	});
});

describe("loadCases", () => {
	it("loads all 34 real dataset cases for each automation", async () => {
		const invoiceCases = await loadCases("invoice-extraction");
		const leadCases = await loadCases("lead-intake");

		expect(invoiceCases.length).toBe(34);
		expect(leadCases.length).toBe(34);
		expect(invoiceCases[0]).toHaveProperty("id");
		expect(invoiceCases[0]).toHaveProperty("input");
		expect(invoiceCases[0]).toHaveProperty("expected");
	});
});

describe("runCase", () => {
	it("runs invoice-extraction and returns an ok result with a score", async () => {
		const client = stubClient(() => ({
			json: VALID_INVOICE_JSON,
			model: "synthetic",
		}));

		const result = await runCase(client, "invoice-extraction", {
			id: "inv-001",
			input: "invoice text",
			expected: { vendor: "Acme Corp", total: 22 },
		});

		expect(result.status).toBe("ok");
		expect(result.score?.allCorrect).toBe(true);
	});

	it("runs lead-intake and returns an ok result with a score", async () => {
		const client = stubClient(() => ({
			json: VALID_LEAD_JSON,
			model: "synthetic",
		}));

		const result = await runCase(client, "lead-intake", {
			id: "lead-001",
			input: "lead text",
			expected: { name: "Maria Lopez", service: "ai_integration" },
		});

		expect(result.status).toBe("ok");
		expect(result.score?.allCorrect).toBe(true);
	});

	it("returns an error result (not a throw) when the client rejects", async () => {
		const client = stubClient(() => {
			throw new Error("No fixture for invoice-extraction/inv-999");
		});

		const result = await runCase(client, "invoice-extraction", {
			id: "inv-999",
			input: "invoice text",
			expected: { vendor: "Acme Corp" },
		});

		expect(result.status).toBe("error");
		expect(result.errorMessage).toMatch(/No fixture/);
		expect(result.score).toBeUndefined();
	});

	it("returns an error result when the model output fails schema validation", async () => {
		const client = stubClient(() => ({
			json: { vendor: "Acme Corp" }, // missing required fields
			model: "synthetic",
		}));

		const result = await runCase(client, "invoice-extraction", {
			id: "inv-998",
			input: "invoice text",
			expected: { vendor: "Acme Corp" },
		});

		expect(result.status).toBe("error");
		expect(result.errorMessage).toMatch(/schema validation/);
	});

	it("uses <automation>/<caseId> as the cacheKey", async () => {
		let seenCacheKey: string | undefined;
		const client = stubClient((req) => {
			seenCacheKey = req.cacheKey;
			return { json: VALID_INVOICE_JSON, model: "synthetic" };
		});

		await runCase(client, "invoice-extraction", {
			id: "inv-042",
			input: "invoice text",
			expected: {},
		});

		expect(seenCacheKey).toBe("invoice-extraction/inv-042");
	});
});
