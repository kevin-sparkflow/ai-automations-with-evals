/**
 * System prompt for the invoice-extraction automation. Kept plain and
 * direct: states the task, the bilingual input reality, and the output
 * contract, without shouty emphasis.
 */
export function buildSystemPrompt(): string {
	return [
		"You extract structured data from invoice text into the given JSON schema.",
		"The invoice may be written in Spanish or English, and may mix formats:",
		"es or en month names, DD/MM/YYYY or MM/DD/YYYY dates, and comma or dot",
		"decimal separators. Read the whole document before answering.",
		"Write the date as ISO 8601 (YYYY-MM-DD) and the currency as an ISO 4217",
		"code (e.g. USD, EUR, ARS), inferring both from context when not stated",
		"explicitly. Fill every field in the schema; use the line items to check",
		"that subtotal, tax, and total are consistent with the document.",
	].join(" ");
}

export function buildUserPrompt(text: string): string {
	return `Extract the invoice fields from this document:\n\n${text}`;
}
