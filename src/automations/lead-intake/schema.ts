import { z } from "zod";

export const LeadIntakeSchema = z.strictObject({
	name: z.string(),
	company: z
		.string()
		.nullable()
		.describe("Company name, or null if none was mentioned."),
	service: z
		.enum(["fullstack", "ai_integration", "automation", "other"])
		.describe("The kind of work the lead is asking about."),
	urgency: z
		.enum(["low", "medium", "high"])
		.describe("How urgent the lead's need appears to be."),
	summary: z
		.string()
		.describe("A couple of plain sentences summarizing the request."),
	language: z
		.enum(["es", "en"])
		.describe("The language the lead's message was written in."),
});

export type LeadIntake = z.infer<typeof LeadIntakeSchema>;

const {
	$schema: _leadIntakeSchemaDialect,
	...leadIntakeJsonSchemaWithoutDialect
} = z.toJSONSchema(LeadIntakeSchema) as Record<string, unknown>;

/**
 * `z.toJSONSchema` prepends a `$schema` dialect key
 * (`https://json-schema.org/draft/2020-12/schema`). Anthropic's documented
 * supported-keyword set for structured outputs doesn't include `$schema`, so
 * it's stripped here before this schema is sent to the API.
 */
export const leadIntakeJsonSchema = leadIntakeJsonSchemaWithoutDialect;
