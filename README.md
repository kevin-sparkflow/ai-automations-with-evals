# ai-automations-with-evals

**Two AI automations that ship with the eval suite proving whether they work — not a demo that only had to succeed once, in front of you.**

An AI automation is easy to demo and hard to trust. A well-chosen input makes almost any prompt look production-ready; the gap between "worked in the demo" and "works on the input you didn't try" — the invoice with two currencies, the lead message that's mostly a forwarded email thread — is exactly the part a demo never shows you. Ship without measuring that gap and you find out about it from a customer, not a test suite.

This repo doesn't just build two automations. Each one ships with a hand-labeled dataset and a field-level scoring harness, so "does it work" has an answer that isn't a screenshot.

## The two automations

Both are plain functions: `LlmClient` in, structured JSON out, validated against a Zod schema before anything downstream sees it.

### invoice-extraction

Reads raw invoice text (bilingual ES/EN, mixed date/number formats) and extracts vendor, date, currency, line items, and totals.

Real case from the dataset (`datasets/invoice-extraction/cases.jsonl`, `inv-001`):

```text
Nimbus Cloud Services LLC
1200 Market Street, Suite 400
San Francisco, CA 94103

INVOICE #NCS-20260304

Bill To: Kevin Arian Consulting
Invoice Date: March 3, 2026

Description                          Qty     Unit Price     Amount
Cloud hosting - March 2026            1        $450.00        $450.00
Support retainer                      1        $150.00        $150.00

Subtotal:                                                     $600.00
Tax (8.25%):                                                   $49.50
Total Due:                                                    $649.50

Payment due within 30 days via ACH transfer.
```

```json
{
  "vendor": "Nimbus Cloud Services LLC",
  "date": "2026-03-03",
  "currency": "USD",
  "line_items": [
    { "description": "Cloud hosting - March 2026", "qty": 1, "unit_price": 450, "amount": 450 },
    { "description": "Support retainer", "qty": 1, "unit_price": 150, "amount": 150 }
  ],
  "subtotal": 600,
  "tax": 49.5,
  "total": 649.5
}
```

### lead-intake

Reads an inbound lead message (contact form, forwarded email) and extracts name, company, requested service, urgency, and language.

Real case from the dataset (`datasets/lead-intake/cases.jsonl`, `lead-001`):

```text
Subject: Rebuilding our e-commerce platform

Hi there,

I'm Jordan Ellery, I handle digital ops at Northlake Retail Group. Our current online store is built on an aging platform and we're looking to rebuild it as a proper fullstack application - custom checkout, inventory sync, the works.

We're not in a hard rush, but we'd like to start planning in the next month or so. Could you share your process and availability?

Best,
Jordan
```

```json
{
  "name": "Jordan Ellery",
  "company": "Northlake Retail Group",
  "service": "fullstack",
  "urgency": "medium",
  "language": "en"
}
```

The real schema also produces a `summary` field (free text — "a couple of plain sentences" per the prompt). It's left out here on purpose: see below for why.

## How scoring works

Every dataset case pairs input text with an `expected` label — hand-authored, field by field (labeling conventions are in `datasets/README.md`). The harness (`src/harness/score.ts`) runs the automation, flattens both `expected` and the actual output into leaf field paths — `line_items[0].amount` becomes its own row, and array indices are grouped back for reporting into `line_items[].amount` — then compares each pair after normalizing away formatting noise that isn't a real error:

| Field | Normalization |
|---|---|
| Dates | Parsed and re-emitted as `YYYY-MM-DD`, timezone-safe |
| Numbers | Rounded to 2 decimals |
| Currency codes | Uppercased, trimmed |
| Strings | Trimmed, casefolded, internal whitespace collapsed |

A field counts as correct only if it matches after normalization. If an array's length doesn't match `expected` (a dropped or hallucinated line item), every element under that array scores as incorrect — a length mismatch is a bigger problem than any single field inside it.

**Only fields present in `expected` are ever scored.** That's the deliberate hook that lets `lead-intake`'s `summary` field go unmeasured: it's generative free text with no single correct string to diff against, so every case in `datasets/lead-intake/cases.jsonl` leaves it out of `expected`, and the harness never touches it. It stays unscored until a rubric-based judge exists (see Failure analysis below).

Each run rolls per-case results into two tables: per-field accuracy (correct/total for each field path, across all cases) and per-case pass/fail (a case passes only if every scored field is correct).

