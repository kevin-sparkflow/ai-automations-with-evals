import { describe, expect, it } from "vitest";
import { invoiceExtractionJsonSchema } from "../../../src/automations/invoice-extraction/schema.js";

describe("invoiceExtractionJsonSchema", () => {
	it("forbids additional properties and requires every field at the top level", () => {
		expect(invoiceExtractionJsonSchema.additionalProperties).toBe(false);
		expect(invoiceExtractionJsonSchema.required).toEqual([
			"vendor",
			"date",
			"currency",
			"line_items",
			"subtotal",
			"tax",
			"total",
		]);
	});

	it("forbids additional properties and requires every field on line items", () => {
		const properties = invoiceExtractionJsonSchema.properties as Record<
			string,
			Record<string, unknown>
		>;
		const lineItems = properties.line_items.items as Record<string, unknown>;

		expect(lineItems.additionalProperties).toBe(false);
		expect(lineItems.required).toEqual([
			"description",
			"qty",
			"unit_price",
			"amount",
		]);
	});

	it("does not apply numeric or string length constraints", () => {
		const raw = JSON.stringify(invoiceExtractionJsonSchema);

		expect(raw).not.toMatch(/"minimum"|"maximum"|"minLength"|"maxLength"/);
	});

	it("does not include a $schema dialect key (unsupported by Anthropic structured outputs)", () => {
		expect(invoiceExtractionJsonSchema.$schema).toBeUndefined();
		expect(Object.hasOwn(invoiceExtractionJsonSchema, "$schema")).toBe(false);
	});
});
