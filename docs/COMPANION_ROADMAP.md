# Cashthenics: a companion for everyday survival

## Product intent

Cashthenics should help people living away from home feel heard, manage everyday responsibilities, and find a manageable next step. The web application is the initial delivery channel, not the product identity. Money tracking, habits, and recaps support an ongoing companion experience.

The founder's ambition is that no user feels lonely. Treat this as a design aspiration rather than a guaranteed outcome: listen without judgment, offer useful help, and support real relationships. Success is whether users feel supported and more capable, not how long they spend chatting.

## Current baseline (29 November 2026)

Implemented: accounts, expense tracking, salary-cycle budgets, habits, savings goals, Wrapped, export/deletion, and a PWA. Conversational companionship, message parsing, persistent chat memory, and proactive check-ins are proposed, not shipped. Existing PGPal documents remain historical input; this roadmap governs the new direction.

## Release sequence

See [delivery gates](DELIVERY_PLAN.md) for implementation order. V4.1 adds optional Android digital wellbeing context after the chat and grounded-reflection foundation; [its specification](DIGITAL_WELLBEING.md) defines permission, native integration, data coverage and deletion requirements. iOS activity support remains a separate feasibility investigation.

| Release | User outcome | Scope | Exit evidence |
| --- | --- | --- | --- |
| V2.1: dependable foundation | Trust my records | Reproduce tests, review offline ownership and retry behavior, introduce database migrations, deploy a pilot, verify backup restoration | Passing tests, clean deployment, two-account checks, documented pilot failures |
| V3: talk and record | Say what happened without filling forms | Chat, expense and existing-habit extraction, editable proposals, clarification, explicit save confirmation, undo, conversational acknowledgment | Labeled parsing evaluation, no duplicate saves on retry, isolation tests, observed entry time |
| V3.1: supportive daily companion | Feel listened to even when I have nothing to log | Supportive conversation, user-selected tone, optional mood/journal records, consent-based memory with view/edit/forget controls | User interviews on feeling heard, memory deletion tests, no unsolicited sensitive records |
| V4: help me understand | Ask questions about my own life | Read-only tools over verified records, traceable answers, weekly reflection, cautious descriptions of patterns | Answers reconciled with backend totals, missing-data handling, user-rated usefulness |
| V5: gentle continuity | Receive help when I choose | Opt-in reminders, quiet hours, frequency controls, useful follow-ups and suggestions to connect with people | Notification opt-out tests, timezone tests, feedback on intrusiveness |
| V6: expand access | Use my companion where convenient | Evaluate voice, languages, and messaging integrations after pilot demand | Channel-specific privacy review and evidence of demand |

Do not start every release together. V3's first vertical slice is one message becoming one confirmed expense and updating the existing budget. Mood, diary, notifications, and broad automation follow after that works reliably.

## Companion behavior

- Acknowledge the person before offering a task when a message expresses distress.
- Ask whether they want to talk or take a practical step; do not force every message into a record.
- Be clear that this is an AI companion. Avoid claims of human feelings, exclusive friendship, or guaranteed availability.
- Never guilt users for leaving, missing a streak, or declining a reminder.
- Help users maintain human relationships. For immediate danger, offer appropriate human support; the companion is not an emergency service.
- Financial and health records support practical reflection, not authoritative medical or investment advice.

## Documentation and validation plan

For each release, maintain a dated requirements brief, architecture decision, acceptance checklist, evaluation dataset, test report, pilot feedback, and release notes. Capture actual Codex contributions, available model/effort settings, corrections, and linked commits as work happens. Missing historical evidence remains explicitly unavailable.

Interview 5–10 intended users before finalizing the companion tone. Test conversation-only, record-only, mixed emotional/practical, ambiguous, and correction scenarios. Ask whether users felt heard, whether saves were understandable, and whether they could control memory. Measure confirmed record accuracy, clarification rate, duplicate rate, median entry time, helpfulness, and voluntary return. Do not collect raw chat for analytics by default.

Deployment and real-user testing remain release gates, not claims of completed work. Competition eligibility for an existing prototype must be checked against the organizer's actual rules.
