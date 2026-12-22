# Decisions and unresolved choices

Planning baseline: 29 November 2026. These are current decisions, not reconstructed prototype history.

| ID | Decision | Consequence |
| --- | --- | --- |
| 001 | Companion is the product; PWA is initial channel | Conversation guides future navigation; trackers remain supporting tools |
| 002 | Confirm parsed records in V3 | One explicit step prevents unintended persistence |
| 003 | Backend owns arithmetic and write authority | Model can propose, never bypass validation |
| 004 | Memory/activity are separately optional | Users can understand and reverse personalization |
| 005 | Android activity after chat | Native permission/auth spike required; iOS separately evaluated |
| 006 | Usefulness over chat duration | Avoid incentives for dependence or guilt |
| 007 | 2 Dec 2026: add an optional daily limit and per-category daily pockets ([spec](../specs/DAILY_PLAN.md)). Founder request from an observed spending pattern (₹40/day snacks, no carry-over). Alternatives: auto-logged recurring expenses (rejected for now: they save records without the user acting and create wrong entries on skipped days); "Other fixed" workaround (rejected: hides snack spending). | Pockets only earmark money and never create expenses; recurring expenses stay deferred. Unused money under a limit is shown as a buffer instead of raising later days |
| 008 | 23 Dec 2026: add an in-app install helper for the PWA. Founder report after the first deployment: installing worked on some phones and failed on others; the server serves every device the same installable app (headless Edge: no installability errors), so the failures are device or browser-side. The helper shows a one-tap Install button where the browser offers `beforeinstallprompt`, Add to Home Screen steps on iPhone, menu steps plus a note on Xiaomi/Vivo/Oppo/Realme/OnePlus home-screen-shortcut permissions on Android, and "Open in Chrome/Safari" with a copyable link inside Instagram, Facebook and Android web views. Alternatives: native app-store builds (deferred: cost and review, see 005); instructions only outside the app (rejected: users who fail never see them). | Shown on Welcome (below the sign-up buttons) and Home as a dismissible card, and always in Settings. Detection is user-agent based, so new in-app browsers may need adding; no user data or analytics are collected. |

Open before V3 pilot: provider/model, spend ceilings, final retention and supported languages. Open before activity release: native shell choice and permitted platform data flows. Open before V5: notification channel/frequency. Open before public launch: host, operator, backup expiry and recovery targets.

Resolve choices through measured spikes and evaluations. For changes, add dated records with context, alternatives, evidence, consequences and superseded IDs; do not silently rewrite history.
