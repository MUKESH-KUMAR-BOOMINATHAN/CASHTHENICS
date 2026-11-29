# Privacy and memory

Target requirements for future releases. Update the actual privacy page before collecting new data.

## Independent choices

Separate chat history, explicit memory, confirmed records, activity summaries, analytics and notifications. Explain provider processing before chat. Declining optional context must not disable core features. Never bundle future data sources into general consent.

| Data | Proposed pilot default | Controls |
| --- | --- | --- |
| Chat | 30-day rolling history, explained before use | Delete conversation |
| Durable memory | Off until fact explicitly approved | View, edit, forget, stop new memories |
| Confirmed money/habits | Retained until deleted by user/account deletion | Domain edit/delete/export |
| Raw activity events | Local aggregation only | Disconnect |
| Activity summaries | Cloud off; 30 days when enabled | Delete, stop sync, disable AI use |
| Analytics | Operational aggregates without chat bodies | Separate research consent |

These are proposals, not current guarantees. Final retention, provider behavior and backup expiry must be chosen and disclosed before the pilot.

## Memory rules

Store explicitly approved facts/preferences with timestamps and provenance. Never store an inference as a known fact. Clarify contradictions. Forgetting must remove retrieval indexes/caches as well as primary records. Memory is context, not authority to override system controls.

## Deletion and export

Deleting a conversation removes messages and pending proposals; explain separately that confirmed financial records remain. Account deletion covers all new tables, retrieval indexes, tokens and pending jobs. Prevent stale device sync from resurrecting data. Define backup expiry and restore-time deletion safeguards before launch. Export readable timestamps, timezones, sources, preferences and owned records, excluding credentials/secrets.

## Security

Authorize every object/tool call against the authenticated account. Keep keys server-side, use TLS, redact logs, limit requests and provider spend. Test cross-account retrieval and prompt injection. Scope offline storage per account before the pilot. Verify actual provider retention settings rather than promising unverified zero retention.
