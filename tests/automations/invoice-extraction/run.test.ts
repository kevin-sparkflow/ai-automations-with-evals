import { describe, expect, it } from "vitest";
import { AutomationOutputError } from "../../../src/automations/errors.js";
import { runInvoiceExtraction } from "../../../src/automations/invoice-extraction/run.js";
import type {
	CompletionRequest,
	CompletionResponse,
	LlmClient,
} from "../../../src/client/types.js";

function stubClient(
	respond: (req: CompletionRequest) => CompletionResponse,
): LlmClient & { lastRequest?: CompletionRequest } {
	const client: LlmClient & { lastRequest?: CompletionRequest } = {
		async complete(req) {
			client.lastRequest = req;
			return respond(req);
		},
	};
	return client;
}

const VALID_JSON = {
	vendor: "Acme Corp",
	date: "2026-03-14",
	currency: "USD",
	line_items: [{ description: "Widget", qty: 2, unit_price: 10, amount: 20 }],
	subtotal: 20,
	tax: 2,
	total: 22,
};

describe("runInvoiceExtraction", () => {
	it("returns the typed result on a valid model response", async () => {
		const client = stubClient(() => ({
			json: VALID_JSON,
			model: "claude-haiku-4-5",
		}));

		const result = await runInvoiceExtraction(client, "Invoice text here");

		expect(result).toEqual(VALID_JSON);
	});

	it("builds prompts and passes the schema through to the client", async () => {
		const client = stubClient(() => ({
			json: VALID_JSON,
			model: "claude-haiku-4-5",
		}));

		await runInvoiceExtraction(client, "Factura de ejemplo");

		const req = client.lastRequest;
		if (!req) throw new Error("expected a request to have been made");

		expect(req.schemaName).toBe("InvoiceExtraction");
		expect(req.system.length).toBeGreaterThan(0);
		expect(req.user).toContain("Factura de ejemplo");
		expect((req.schema as Record<string, unknown>).additionalProperties).toBe(
			false,
		);
	});

	it("throws a typed AutomationOutputError when the model output fails schema validation", async () => {
		const client = stubClient(() => ({
			json: { vendor: "Acme Corp" }, // missing required fields
			model: "claude-haiku-4-5",
		}));

		const error = await runInvoiceExtraction(client, "bad invoice").catch(
			(e) => e,
		);

		expect(error).toBeInstanceOf(AutomationOutputError);
		expect(error.automation).toBe("invoice-extraction");
		expect(error.issues.length).toBeGreaterThan(0);
	});

	it("uses a default cacheKey of <automation>/<hash> derived from the input text", async () => {
		const client = stubClient(() => ({
			json: VALID_JSON,
			model: "claude-haiku-4-5",
		}));

		await runInvoiceExtraction(client, "same text");
		const firstKey = client.lastRequest?.cacheKey;
		await runInvoiceExtraction(client, "same text");
		const secondKey = client.lastRequest?.cacheKey;
		await runInvoiceExtraction(client, "different text");
		const thirdKey = client.lastRequest?.cacheKey;

		expect(firstKey).toMatch(/^invoice-extraction\/[0-9a-f]{16}$/);
		expect(firstKey).toBe(secondKey);
		expect(thirdKey).not.toBe(firstKey);
	});

	it("uses an explicit cacheKey from opts when supplied", async () => {
		const client = stubClient(() => ({
			json: VALID_JSON,
			model: "claude-haiku-4-5",
		}));

		await runInvoiceExtraction(client, "Invoice text", {
			cacheKey: "invoice-extraction/case-1",
		});

		expect(client.lastRequest?.cacheKey).toBe("invoice-extraction/case-1");
	});
});
