import type { ZodError } from "zod";

/**
 * Thrown when a model response for an automation fails Zod validation
 * against its output schema. Carries enough context (automation name,
 * cacheKey, and the underlying Zod issues) for the eval harness and callers
 * to diagnose which case failed and why.
 */
export class AutomationOutputError extends Error {
	readonly automation: string;
	readonly cacheKey: string;
	readonly issues: ZodError["issues"];

	constructor(automation: string, cacheKey: string, error: ZodError) {
		super(
			`${automation}: model output failed schema validation (cacheKey "${cacheKey}"): ${error.message}`,
		);
		this.name = "AutomationOutputError";
		this.automation = automation;
		this.cacheKey = cacheKey;
		this.issues = error.issues;
	}
}
