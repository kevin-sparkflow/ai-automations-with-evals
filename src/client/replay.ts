import { readFile } from "node:fs/promises";
import { resolveFixturePath } from "./cache-key.js";
import type {
	CompletionRequest,
	CompletionResponse,
	LlmClient,
} from "./types.js";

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
		const fixturePath = resolveFixturePath(this.fixturesRoot, cacheKey);

		let raw: string;
		try {
			raw = await readFile(fixturePath, "utf8");
		} catch {
			const automation = cacheKey.split("/")[0];
			throw new Error(
				`No fixture for "${cacheKey}" (expected at "${fixturePath}"). Record it with: EVAL_RECORD=1 ANTHROPIC_API_KEY=<key> pnpm eval --automation ${automation}`,
			);
		}

		let fixture: Fixture;
		try {
			fixture = JSON.parse(raw) as Fixture;
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			throw new Error(
				`Corrupt fixture for "${cacheKey}" at "${fixturePath}": invalid JSON (${reason})`,
			);
		}
		return { json: fixture.json, model: fixture.model };
	}
}
