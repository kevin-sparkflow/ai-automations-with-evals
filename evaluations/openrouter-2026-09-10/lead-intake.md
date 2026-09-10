# OpenRouter recorded evaluation

Requested model: nvidia/nemotron-3-super-120b-a12b:free

Actual models: nvidia/nemotron-3-super-120b-a12b:free

Providers: Nvidia

Dataset coverage: 34/34. Pending: 0. Complete dataset.

First saved responses are reused on resume, including invalid model output. Field accuracy excludes output errors; case accuracy includes them. Results describe this small synthetic dataset, not production accuracy.

# lead-intake — recorded OpenRouter

Cases run: 34 (2 errored)
Overall field accuracy: 90.6% (145/160)
Overall case accuracy: 58.8% (20/34)

## Per-field accuracy

| Field | Correct | Total | Accuracy |
|---|---|---|---|
| company | 31 | 32 | 96.9% |
| language | 31 | 32 | 96.9% |
| name | 31 | 32 | 96.9% |
| service | 27 | 32 | 84.4% |
| urgency | 25 | 32 | 78.1% |

## Per-case results

| Case | Result | Failed fields |
|---|---|---|
| lead-001 | FAIL | urgency |
| lead-002 | ERROR | Recorded provider response has no model answer (error code: not retained) |
| lead-003 | PASS |  |
| lead-004 | PASS |  |
| lead-005 | PASS |  |
| lead-006 | PASS |  |
| lead-007 | ERROR | Recorded provider response has no model answer (error code: not retained) |
| lead-008 | PASS |  |
| lead-009 | FAIL | service |
| lead-010 | PASS |  |
| lead-011 | PASS |  |
| lead-012 | FAIL | service |
| lead-013 | FAIL | name |
| lead-014 | FAIL | service, urgency |
| lead-015 | PASS |  |
| lead-016 | FAIL | company |
| lead-017 | PASS |  |
| lead-018 | PASS |  |
| lead-019 | FAIL | urgency, language |
| lead-020 | PASS |  |
| lead-021 | PASS |  |
| lead-022 | PASS |  |
| lead-023 | PASS |  |
| lead-024 | PASS |  |
| lead-025 | FAIL | urgency |
| lead-026 | FAIL | service |
| lead-027 | PASS |  |
| lead-028 | FAIL | service, urgency |
| lead-029 | PASS |  |
| lead-030 | PASS |  |
| lead-031 | PASS |  |
| lead-032 | FAIL | urgency |
| lead-033 | FAIL | urgency |
| lead-034 | PASS |  |
