# Optional digital wellbeing context

Status: proposed V4.1 capability after the chat foundation. No phone activity collection exists today.

## Scope and benefit

Offer daily usage summaries, activity after a user-chosen bedtime, and optional weekly reflection beside habits. App use does not prove loneliness, depression, sleep, purchases or productivity. Ask users about their experience rather than inferring those facts.

## Platform approach

Android UsageStatsManager requires PACKAGE_USAGE_STATS and explicit user-granted Usage Access in Settings. Read OS statistics rather than scraping the Digital Wellbeing application. A native Android module is required; the current PWA cannot directly call that API.

iOS requires a separate Family Controls/Device Activity investigation, authorization and distribution entitlement review. Do not promise arbitrary backend export or Android parity. Revalidate platform requirements before implementation.

Official references checked during planning on 29 November 2026:
- [Android UsageStatsManager](https://developer.android.com/reference/android/app/usage/UsageStatsManager)
- [Apple Family Controls entitlement](https://developer.apple.com/documentation/FamilyControls/requesting-the-family-controls-entitlement)

## Consent and collection

Explain exact metrics and offer Skip before opening system settings. Check actual permission on return and app resume. Separate OS permission, cloud sharing and AI-context consent. Revocation stops collection/sync and offers stored-summary deletion. Missing permission means unavailable, never zero usage.

Initially collect when the app opens. Aggregate on-device; do not upload raw timelines. Store owner/device/date/timezone, interval bounds, source version, collection timestamp, coverage, selected-app foreground minutes, and bedtime-window minutes. Only show total screen-active time where reliably derived. Do not label summed foreground durations exact screen time without testing overlap/split screen.

Upsert by user/device/date/metric version; corrections replace previous summaries. Show partial coverage and last update. Select a device rather than silently adding multiple phones together. Historical availability, OEM differences and background limits require real-device verification.

## Companion behavior

Only consented fields enter context, with dates and coverage. Example: 'You wanted less phone time before bed. Yesterday shows 45 minutes after your chosen bedtime. Want to try a short wind-down?' Suggestions remain optional. No surveillance language or shame.

## Acceptance

Test denied/revoked/restored access, timezones, midnight, bedtime windows crossing midnight, missing history, overlapping use, repeated sync and account switching. Compare observations on at least two Android device families; record OS versions, discrepancies and battery impact. Verify export, deletion, disconnect and AI-sharing controls. Screen-time values may differ from Digital Wellbeing; explain measured limitations.

Background surveillance, app blocking, accessibility monitoring, notification/message contents and browsing history are outside the MVP.
