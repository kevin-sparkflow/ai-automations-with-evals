/**
 * System prompt for the lead-intake automation. Kept plain and direct:
 * states the task, the bilingual input reality, and the output contract,
 * without shouty emphasis.
 */
export function buildSystemPrompt(): string {
	return [
		"You read an inbound lead message, such as a contact form submission or",
		"email, and extract structured intake data into the given JSON schema.",
		"The message may be written in Spanish or English; set language to",
		"whichever one it's written in. Choose the service and urgency values",
		"from their fixed enums, picking the closest match when the message is",
		"ambiguous. Set company to null when no company or organization is",
		"mentioned, rather than guessing one. Write summary as a couple of plain",
		"sentences capturing what the lead wants and any details that matter.",
	].join(" ");
}

export function buildUserPrompt(text: string): string {
	return `Extract lead intake fields from this message:\n\n${text}`;
}
