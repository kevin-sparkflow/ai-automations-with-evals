export interface CompletionRequest {
	system: string;
	user: string;
	schemaName: string;
	schema: Record<string, unknown>;
	cacheKey: string;
}

export interface CompletionResponse {
	json: unknown;
	model: string;
}

export interface LlmClient {
	complete(req: CompletionRequest): Promise<CompletionResponse>;
}