## How to run

```bash
pnpm i
pnpm eval --replay
```

That's the whole setup. `--replay` runs both automations against the fixtures checked into `fixtures/` instead of calling the Anthropic API — free, deterministic, and no API key needed.

**What the replay numbers mean.** The fixtures were generated from the datasets' own `expected` labels (`scripts/generate-fixtures.ts`), with five values deliberately mutated wrong (documented in `fixtures/README.md`) so the report demonstrably catches real mismatches instead of rubber-stamping a suspicious 100%. Replay is a harness self-check — proof the scorer, normalizer, and reporter behave correctly — not a measurement of how well any model performs the task. That measurement only comes from a live run; see Accuracy below.

| Command | Client | Needs `ANTHROPIC_API_KEY` | Measures |
|---|---|---|---|
| `pnpm eval --replay` | `ReplayClient`, reads `fixtures/` | No | Harness self-check only |
| `pnpm eval` | `AnthropicClient`, live API | Yes | Real model accuracy |
| `pnpm eval --record` | `AnthropicClient`, live API, also writes fixtures | Yes | Real model accuracy, refreshes fixtures (overwrites the deliberate errors documented in `fixtures/README.md`) |

Add `--automation invoice-extraction` or `--automation lead-intake` to any of these to run one automation instead of both. The model is `claude-haiku-4-5` by default, overridable with `EVAL_MODEL=<model-id>`.

Each run writes a markdown report per automation to `reports/<automation>-<mode>.md` (gitignored, regenerated every run) and prints a one-line summary to stdout.

CI (`.github/workflows/ci.yml`) runs `pnpm lint` (biome) → `pnpm test` (vitest) → `pnpm eval --replay` on every push. Replay only — CI has no API key and shouldn't need one to stay green.

## Free OpenRouter evaluation

Create a local `.env` file (ignored by Git):

```dotenv
OPENROUTER_API_KEY=your-local-key
OPENROUTER_MODEL=nvidia/nemotron-3-super-120b-a12b:free
OPENROUTER_MAX_REQUESTS=40
```

