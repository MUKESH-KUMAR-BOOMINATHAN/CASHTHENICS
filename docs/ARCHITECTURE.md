# Architecture and proposed contracts

## Current foundation

React/Vite PWA calls FastAPI under /api. SQLAlchemy supports SQLite locally and PostgreSQL deployment configuration. Backend domain services own money and habit calculations. The root README explains setup; generated API documentation defines current endpoints.

## Planned processing

Client -> authenticated chat endpoint -> bounded context builder -> provider adapter -> structured validator -> editable proposal -> confirmation transaction -> domain services -> refreshed views.

Separate conversational text from executable actions. Model output is untrusted. Allowlist domain operations; never trust model-supplied identity, SQL, URLs or arbitrary tool names. Provider keys stay on the server. The adapter needs timeouts, limits and usage accounting. Provider/model selection remains pending evaluation.

## Proposed entities

| Entity | Fields and constraints |
| --- | --- |
| Conversation | id, user_id, retention choice, created_at |
| Message | id, user_id, conversation_id, client_message_id, role, text, timestamp; unique user/submission key |
| RecordProposal | id, user_id, source message, revision, schema_version, actions, status, expiry |
| ConfirmedAction | unique user/proposal/revision key, saved record references |
| Memory | user_id, type, value, consent timestamp, source reference, updated_at |
| ActivitySummary | user_id, device_id, local_date, timezone, interval bounds, metrics, source/version, synced_at |
| ConsentPreference | user_id, purpose, state, policy version, changed_at |

Introduce migrations before new tables. Enforce ownership on every query and relationship. Chat deletion removes source text while preserving confirmed domain records as explained to users; account deletion covers both. Do not retain deleted text inside provenance payloads.

## Proposed API semantics

POST /api/chat/messages accepts text, client_message_id, optional conversation_id and timestamp. Server records receipt time and validates client time. Return message ID, response status, conversation text and proposals. Same key/payload returns the existing result; key reuse with different content returns 409.

PATCH /api/chat/proposals/{id} requires expected_revision; stale edits return 409. POST /api/chat/proposals/{id}/confirm requires expected_revision and confirmation key. Validate ownership, expiry and domain constraints, then atomically save selected actions and the receipt. A batch is all-or-nothing; changing selected actions creates a new revision. Repeated confirmation returns existing saved IDs.

Conversation GET/DELETE, memory CRUD, consent controls and activity upsert are proposed routes. Exact schemas and examples must be added to OpenAPI with implementation; none are claimed to exist now.

## Failures

Use 401 for auth, 404 for unavailable/not-owned resources, 409 for conflicts, 422 for validation, 429 for limits, and 503 for temporary provider failure. Return a safe message, stable error code, retryable flag and request ID. Never leak prompts, tokens or other users' records. Provider failure cannot create records. After an uncertain network response, retry confirmation with the same key.

## Native boundary

Evaluate a native shell with a small Android usage module while reusing React. Validate cookies/authentication because the current app assumes one origin. Restrict native bridge access to trusted application content. A PWA or store wrapper alone does not grant OS usage access.
