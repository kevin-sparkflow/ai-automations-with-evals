import { describe, expect, it } from "vitest";
import { leadIntakeJsonSchema } from "../../../src/automations/lead-intake/schema.js";

describe("leadIntakeJsonSchema", () => {
	it("forbids additional properties and requires every field, including nullable company", () => {
		expect(leadIntakeJsonSchema.additionalProperties).toBe(false);
		expect(leadIntakeJsonSchema.required).toEqual([
			"name",
			"company",
			"service",
			"urgency",
			"summary",
			"language",
		]);
	});

	it("represents nullable company as a string-or-null type", () => {
		const properties = leadIntakeJsonSchema.properties as Record<
			string,
			Record<string, unknown>
		>;

		expect(properties.company.anyOf).toEqual([
			{ type: "string" },
			{ type: "null" },
		]);
	});

	it("uses fixed enums for service, urgency, and language", () => {
		const properties = leadIntakeJsonSchema.properties as Record<
			string,
			Record<string, unknown>
		>;

		expect(properties.service.enum).toEqual([
			"fullstack",
			"ai_integration",
			"automation",
			"other",
		]);
		expect(properties.urgency.enum).toEqual(["low", "medium", "high"]);
		expect(properties.language.enum).toEqual(["es", "en"]);
	});

	it("does not apply numeric or string length constraints", () => {
		const raw = JSON.stringify(leadIntakeJsonSchema);

		expect(raw).not.toMatch(/"minimum"|"maximum"|"minLength"|"maxLength"/);
	});

	it("does not include a $schema dialect key (unsupported by Anthropic structured outputs)", () => {
		expect(leadIntakeJsonSchema.$schema).toBeUndefined();
		expect(Object.hasOwn(leadIntakeJsonSchema, "$schema")).toBe(false);
	});
});
