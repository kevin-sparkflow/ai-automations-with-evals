import { createHash } from "node:crypto";

/**
 * Default cacheKey when a run function isn't given one explicitly:
 * `<automation>/<first 16 hex chars of sha256(text)>`. Deterministic per
 * input text, so re-running the same case reuses the same fixture slot.
 * The eval harness overrides this with `<automation>/<caseId>` explicitly.
 */
export function defaultCacheKey(automation: string, text: string): string {
	const hash = createHash("sha256").update(text, "utf8").digest("hex");
	return `${automation}/${hash.slice(0, 16)}`;
}
