# Fixtures

**Every file in this directory is synthetic test data.** None of it is a
recording of a real Anthropic API response — that's why every fixture's
`model` field is the literal string `"synthetic"` rather than a real model
id (compare to a genuinely recorded fixture, which would carry whatever
`response.model` the API returned, e.g. `claude-haiku-4-5`). These fixtures
exist so `pnpm eval --replay` can exercise the harness's scoring and
reporting deterministically and offline, without spending API credits or
depending on model behavior on every CI run.

Each fixture lives at `fixtures/<automation>/<caseId>.json` and has the
shape `ReplayClient` expects:

```json
{ "model": "synthetic", "json": { ... full schema-valid automation output ... } }
```

## How they were generated

`scripts/generate-fixtures.ts` builds each fixture from the matching
dataset case's `expected` label in `datasets/<automation>/cases.jsonl`:

- **invoice-extraction**: `expected` is already shaped exactly like the
  automation's full output schema, so the fixture is a direct clone of it.
- **lead-intake**: `expected` omits `summary` (it's generative, free text,
  and deliberately unscored — see `datasets/README.md`). The script
  synthesizes a plausible `summary` sentence from the other fields so the
  fixture is schema-valid; that sentence is never compared against
  anything by the harness.

Regenerate with `npx tsx scripts/generate-fixtures.ts` from the repo root.
Regenerating is destructive to any hand edits — re-apply the deliberate
errors below (or edit the script's `DELIBERATE_ERRORS` table) if you do.
`pnpm eval --record` is also destructive: it overwrites every fixture with
real API recordings, erasing the five deliberate errors documented below.

## Deliberate errors

For most cases, the fixture matches `expected` exactly on every scored
field, so `pnpm eval --replay` reports 100% for them. Five cases across the
two automations were **deliberately mutated** to a wrong-but-schema-valid
value, so the replay report demonstrably shows the harness catching real
mismatches instead of reporting a suspicious blanket 100%.

| Fixture | Field | Expected | Fixture (wrong) value | Why |
|---|---|---|---|---|
| `invoice-extraction/inv-006.json` | `vendor` | `Taller Gráfico Mendoza` | `Taller Grafico Mendoza` | Dropped the accent on "Gráfico" — a plausible OCR/transcription slip that's a genuine string mismatch, not just whitespace/casing. |
| `invoice-extraction/inv-014.json` | `total` | `129` | `131` | Arithmetic slip: subtotal (120) + tax (9) should be 129, fixture says 131. |
| `invoice-extraction/inv-025.json` | `currency` | `EUR` | `USD` | Wrong currency code entirely — the invoice is in euros, fixture claims dollars. |
| `lead-intake/lead-005.json` | `urgency` | `high` | `medium` | Misjudged urgency: the message states a hard 10-day deadline, which should read as high, not medium. |
| `lead-intake/lead-013.json` | `service` | `automation` | `other` | Misclassified service: the message is squarely about automating manual order processing, not a vague "other" request. |

No other fields in these five fixtures were changed — only the field
listed above differs from `expected`. Every other fixture in both
directories matches `expected` exactly on every scored field.
