import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
	CompletionRequest,
	CompletionResponse,
	LlmClient,
} from "./types.js";

const CACHE_KEY_PATTERN = /^[a-z0-9_/-]+$/;

interface Fixture {
	model: string;
	json: unknown;
}

/**
 * Deterministic, offline LlmClient that resolves fixtures recorded from prior
 * live runs. Fixtures live at `<fixturesRoot>/<cacheKey>.json`.
 */
export class ReplayClient implements LlmClient {
	private readonly fixturesRoot: string;

	constructor(fixturesRoot = "fixtures/") {
		this.fixturesRoot = fixturesRoot;
	}

	async complete(req: CompletionRequest): Promise<CompletionResponse> {
		const { cacheKey } = req;

		if (!CACHE_KEY_PATTERN.test(cacheKey)) {
			throw new Error(
				`Invalid cacheKey "${cacheKey}": must match ${CACHE_KEY_PATTERN} (no "..", no path traversal)`,
			);
		}

		const fixturePath = path.join(this.fixturesRoot, `${cacheKey}.json`);

		let raw: string;
		try {
			raw = await readFile(fixturePath, "utf8");
		} catch {
			const automation = cacheKey.split("/")[0];
			throw new Error(
				`No fixture for "${cacheKey}". Record it with: EVAL_RECORD=1 ANTHROPIC_API_KEY=<key> pnpm eval --automation ${automation}`,
			);
		}

		const fixture = JSON.parse(raw) as Fixture;
		return { json: fixture.json, model: fixture.model };
	}
}
