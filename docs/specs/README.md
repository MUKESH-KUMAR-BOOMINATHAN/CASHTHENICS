# Cashthenics Capability Specs: Overview and Startup Brief

The current companion-first direction and release sequence are documented in [COMPANION_ROADMAP.md](../COMPANION_ROADMAP.md). This brief retains the initial PG-focused hypotheses; AI features described here are not implemented in the current baseline.

Each capability spec in this folder describes what that capability contributes to Cashthenics and the features that must be complete before it counts as done.

## Startup brief

**Mission.** Help young professionals living in PGs take control of their money and health during their first years of earning, with an AI caretaker that knows their real numbers and talks to them like a supportive elder sibling.

**The problem.** A first-time earner in a PG gets a salary on one day, and then fixed costs, food-delivery temptations, and money to send home all compete for it. Nobody teaches them how to plan a month. Sleep, meals, and exercise slip at the same time, and the two problems feed each other: stress leads to ordering food, which strains the budget, which adds stress. Existing expense trackers record spending but do not understand this life, and they do not talk back.

**Platform decision.** Android first, designed for the phone screen before any desktop layout. We ship one web codebase as an installable PWA, wrap it for the Play Store later if users ask, and extend to iOS and other channels (Telegram, WhatsApp) after Android retention is proven.

**Our wedge.** One narrow audience we can reach in person: salaried people and interns in PGs in one city first. Win them completely, then expand to hostels, shared flats, and other cities.

### Why we can win

- Niche focus: categories, budgets, and language built for PG life (mess fees, UPI, auto fares, sending money home, Hinglish)
- The AI works from the user's own verified numbers, so its advice is specific instead of generic
- It is a mobile-first app installed on the user's Android home screen (PWA), with reminders pushed to the phone, so it feels like an app without an app-store barrier
- Shareable monthly and yearly "Wrapped" recaps make the numbers fun to look at and worth sharing
- Money, habits, and mood in one place, which lets us find patterns that no single-purpose tracker can

### Who we build for

The personas below are working hypotheses. Validate them in the first ten user interviews and rewrite them from what real users say.

| Persona | Situation | Biggest pain | What success looks like |
|---|---|---|---|
| The first-job fresher | Aged 22 to 25, first salary, shares a room, orders food often | Money is gone before month end and they do not know where it went | Reaches month end with savings and knows why |
| The money-sender | Supports family back home, tight margins | Uncertainty about how much they can safely send or save | A clear monthly split they trust |
| The health-slipper | Long hours, irregular sleep, skipped meals | Habits collapse and spending on convenience food rises | Steady routines and fewer stress-driven expenses |

### North Star metric

**Weekly active trackers:** users who log an expense or a habit check-in on at least three different days in a week. It measures real daily value, not sign-ups.

### Stage targets

These are founder hypotheses to test, not forecasts. Change them as you learn.

| Stage | Versions | Goal | Target to aim for |
|---|---|---|---|
| Prove the basics | V1 to V2 | Friends and early testers use it unprompted | 10 testers, at least 5 still active after 4 weeks |
| Prove the AI | V3 to V5 | AI features are used and trusted | At least half of weekly active users use natural-language entry; at least 3 in 5 rate insights as helpful |
| Prove the habit | V6 to V7 | Retention without effort | At least 40% of pilot users active in week 8; at least 100 sign-ups from one city |

### Business model hypotheses to test later

- Free core: expense tracking, budget, habits, basic insights
- Paid tier for heavier AI use: unlimited chat, monthly deep reports, longer memory
- Partnerships: PG operators or employers offering Cashthenics as a resident perk

Do not build any billing until users clearly come back every week.

### How we operate as a startup

- Talk to at least three users every week and write down what they say
- Measure retention before adding features; fix the leak before pouring more in
- Ship in small slices and show each version to real users within days
- Keep a written decision log: what we chose, why, and what would change our mind
- Treat privacy and honesty about AI limits as product features, not legal chores

### Top startup risks

| Risk | Why it matters | What we do |
|---|---|---|
| Users stop logging after two weeks | The classic failure of every tracker | Make entry take seconds, send helpful nudges, show visible wins early |
| Trust and privacy | People will not share salary or diary data with an app they do not trust | Consent, export, delete, and plain-language explanations from V1 |
| AI cost and free-tier limits | Free tiers can change or throttle | Keep AI behind one swappable module; cache outputs; budget AI cost per user |
| Advice that looks like regulated financial or medical advice | Legal and safety exposure | Keep guidance general, add clear disclaimers, and get legal advice before public launch |
| Building too much before learning | Wasted months | Do not start a version until the previous exit checklist is done and users have used it |

## Capability index

Cashthenics has 12 capabilities across versions V1 to V7; each has its own document in this folder.

| # | Capability | Version | What it contributes |
|---|---|---|---|
| 1 | Accounts and profile | V1 | Secure sign-in and the salary and fixed-cost data everything else depends on |
| 2 | Expense tracking | V1 | A fast, reliable record of where money goes |
| 3 | Budget and goals | V1-V2 | Turns salary into a monthly plan, with savings goals |
| 4 | Habit tracking | V2 | Daily health routines, streaks, and scores |
| 5 | Dashboard | V2 | The hero screen: money and habits together, built for one-thumb mobile use |
| 6 | Natural-language entry | V3 | Log an expense by typing it the way you say it |
| 7 | AI insights and reports | V3-V4 | Weekly and monthly summaries with one useful suggestion |
| 8 | Ask-your-data chat | V4 | Plain-language questions answered from the user's real records |
| 9 | Diary and memory | V5 | Mood tracking, journal, and search by meaning |
| 10 | Reminders and push notifications | V6 | The caretaker reaches users on their phone (Telegram and WhatsApp come later) |
| 11 | Privacy and data controls | V1-V7 | User trust: consent, export, delete, and safe handling of sensitive data |
| 12 | Wrapped (monthly and yearly) | V2-V3 | Story-style recap of money and habits: the headline, shareable feature |

## How to use these specs

Every capability document is a full product spec in the same layout, so you can scan any of them the same way. A capability is done when every feature checklist in its document is ticked and its metrics are being tracked.

- **Why this capability exists:** the user problem it solves and the business reason for building it
- **User stories:** who needs it and why
- **How it works:** the flow from the user's point of view
- **Features in detail:** behaviour and rules, each with an acceptance checklist you can tick
- **Data and API:** the endpoints and tables involved
- **Edge cases and rules:** what must not break
- **Metrics:** how we know it works, with targets to validate
- **Risks and mitigations**, and **Later** for what is deliberately left out

Tick features off as you finish them. Metric targets are hypotheses, so revisit them after every round of user testing, and edit these documents whenever scope changes instead of keeping the change in your head.
