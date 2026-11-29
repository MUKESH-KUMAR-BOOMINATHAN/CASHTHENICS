# Evaluation and research

## Test matrix

| Area | Cases |
| --- | --- |
| Money/habits | Decimal arithmetic, salary boundaries, timezone/day cutoffs, changed targets |
| Parser | Single/multiple records, missing amount, relative dates, currency, Hinglish, incompatible units |
| Confirmation | No pre-confirm writes, stale revision, expiry, concurrency, retry after lost response |
| Conversation | No unwanted mood records, uncertainty, missing context, provider outage |
| Ownership | Foreign IDs, switched accounts, offline drafts, retrieved context, stale sync after deletion |
| Privacy | Forget/retrieval invalidation, complete export, source deletion, log redaction |
| Activity | Permission states, gaps, midnight, overlap, multiple devices, revocation |
| Notifications | Quiet hours, timezone changes, duplicates, consent revoked before delivery |

## Parser benchmark

Create at least 200 synthetic or consented/redacted labeled examples, including at least 50 held out from prompt tuning and a separate ambiguous/adversarial set. Label actions, exact fields, clarification and no-write expectations. Record model/provider, prompt/schema version, effort if known, latency, cost, date and failures.

Proposed gates: at least 95% exact field agreement on supported unambiguous held-out cases; all ownership/confirmation/idempotency regressions pass; no writes for conversation-only cases. Report sample counts and limitations. Correct clarification is expected for ambiguous inputs; never hide failures by changing the benchmark after evaluation.

## Pilot

Recruit 5–10 consenting intended users. Observe comparable manual and chat tasks without coaching, including correction, offline recovery, declined memory and conversation-only messages. Use synthetic records if users prefer. Never require sensitive disclosures for demos.

Measure median entry time, confirmed-record errors, clarification frequency, failures, voluntary active days and optional helpfulness/feeling-heard ratings. Ask what felt intrusive and whether controls were clear. Self-reported loneliness feedback is exploratory, not proof of clinical benefit or causality.

## Analytics

Proposed events: proposal_shown, proposal_edited, confirmation_succeeded/failed, optional_feedback_submitted, permission_state_changed. Include event version and coarse duration/error codes; no message text, monetary amounts, journal content, memory values or app identities. Choose retention and explain consent before enabling research analytics.

## Result template

Date/commit; scope; device/environment; dataset/prompt/model versions; commands; result counts; failures; limitations; consented feedback; decision and next action. Preserve failed runs and corrections. Future evaluations described here have not run; actual baseline checks are in REPOSITORY_STATUS.md.
