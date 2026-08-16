import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { resolveFixturePath } from "./cache-key.js";
import type {
	CompletionRequest,
	CompletionResponse,
	LlmClient,
} from "./types.js";

const DEFAULT_MODEL = "claude-haiku-4-5";

interface AnthropicContentBlock {
	type: string;
	text?: string;
}

interface AnthropicMessageResponse {
	model: string;
	content: AnthropicContentBlock[];
}

/**
 * Minimal shape of the Anthropic SDK's messages resource that AnthropicClient
 * depends on, so tests can inject a stub with no network access.
 */
export interface MinimalAnthropicSDK {
	messages: {
		create(params: Record<string, unknown>): Promise<AnthropicMessageResponse>;
	};
}

/**
 * Live LlmClient backed by the Anthropic API. Activates via ANTHROPIC_API_KEY
 * alone. When EVAL_RECORD=1, writes a fixture after each call so future runs
 * can replay it offline via ReplayClient.
 */
export class AnthropicClient implements LlmClient {
	private readonly client: MinimalAnthropicSDK;
	private readonly model: string;
	private readonly fixturesRoot: string;

	constructor(sdk?: MinimalAnthropicSDK, fixturesRoot = "fixtures/") {
		this.client = sdk ?? (new Anthropic() as unknown as MinimalAnthropicSDK);
		this.model = process.env.EVAL_MODEL ?? DEFAULT_MODEL;
		this.fixturesRoot = fixturesRoot;
	}

	async complete(req: CompletionRequest): Promise<CompletionResponse> {
		const response = await this.client.messages.create({
			model: this.model,
			max_tokens: 2048,
			system: req.system,
			messages: [{ role: "user", content: req.user }],
			output_config: { format: { type: "json_schema", schema: req.schema } },
		});

		const textBlock = response.content.find(
			(block): block is AnthropicContentBlock & { text: string } =>
				block.type === "text" && typeof block.text === "string",
		);
		if (!textBlock) {
			throw new Error("Anthropic response contained no text content block");
		}

		const json = JSON.parse(textBlock.text);

		if (process.env.EVAL_RECORD === "1") {
			await this.recordFixture(req.cacheKey, response.model, json);
		}

		return { json, model: response.model };
	}

	private async recordFixture(
		cacheKey: string,
		model: string,
		json: unknown,
	): Promise<void> {
		const fixturePath = resolveFixturePath(this.fixturesRoot, cacheKey);
		await mkdir(path.dirname(fixturePath), { recursive: true });
		await writeFile(
			fixturePath,
			`${JSON.stringify({ model, json }, null, "\t")}\n`,
			"utf8",
		);
	}
}
