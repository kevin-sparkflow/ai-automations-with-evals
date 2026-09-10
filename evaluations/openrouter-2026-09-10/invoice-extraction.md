# OpenRouter recorded evaluation

Requested model: nvidia/nemotron-3-super-120b-a12b:free

Actual models: nvidia/nemotron-3-super-120b-a12b:free

Providers: Nvidia

Dataset coverage: 34/34. Pending: 0. Complete dataset.

First saved responses are reused on resume, including invalid model output. Field accuracy excludes output errors; case accuracy includes them. Results describe this small synthetic dataset, not production accuracy.

# invoice-extraction — recorded OpenRouter

Cases run: 34 (3 errored)
Overall field accuracy: 99.7% (365/366)
Overall case accuracy: 88.2% (30/34)

## Per-field accuracy

| Field | Correct | Total | Accuracy |
|---|---|---|---|
| currency | 31 | 31 | 100.0% |
| date | 30 | 31 | 96.8% |
| line_items[].amount | 45 | 45 | 100.0% |
| line_items[].description | 45 | 45 | 100.0% |
| line_items[].qty | 45 | 45 | 100.0% |
| line_items[].unit_price | 45 | 45 | 100.0% |
| subtotal | 31 | 31 | 100.0% |
| tax | 31 | 31 | 100.0% |
| total | 31 | 31 | 100.0% |
| vendor | 31 | 31 | 100.0% |

## Per-case results

| Case | Result | Failed fields |
|---|---|---|
| inv-001 | PASS |  |
| inv-002 | PASS |  |
| inv-003 | PASS |  |
| inv-004 | ERROR | Recorded provider response has no model answer (error code: not retained) |
| inv-005 | PASS |  |
| inv-006 | ERROR | Recorded provider response has no model answer (error code: not retained) |
| inv-007 | PASS |  |
| inv-008 | ERROR | Recorded model response was incomplete or refused (finish: length) |
| inv-009 | PASS |  |
| inv-010 | PASS |  |
| inv-011 | FAIL | date |
| inv-012 | PASS |  |
| inv-013 | PASS |  |
| inv-014 | PASS |  |
| inv-015 | PASS |  |
| inv-016 | PASS |  |
| inv-017 | PASS |  |
| inv-018 | PASS |  |
| inv-019 | PASS |  |
| inv-020 | PASS |  |
| inv-021 | PASS |  |
| inv-022 | PASS |  |
| inv-023 | PASS |  |
| inv-024 | PASS |  |
| inv-025 | PASS |  |
| inv-026 | PASS |  |
| inv-027 | PASS |  |
| inv-028 | PASS |  |
| inv-029 | PASS |  |
| inv-030 | PASS |  |
| inv-031 | PASS |  |
| inv-032 | PASS |  |
| inv-033 | PASS |  |
| inv-034 | PASS |  |
