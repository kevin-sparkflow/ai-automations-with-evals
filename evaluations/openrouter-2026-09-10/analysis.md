# OpenRouter baseline — complete, 2026-09-10

All 68 cases have saved responses. The final two cases completed after an earlier HTTP 429 pause. Requested and returned model: `nvidia/nemotron-3-super-120b-a12b:free`; provider: Nvidia. Temperature 0, maximum 4,096 completion tokens, reasoning disabled, strict JSON schema. Provider routing disallowed fallback and capped every configured price category at zero.

The dataset files match the public repository revision `4fd2881e99a96f73c016ab45cfdd59c10c3993cb`; their documentation explicitly identifies them as synthetic. Prompts, schemas and expected labels were unchanged during this baseline. No bad model answers were deleted or resampled. Reports combine the first saved response for each case across resumed invocations; they do not represent one uninterrupted service session.

| Automation | Coverage | Scorable outputs | Correct fields | Fully correct cases |
| --- | --- | --- | --- | --- |
| Invoices | 34/34 | 31 | 365/366 (99.7%) | 30/34 (88.2%) |
| Leads | 34/34 | 32 | 145/160 (90.6%) | 20/34 (58.8%) |

Field accuracy excludes unscorable errors. Case accuracy includes them. There are no pending cases. These results cover this small synthetic dataset, not production accuracy.

## What failed

- **Provider availability:** `inv-004`, `inv-006`, `lead-002` and `lead-007` returned generation IDs but no model answer. The initial recorder did not retain their provider error code, so the cause is unknown. A generation-metadata lookup for one returned 404. These are counted as unscorable errors, not semantic extraction mistakes. The recorder now retains numeric provider error codes and pauses new work on this response shape.
- **Truncation:** `inv-008` ended with `finish_reason=length`. The answer is retained and treated as an error. Do not quietly rerun this case with a larger output limit and fold it into the same baseline.
- **Date validation gap:** `inv-011` produced `2026-08-08-02` instead of `2026-08-02`. The existing schema describes ISO dates but only validates a string. The field scorer caught it. A subsequent revision should add semantic date validation with invalid-calendar-date tests; this would change validation coverage, not magically improve model accuracy.
- **Service taxonomy and urgency:** several lead messages were assigned different categories or urgency than the hand-authored labels. Examples include website repair classified as `other`, and requests for the coming weeks classified as low urgency. Explicit rubric examples and independently authored holdout cases are more useful next steps than tuning only the observed failures.
- **Identity detail:** `lead-013` shortened `Deshawn Whitfield` to `Deshawn`. `lead-016` added a period to `Distribuidora Godoy Hnos`. The latter is a strict-string mismatch with little likely business impact; label normalization should be a deliberate global rule, not a one-case patch.
- **Mixed-language ambiguity:** `lead-019` was classified as Spanish rather than the label's English. Its input is code-switched, so the application needs a clear policy for dominant language versus opening language. The original label was not changed.

The free-text lead summary is not scored. Neither invoice extraction correctness nor classification scores establish deployment reliability; the provider/output errors are part of the result.

## Cost and resumption

The saved key-usage check, performed before the final two requests, reports $0 total and daily usage. Four provider-error records lacked their own cost metadata; this is tracked separately rather than treated as per-response proof of zero cost. No account identifiers or credentials are included in these artifacts.

The final invocation reused 66 cached records and made two new free-only calls, both reporting zero cost. No cases remain pending. Keep the cache. For an offline report refresh, set `OPENROUTER_MAX_REQUESTS=0`.

The adapter's tests cover free-model restrictions, zero-price request shape, credential exclusion, caching, unchanged failed answers, request caps, incomplete output, provider failures and partial reporting, including cached cases after a pending gap. The full local suite has 112 passing tests, with lint and TypeScript checks passing.
