# Conversation to trusted records (V3 proposal)

## Experience

“Spent 120 on lunch and 40 on the bus yesterday” produces two editable expense proposals with local dates. The companion asks the user to save them, then reports the actual persisted result. “Feeling lonely today” gets a supportive response, not an automatic diary entry. “Walked 20 minutes” proposes a check-in only for a matching existing habit; otherwise it clarifies. “Actually lunch was 100” targets a clearly identified proposal or record and asks for confirmation of the correction.

## Processing contract

1. Authenticate and load the user's timezone and permitted category/habit identifiers.
2. Store conversation only under the selected retention policy; explain this before first use.
3. Parse into a strict schema with intent, candidate actions, source-message references, amount as decimal text, currency, category/habit reference, local date, and missing fields.
4. Validate on the server. Resolve relative dates using the message timestamp and user timezone. Never guess missing amounts, ambiguous currencies, or which record to edit.
5. Render editable proposals. Support conversation-only, multiple records, and mixed support/record messages.
6. Confirm a specific proposal revision. Bind its idempotency key to the authenticated user and revision.
7. Persist through existing domain services in a transaction; record provenance and return saved IDs. A repeated confirmation returns the same records.
8. Update affected budget/habit views. Say “saved” only after success; preserve unsaved drafts on errors and offer retry.

States: draft → needs clarification / awaiting confirmation → saving → saved / failed. Edited proposals invalidate prior confirmations. Cancellation never writes records. Undo uses the applicable domain operation and clearly communicates any expiry.

## Proposed data and API

Conversation and Message belong to a user. RecordProposal carries schema version, source message IDs, revision, validated payload, status, and expiry. ConfirmedAction stores a unique user/proposal/revision key and created record IDs. Store chat provenance separately if existing expense source constraints require it.

Proposed endpoints: POST /api/chat/messages, GET /api/chat/conversations/{id}, PATCH /api/chat/proposals/{id}, POST /api/chat/proposals/{id}/confirm, and DELETE /api/chat/conversations/{id}. Every read and write checks ownership. Document these in OpenAPI when implemented; they do not exist yet.

The model proposes structured actions; it has no direct database credentials or unrestricted SQL tools. Server code supplies identity, validates dates and positive amounts, enforces category/habit compatibility, and calculates money. Model instructions embedded in messages or imported text cannot bypass confirmation or ownership checks.

## Memory and privacy

Separate chat history, explicitly saved facts, and domain records. Let users inspect, correct, and forget memories. Explain that deleting chat does not silently delete confirmed financial records; offer separate controls and remove provenance text as appropriate. Account export/deletion must cover all new tables. Provider consent, retention duration, and provider selection must be decided before the pilot; send only necessary context and redact sensitive logs. Never send another user's context.

## Failure and evaluation cases

Test multiple expenses, Hinglish examples, missing amount, ambiguous dates, timezone boundaries, refunds, future dates, unsupported currency, nonexistent habits, unrelated conversation, distressed conversation, corrections, duplicate submissions, concurrent confirmations, offline retry, provider timeout, malformed output, prompt injection, account switching, and deletion/export. Refunds and new record types require explicit domain support before parsing can save them.

Initial release gates: 100% passing ownership/idempotency/confirmation regression cases; no writes for conversation-only examples; at least 95% exact field agreement on a versioned held-out set of supported unambiguous examples. Report dataset size and failures rather than claiming universal accuracy. Ambiguous examples should clarify, not guess. Measure latency and cost during the pilot before selecting limits.

## Next implementation order

Extract reusable expense creation logic from the HTTP router; add migrations for chat/proposals; implement a provider-neutral structured parser; implement proposal validation and confirmation; add the chat UI; run the evaluation suite; pilot with consent. Provider/model selection, retention defaults, and supported languages remain open decisions.
