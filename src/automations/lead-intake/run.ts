import type { LlmClient } from "../../client/types.js";
import { defaultCacheKey } from "../default-cache-key.js";
import { AutomationOutputError } from "../errors.js";
import { buildSystemPrompt, buildUserPrompt } from "./prompt.js";
import {
	type LeadIntake,
	LeadIntakeSchema,
	leadIntakeJsonSchema,
} from "./schema.js";

const AUTOMATION = "lead-intake";

export interface RunLeadIntakeOptions {
	cacheKey?: string;
}

export async function runLeadIntake(
	client: LlmClient,
	text: string,
	opts: RunLeadIntakeOptions = {},
): Promise<LeadIntake> {
	const cacheKey = opts.cacheKey ?? defaultCacheKey(AUTOMATION, text);

	const response = await client.complete({
		system: buildSystemPrompt(),
		user: buildUserPrompt(text),
		schemaName: "LeadIntake",
		schema: leadIntakeJsonSchema,
		cacheKey,
	});

	const parsed = LeadIntakeSchema.safeParse(response.json);
	if (!parsed.success) {
		throw new AutomationOutputError(AUTOMATION, cacheKey, parsed.error);
	}

	return parsed.data;
}
