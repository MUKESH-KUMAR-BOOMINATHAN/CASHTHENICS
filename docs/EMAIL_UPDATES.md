# Optional email updates

On 28 December 2026, the dev branch added a separate choice for Cashthenics updates and habit challenges via Brevo. The signup box starts unchecked. Accounts with the previous 2026-11-v1 policy and no update history get a seven-day challenge on Home. “No thanks” dismisses the invitation on this device while local storage persists. Everyone can change their choice in Profile. Verification emails work independently.

The existing consents table stores email_updates grants with version v1-signup or v1-app and a grant timestamp. Turning updates off sets revoked_at. A new subscription creates a fresh grant. Account export and deletion cover these rows. No new schema migration is needed. Keep the deployment policy version aligned with 2026-12-v2.

## New Year 2027 campaign

1. Apply [Flyway through V8](../db/README.md) on the target database. V8 stores the dedicated Brevo list ID, draft ID and dispatch timestamps, without recipient data. Deploy the matching app and verify the production URL and action wheel before sending the [email](../backend/app/new_year.html).
2. Set CT_DATABASE_URL on the operator machine to the intended database. Use the existing CT_BREVO_API_KEY with campaign and contact permissions, verified CT_MAIL_FROM, and CT_BREVO_FOLDER_ID for a dedicated Brevo contact folder. Use separate Brevo resources and synthetic addresses in staging. Keep credentials in private environment settings.
3. Configure a random CT_BREVO_WEBHOOK_SECRET of at least 32 characters on the API and operator machine. In Brevo register a [marketing webhook](https://developers.brevo.com/reference/create-webhook) for unsubscribed events at `https://cashthenics.onrender.com/api/webhooks/brevo`. Set Bearer authentication with the same secret. Use the staging URL for staging. Test with a controlled account before launch. Events for known campaigns revoke only grants at or before the event time.
4. Run these commands from backend. Preview only reads the app database and prints an aggregate count. Draft creates an empty dedicated list and a Brevo draft. Review the content, verify the unsubscribe link and send a test to your own inbox from Brevo.

```powershell
.venv/Scripts/python -m app.campaign preview
.venv/Scripts/python -m app.campaign draft
```

5. Run `.venv/Scripts/python -m app.campaign sync` to upload verified, current opt-ins by email only. This removes stale list members, including withdrawn and deleted accounts, and skips blocklisted contacts and contacts with prior list unsubscribes. It does not delete shared Brevo contacts. Sync is operator-triggered. Never attach automations or other campaigns to this list. Keep it private to the CLI.
6. For a real launch only, run `.venv/Scripts/python -m app.campaign send --confirm ID` replacing ID with the reviewed draft ID. The command syncs again, checks the list against current consent, and records the attempt before calling [sendNow](https://developers.brevo.com/reference/send-email-campaign-now). Do not schedule or launch directly in Brevo. Changes after the final check cannot recall queued mail. Brevo acceptance does not prove delivery.

If sync fails, check provider limits and list membership before retrying. A failed draft request may leave unused resources in Brevo. Inspect them before retrying. Once a dispatch has been attempted the command blocks repeats, including after timeouts. Check Brevo campaign status and delivery reports before any manual recovery. Do not clear the guard to retry a request with unknown outcome.

## Render setup

For the production Cashthenics service only, set a fresh CT_BREVO_WEBHOOK_SECRET in Render and enable CT_BREVO_SETUP for one deployment. The single web process uses its existing Brevo key to find or create the Cashthenics updates folder and register a marketing unsubscribe webhook for the production URL. This does not sync contacts or send mail. Check the setup log for the numeric folder ID and webhook verification, then set CT_BREVO_FOLDER_ID and disable CT_BREVO_SETUP. If an existing webhook differs, inspect it in Brevo. The setup leaves it unchanged. Setup errors do not take down sign-in.

## Verification

28 December 2026 setup and session follow-up. All 77 backend tests and 36 frontend tests passed, and the production PWA build succeeded. The setup test uses a simulated provider. Refresh tests cover concurrent signed-out requests, transient failures, malformed responses and a stalled response body.

On 28 December 2026 all 76 backend tests passed. Three campaign tests also passed on rerun after final checks were added. These use a simulated provider for suppression, withdrawals, deletions, webhook authentication, stale events, empty lists, changed recipients, duplicate sends and ambiguous timeouts. V1–V8 passed the local PGlite migration and cascade check. A read-only Neon history check found V1–V3 successful. No live migration, contact sync or delivery was performed. The earlier preferences change passed 33 frontend tests and the PWA build. A phone check and live Brevo smoke test remain.
