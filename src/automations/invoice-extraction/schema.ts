import { z } from "zod";

export const LineItemSchema = z.strictObject({
	description: z.string(),
	qty: z.number(),
	unit_price: z.number(),
	amount: z.number(),
});

export const InvoiceExtractionSchema = z.strictObject({
	vendor: z.string(),
	date: z.string().describe("Invoice date in ISO 8601 format (YYYY-MM-DD)."),
	currency: z
		.string()
		.describe("Currency as an ISO 4217 code, e.g. USD, EUR, ARS."),
	line_items: z.array(LineItemSchema),
	subtotal: z.number(),
	tax: z.number(),
	total: z.number(),
});

export type InvoiceExtraction = z.infer<typeof InvoiceExtractionSchema>;

const {
	$schema: _invoiceExtractionSchemaDialect,
	...invoiceExtractionJsonSchemaWithoutDialect
} = z.toJSONSchema(InvoiceExtractionSchema) as Record<string, unknown>;

/**
 * `z.toJSONSchema` prepends a `$schema` dialect key
 * (`https://json-schema.org/draft/2020-12/schema`). Anthropic's documented
 * supported-keyword set for structured outputs doesn't include `$schema`, so
 * it's stripped here before this schema is sent to the API.
 */
export const invoiceExtractionJsonSchema =
	invoiceExtractionJsonSchemaWithoutDialect;
