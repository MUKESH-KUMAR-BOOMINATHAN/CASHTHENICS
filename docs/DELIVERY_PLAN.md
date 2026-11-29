# Delivery and release gates

No calendar dates are promised. Estimate milestones after technical spikes; complete each gate before expanding scope.

| Milestone | Implementation | Exit evidence |
| --- | --- | --- |
| V2.1 | Account-scoped offline queues, visible rejected drafts, migrations, browser tests, staging and restore rehearsal | Clean setup/CI, two-account checks, migration and recovery results |
| V3 | Reusable domain mutation service, chat/proposal tables, provider adapter, validator, confirmation, chat UI | One-message/one-expense slice, then batches/habits; parser and retry gates pass |
| V3.1 | Optional mood/journal schemas, tone preferences, consented memory | View/edit/forget tests, user feedback on feeling heard |
| V4 | Read-only tools over verified records, traceable weekly reflection | Answers reconcile with backend totals and disclose coverage |
| V4.1 | Android native/auth spike, usage permission, local summaries and optional sync | Device/permission/privacy gates in DIGITAL_WELLBEING.md |
| V5 | Opt-in check-ins, quiet hours, scheduling, deduplication and cancellation | Consent rechecked at delivery, timezone and deletion tests |
| V6 | Demand-led language, voice, iOS and messaging-channel experiments | Separate scoped briefs, feasibility and permission checks |

V3 first slice: one message becomes one confirmed expense and updates the existing budget. Add multiple records and habit mapping only after this is reliable. Billing, unrestricted agents, automatic financial actions and clinical coaching remain outside scope.

## Every release

Record requirements/non-goals, reviewed migration/recovery approach, tests/evaluations, privacy copy, accessibility/mobile checks, pilot feedback, limitations, release notes, deployment identifier and monitoring owner. Use feature flags for new provider/native functionality and retain manual entry when unavailable. Do not mark release gates complete based on documentation alone.
