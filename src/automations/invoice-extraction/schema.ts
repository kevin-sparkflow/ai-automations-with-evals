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

export const invoiceExtractionJsonSchema = z.toJSONSchema(
	InvoiceExtractionSchema,
) as Record<string, unknown>;
