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

export const leadIntakeJsonSchema = z.toJSONSchema(LeadIntakeSchema) as Record<
	string,
	unknown
>;
