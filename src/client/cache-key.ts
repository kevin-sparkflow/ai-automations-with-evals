import path from "node:path";

const CACHE_KEY_PATTERN = /^[a-z0-9_/-]+$/;

/**
 * Validates a cacheKey against the shared allow-list (also blocks ".." path
 * traversal, since "." isn't in the allowed charset) and resolves it to the
 * fixture path under fixturesRoot. Shared by ReplayClient (read) and
 * AnthropicClient (write) so both filesystem paths enforce the same rule.
 */
export function resolveFixturePath(
	fixturesRoot: string,
	cacheKey: string,
): string {
	if (!CACHE_KEY_PATTERN.test(cacheKey)) {
		throw new Error(
			`Invalid cacheKey "${cacheKey}": must match ${CACHE_KEY_PATTERN} (no "..", no path traversal)`,
		);
	}

	return path.join(fixturesRoot, `${cacheKey}.json`);
}
