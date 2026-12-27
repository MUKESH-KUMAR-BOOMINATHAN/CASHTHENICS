# Optional email updates

On 28 December 2026, the dev branch added a separate choice for Cashthenics updates and habit challenges via Brevo. The signup box starts unchecked. Accounts with the previous 2026-11-v1 policy and no update history get a seven-day challenge on Home. “No thanks” dismisses the invitation on this device while local storage persists. Everyone can change their choice in Profile. Verification emails work independently.

The existing consents table stores email_updates grants with version v1-signup or v1-app and a grant timestamp. Turning updates off sets revoked_at. A new subscription creates a fresh grant. Account export and deletion cover these rows. No new schema migration is needed. Keep the deployment policy version aligned with 2026-12-v2.

## Before a campaign

This change saves preferences only. It neither syncs contacts nor sends a campaign. Before sending, use verified addresses with an active email_updates grant only. Exclude Brevo suppressions and unsubscribes, reconcile app withdrawals and account deletions before each send, and implement unsubscribe feedback to the app. Use Brevo marketing campaigns with an unsubscribe link. Keep financial and habit data out of the campaign. Review the [Brevo policy](https://help.brevo.com/hc/en-us/articles/209405205-What-is-the-anti-spam-policy-of-Brevo).

## Verification

The backend pytest suite passed, including strict input checks, legacy invitation eligibility, account isolation, repeat changes, withdrawal, re-subscription and export. All 33 existing frontend tests and the production PWA build passed. The new controls still need a phone check. Live Neon and Brevo delivery were not tested.
