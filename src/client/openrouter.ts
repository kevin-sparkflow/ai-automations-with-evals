import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
	CompletionRequest,
	CompletionResponse,
	LlmClient,
} from "./types.js";

export const DEFAULT_FREE_MODEL = "nvidia/nemotron-3-super-120b-a12b:free";
const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

interface RecordedResponse {
	fingerprint: string;
	requestedModel: string;
	cacheKey: string;
	recordedAt: string;
	id?: string;
	model?: string;
	provider?: string;
	errorCode?: number;
	usage?: { cost?: number; prompt_tokens?: number; completion_tokens?: number };
	choices?: Array<{
		finish_reason?: string;
		message?: { content?: string | null; refusal?: string | null };
	}>;
}

export interface OpenRouterOptions {
	apiKey: string;
	model?: string;
	cacheDir?: string;
	maxRequests?: number;
	intervalMs?: number;
	fetcher?: typeof fetch;
}

/** A separate free-only client. It never falls back to Anthropic or paid models.
 * Completed responses, including invalid output, are retained before validation.
 * Resuming the same request does not silently resample a failed model answer.
 */
export class OpenRouterClient implements LlmClient {
	readonly model: string;
	requests = 0;
	cacheHits = 0;
	pausedReason: string | undefined;
	lastRequestPending = false;
	responsesWithoutCost = 0;
	responsesWithoutAnswer = 0;
	readonly observedModels = new Set<string>();
	readonly observedProviders = new Set<string>();
	reportedCost = 0;
	private readonly fetcher: typeof fetch;
	private readonly cacheDir: string;
	private readonly maxRequests: number;
	private readonly intervalMs: number;
	private nextRequestAt = 0;

	constructor(private readonly options: OpenRouterOptions) {
		this.model = options.model ?? DEFAULT_FREE_MODEL;
		if (!/^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*:free$/i.test(this.model))
			throw new Error(
				"A specific :free model is required; paid models and random routers are refused",
			);
		if (!options.apiKey.trim())
			throw new Error("OPENROUTER_API_KEY is required");
		this.maxRequests = options.maxRequests ?? 40;
		if (
			!Number.isInteger(this.maxRequests) ||
			this.maxRequests < 0 ||
			this.maxRequests > 50
		)
			throw new Error("Request cap must be an integer from 0 to 50");
		this.intervalMs = options.intervalMs ?? 3200;
		this.fetcher = options.fetcher ?? fetch;
		this.cacheDir = options.cacheDir ?? ".eval-cache/openrouter";
	}

	private pause(reason: string): never {
		this.pausedReason = reason;
		this.lastRequestPending = true;
		throw new Error(reason);
	}

	async complete(req: CompletionRequest): Promise<CompletionResponse> {
		this.lastRequestPending = false;
		const body = {
			model: this.model,
			messages: [
				{ role: "system", content: req.system },
				{ role: "user", content: req.user },
			],
			temperature: 0,
			max_tokens: 4096,
			reasoning: { enabled: false },
			response_format: {
				type: "json_schema",
				json_schema: { name: req.schemaName, strict: true, schema: req.schema },
			},
			provider: {
				allow_fallbacks: false,
				require_parameters: true,
				max_price: { prompt: 0, completion: 0, request: 0, image: 0 },
			},
			stream: false,
		};
		const fingerprint = createHash("sha256")
			.update(JSON.stringify({ body, cacheKey: req.cacheKey }))
			.digest("hex");
		const destination = path.join(this.cacheDir, `${fingerprint}.json`);
		let record: RecordedResponse | undefined;
		try {
			record = JSON.parse(
				await readFile(destination, "utf8"),
			) as RecordedResponse;
			if (
				record.fingerprint !== fingerprint ||
				record.requestedModel !== this.model
			)
				throw new Error("Cached request identity mismatch");
			this.cacheHits++;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
		}
		const fromCache = record !== undefined;
		if (!record) {
			if (this.pausedReason) this.pause(this.pausedReason);
			if (this.requests >= this.maxRequests)
				this.pause(
					"Local request cap reached; resume later using the saved responses",
				);
			await new Promise((resolve) =>
				setTimeout(resolve, Math.max(0, this.nextRequestAt - Date.now())),
			);
			this.requests++;
			this.nextRequestAt = Date.now() + this.intervalMs;
			let response: Response;
			try {
				response = await this.fetcher(ENDPOINT, {
					method: "POST",
					redirect: "error",
					headers: {
						Authorization: `Bearer ${this.options.apiKey}`,
						"Content-Type": "application/json",
					},
					body: JSON.stringify(body),
					signal: AbortSignal.timeout(90_000),
				});
			} catch {
				this.pause(
					"OpenRouter network request failed or timed out; no automatic retry",
				);
			}
			// Do not echo upstream errors: they can contain account identifiers or request content.
			if (!response.ok)
				this.pause(
					`OpenRouter HTTP ${response.status}; no retry or paid fallback`,
				);
			let result: RecordedResponse & { error?: { code?: unknown } };
			try {
				result = (await response.json()) as typeof result;
			} catch {
				this.pause(
					"OpenRouter returned an unreadable response; no automatic retry",
				);
			}
			record = {
				fingerprint,
				requestedModel: this.model,
				cacheKey: req.cacheKey,
				recordedAt: new Date().toISOString(),
				id: result.id,
				model: result.model,
				provider: result.provider,
				errorCode:
					typeof result.error?.code === "number"
						? result.error.code
						: undefined,
				usage: result.usage,
				choices: result.choices,
			};
			await mkdir(this.cacheDir, { recursive: true });
			await writeFile(destination, `${JSON.stringify(record, null, 2)}\n`, {
				encoding: "utf8",
				flag: "wx",
			});
		}
		if (record.model) this.observedModels.add(record.model);
		if (record.provider) this.observedProviders.add(record.provider);
		if (typeof record.usage?.cost !== "number") this.responsesWithoutCost++;
		this.reportedCost += record.usage?.cost ?? 0;
		if ((record.usage?.cost ?? 0) > 0)
			this.pause("Unexpected nonzero reported cost; evaluation halted");
		const choice = record.choices?.[0];
		if (!choice || !record.model || record.errorCode !== undefined) {
			this.responsesWithoutAnswer++;
			const reason = `Recorded provider response has no model answer (error code: ${record.errorCode ?? "not retained"})`;
			// Previously recorded failures stay failures, but do not prevent
			// evaluating untouched cases on an explicitly resumed run.
			if (!fromCache)
				this.pausedReason = `${reason}; inspect before issuing more requests`;
			throw new Error(reason);
		}
		if (
			!record.model ||
			!choice?.message?.content ||
			choice.message.refusal ||
			choice.finish_reason !== "stop"
		)
			throw new Error(
				`Recorded model response was incomplete or refused (finish: ${choice?.finish_reason ?? "missing"})`,
			);
		try {
			return { model: record.model, json: JSON.parse(choice.message.content) };
		} catch {
			throw new Error("Recorded model response was not valid JSON");
		}
	}
}
