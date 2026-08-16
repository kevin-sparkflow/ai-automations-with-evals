import type { LlmClient } from "../../client/types.js";
import { defaultCacheKey } from "../default-cache-key.js";
import { AutomationOutputError } from "../errors.js";
import { buildSystemPrompt, buildUserPrompt } from "./prompt.js";
import {
	type InvoiceExtraction,
	InvoiceExtractionSchema,
	invoiceExtractionJsonSchema,
} from "./schema.js";

const AUTOMATION = "invoice-extraction";

export interface RunInvoiceExtractionOptions {
	cacheKey?: string;
}

export async function runInvoiceExtraction(
	client: LlmClient,
	text: string,
	opts: RunInvoiceExtractionOptions = {},
): Promise<InvoiceExtraction> {
	const cacheKey = opts.cacheKey ?? defaultCacheKey(AUTOMATION, text);

	const response = await client.complete({
		system: buildSystemPrompt(),
		user: buildUserPrompt(text),
		schemaName: "InvoiceExtraction",
		schema: invoiceExtractionJsonSchema,
		cacheKey,
	});

	const parsed = InvoiceExtractionSchema.safeParse(response.json);
	if (!parsed.success) {
		throw new AutomationOutputError(AUTOMATION, cacheKey, parsed.error);
	}

	return parsed.data;
}