Run `pnpm eval:openrouter` from this repository. It loads `.env` and uses a separate free-only client: a fixed `:free` model, zero maximum prompt/completion/request/image prices, no provider fallback, no automatic retries, and at most 50 new requests per invocation (40 by default). Requests are spaced at least 3.2 seconds apart. Availability and account quotas can still stop a run. [OpenRouter provider price limits](https://openrouter.ai/docs/guides/routing/provider-selection#max-price).

Only the public, fictional dataset inputs and automation prompts/schemas are sent. Expected labels stay in the local scorer. Do not replace these cases with private client material without permission to use that provider.

The runner interleaves invoices and leads and saves responses under ignored `.eval-cache/openrouter/`, keyed by full request configuration and case ID, separate from synthetic `fixtures/`. Saved answers, including malformed/truncated output and recorded provider failures, are not silently resampled. Changing the model or prompt produces a separate cache entry.

Reports live in `reports/openrouter/`. The summary records actual model/provider identities, coverage, pending cases, errors and available cost metadata. Missing usage data is counted separately; it is not proof of zero billed cost. Field accuracy excludes unscorable errors; case accuracy includes them. Exit code 2 means incomplete coverage; 1 means complete coverage with execution/output errors; 0 means all cases were scorable, not that every field was correct. This runner does not apply the replay CLI's accuracy threshold.

Set `OPENROUTER_MAX_REQUESTS=0` to regenerate reports without API calls, then restore a positive cap to resume untouched cases. A fresh provider response without an answer stops new requests for investigation. Saved provider failures remain in later reports. Never delete bad answers to improve a reported score.

The first live baseline completed all 68 synthetic cases on 2026-09-10. Provider failures and output truncation are retained as evidence.

## Accuracy

Use `--min-field-accuracy <0..1>` to fail the CLI when **either automation** falls below a required field accuracy, or scores no fields. Execution/schema errors always fail the run. For example, `pnpm eval --min-field-accuracy 0.95` gates a live evaluation; choose that threshold from the application's requirements, not this example. Without the flag, accuracy is reported without enforcing a threshold.

CI uses `pnpm eval --replay --min-field-accuracy 0.98`, below both deliberate-error fixture baselines. This checks harness regressions only; it makes no claim about model accuracy. Existing exact-count tests also detect changes to the intentional failures.

The first OpenRouter baseline recorded all 68 synthetic cases, resuming after HTTP 429 without resampling failed answers. These are dataset results, not production accuracy claims. Model: `nvidia/nemotron-3-super-120b-a12b:free`, provider: Nvidia. [Reports and failure analysis](evaluations/openrouter-2026-09-10/analysis.md).

The initial prompts and expected labels were kept unchanged. No cases remain pending; provider failures and truncated answers are included in case-level results.

| Automation | Cases | Field accuracy | Case accuracy | Model |
|---|---|---|---|---|
| invoice-extraction | 34/34 | 365/366 (99.7%) | 30/34 (88.2%) | Nemotron 3 Super free |
| lead-intake | 34/34 | 145/160 (90.6%) | 20/34 (58.8%) | Nemotron 3 Super free |

Field denominators exclude three invoice and two lead errors. Four responses contained no model answer; one invoice was truncated. The API key usage endpoint reported $0 total and daily usage before the final two zero-cost responses. This small fictional dataset cannot establish production accuracy. The lead summary field remains unscored.

## Failure analysis

The baseline found a malformed invoice date, lead-service taxonomy disagreements, urgency mismatches, a shortened name, and a punctuation-sensitive company mismatch. Mixed-language input also produced a language disagreement. See the [recorded analysis](evaluations/openrouter-2026-09-10/analysis.md). Future iteration should cover:

- **Where accuracy drops.** Cross-reference the live report's per-case failures against `datasets/README.md`'s distribution table (missing fields, ambiguous dates, typos, code-switching, noise, borderline urgency) — which categories the model actually struggles with, not just the aggregate number.
- **Root cause per failure mode.** For each category with meaningfully lower accuracy: is it a prompt gap (the instructions don't cover the case), a genuinely ambiguous input (two defensible answers), or a labeling error in `expected` (the dataset is hand-authored and can be wrong)?
- **What the field scorer can't see.** `lead-intake`'s `summary` has no automated score yet — the first pass would be a manual read of a sample, ahead of building a rubric-based LLM judge for it.
- **Action taken.** Which failures led to a prompt change (re-verified against the full dataset, not just the cases that failed) versus which were left as known limitations.

## Adding your own automation

1. **Write the automation.** Add `src/automations/<name>/{schema.ts,prompt.ts,run.ts}`, following `invoice-extraction` or `lead-intake` as a template: a `z.strictObject` schema (exported both as the Zod schema and as JSON schema via `z.toJSONSchema`), a system/user prompt pair, and a `run<Name>(client, text, opts)` function that calls `client.complete(...)` and parses the response through the schema.
2. **Register it with the harness.** Add the name to the `AUTOMATIONS` array in `src/harness/run.ts`, and add a branch for it in `runCase`'s dispatch (currently a two-way `automation === "invoice-extraction" ? ... : ...` — a third automation needs that turned into a proper switch, not just a new array entry).
3. **Add a dataset.** Write `datasets/<name>/cases.jsonl` — 30+ hand-labeled cases, one JSON object per line, following the conventions in `datasets/README.md` (label the answer first, then write input text that encodes it unambiguously). Then either hand-write `fixtures/<name>/<caseId>.json` files or extend `scripts/generate-fixtures.ts` (currently hardcoded to the two existing automations) to synthesize them from `expected`, so `pnpm eval --replay --automation <name>` works offline.

## Project structure

```
src/
  client/          # LlmClient seam: AnthropicClient (live), ReplayClient (offline fixtures)
  automations/
    invoice-extraction/
    lead-intake/
  harness/         # score.ts, aggregate.ts, report.ts, run.ts (the pnpm eval CLI)
datasets/          # cases.jsonl + labeling conventions (34 + 34 cases)
fixtures/          # synthetic replay fixtures + the deliberate-error table
scripts/generate-fixtures.ts
tests/             # 87 tests across 12 files
```

**Out of scope, deliberately:** a rubric-based judge for `summary`, a UI, persistence, retries/backoff on the live client. This is the harness those attach to, not a finished product.

---

Built by **[Kevin Arian](https://kevinarian.dev)** — I turn manual processes into software that runs your business. [LinkedIn](https://www.linkedin.com/in/kevin-arian) · kevin.arian3003@gmail.com

MIT licensed.
