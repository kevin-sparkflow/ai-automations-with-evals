import { describe, expect, it } from "vitest";
import { AutomationOutputError } from "../../../src/automations/errors.js";
import { runLeadIntake } from "../../../src/automations/lead-intake/run.js";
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
	name: "Maria Lopez",
	company: "Lopez Consulting",
	service: "ai_integration",
	urgency: "high",
	summary: "Wants an AI intake automation built within a month.",
	language: "en",
};

describe("runLeadIntake", () => {
	it("returns the typed result on a valid model response", async () => {
		const client = stubClient(() => ({
			json: VALID_JSON,
			model: "claude-haiku-4-5",
		}));

		const result = await runLeadIntake(client, "Lead message here");

		expect(result).toEqual(VALID_JSON);
	});

	it("accepts a null company", async () => {
		const withNullCompany = { ...VALID_JSON, company: null };
		const client = stubClient(() => ({
			json: withNullCompany,
			model: "claude-haiku-4-5",
		}));

		const result = await runLeadIntake(client, "Solo freelancer inquiry");

		expect(result.company).toBeNull();
	});

	it("throws a typed AutomationOutputError when company is missing instead of explicitly null", async () => {
		const { company, ...withoutCompany } = VALID_JSON;
		const client = stubClient(() => ({
			json: withoutCompany,
			model: "claude-haiku-4-5",
		}));

		const error = await runLeadIntake(client, "Lead message here").catch(
			(e) => e,
		);

		expect(error).toBeInstanceOf(AutomationOutputError);
		expect(error.automation).toBe("lead-intake");
	});

	it("throws a typed AutomationOutputError when service is not one of the fixed enum values", async () => {
		const client = stubClient(() => ({
			json: { ...VALID_JSON, service: "consulting" },
			model: "claude-haiku-4-5",
		}));

		const error = await runLeadIntake(client, "Lead message here").catch(
			(e) => e,
		);

		expect(error).toBeInstanceOf(AutomationOutputError);
		expect(error.cacheKey).toMatch(/^lead-intake\//);
		expect(error.issues.length).toBeGreaterThan(0);
	});

	it("uses an explicit cacheKey from opts when supplied", async () => {
		const client = stubClient(() => ({
			json: VALID_JSON,
			model: "claude-haiku-4-5",
		}));

		await runLeadIntake(client, "Lead message here", {
			cacheKey: "lead-intake/case-7",
		});

		expect(client.lastRequest?.cacheKey).toBe("lead-intake/case-7");
	});
});
