# Datasets

Synthetic, hand-authored evaluation cases for the two automations. Every case
is a single line of JSON in `cases.jsonl`:

```json
{ "id": "inv-001", "input": "...raw invoice text...", "expected": { ... } }
```

- `id` — lowercase kebab-case (`^[a-z0-9-]+$`), unique within the file. It
  doubles as the replay fixture filename (`fixtures/<automation>/<id>.json`).
- `input` — the raw text handed to the automation, written to read like a
  real invoice or inbound lead message (no lorem ipsum, no templated
  repetition, no real people/companies — all names and companies below are
  fictional).
- `expected` — the ground-truth label, shaped like the automation's Zod
  output schema. Labels are **known by construction**: every case was
  authored with its answer decided first, then the input text was written to
  encode that answer unambiguously (using the conventions below where a
  field isn't stated outright). Nothing here is a real model output.

Both files have 34 cases (minimum required: 30+).

## Normalization the labels assume

Per the harness's scoring rules, `expected` values are already in normalized
form:

- Numbers: plain JSON numbers, rounded to 2 decimals.
- Dates: ISO 8601, `YYYY-MM-DD`.
- Currency: uppercase ISO 4217 code (`ARS`, `USD`, `EUR`).

## Lead-intake: `summary` is omitted from `expected`

`summary` is generative free text (the schema asks for "a couple of plain
sentences"), so there's no single correct string to match against. It is
**deliberately left out of every `expected` object** in
`lead-intake/cases.jsonl`. The scorer (harness) only scores fields present in
`expected` — `summary` goes unmeasured until a rubric-based judge is added.

## Invoice-extraction: conventions used for "missing field" cases

The automation prompt says to "fill every field... use the line items to
check that subtotal, tax, and total are consistent," but doesn't spell out
every derivation rule. Where a case's source document omits a field, the
label was derived using one of these conventions:

| Situation on the document | Convention used for `expected` |
|---|---|
| "IVA incluido" / prices stated as tax-inclusive with no separate tax line | `tax: 0`, `total == subtotal` |
| Explicit tax exemption stated (e.g. "servicio de exportación", "exento de IVA") | `tax: 0` |
| Subtotal and total both printed, but no itemized tax line | `tax = total - subtotal` |
| Line item has no printed quantity | `qty: 1` |
| Line items printed but no "Subtotal" line | `subtotal` = sum of line item `amount`s |
| Subtotal and tax printed but no "Total" line | `total = subtotal + tax` |
| Only a single "Total" line with no breakdown at all | `subtotal == total`, `tax: 0` |

These are the most reasonable conventions given the prompt's instructions,
authored here rather than by editing the automation prompt (out of scope for
this task).

## Distribution

Each dataset is grouped below by primary edge-case category. Several cases
also carry secondary traits (e.g. a "noise" case may also mix ARS pricing),
counted here under their dominant category.

### `invoice-extraction/cases.jsonl` (34 cases)

| Category | Count | Cases |
|---|---|---|
| Baseline (clean, single language/currency) | 5 | inv-001..005 |
| Missing field (derivable by convention) | 6 | inv-006..011 |
| Mixed currency focus (ARS/USD/EUR, formatting) | 3 | inv-012..014 |
| Typos (labels, months, currency codes) | 5 | inv-015..019 |
| Ambiguous dates (numeric DD/MM vs MM/DD, es/en month names, 2-digit years) | 6 | inv-020..025 |
| Multi-language / code-switching (ES+EN in one document) | 4 | inv-026..029 |
| Irrelevant noise text (boilerplate, disclaimers, forwarded headers, unrelated numbers) | 5 | inv-030..034 |

Currency coverage across all 34 cases: USD 19, ARS 12, EUR 3.

### `lead-intake/cases.jsonl` (34 cases)

| Category | Count | Cases |
|---|---|---|
| Baseline (clean, unambiguous) | 6 | lead-001..006 |
| Missing field (`company: null`, no org mentioned) | 6 | lead-007..012 |
| Typos / casual, ungrammatical text | 5 | lead-013..017 |
| Multi-language / code-switching (ES+EN in one message) | 5 | lead-018..022 |
| Irrelevant noise text (signatures, forwarded threads, footers, scheduling links) | 5 | lead-023..027 |
| Borderline urgency (genuinely ambiguous low/medium or medium/high) | 7 | lead-028..034 |

Language coverage: `es` 17, `en` 17. Service coverage: `fullstack` 12,
`automation` 11, `ai_integration` 8, `other` 3. Urgency coverage: `medium` 12,
`high` 11, `low` 11. `company: null` appears in 13 of the 34 cases.
