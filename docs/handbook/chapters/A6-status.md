---
id: a6-status
title: Where we stand today
part: A
lead: What is built, what is being tested, and what is missing before a public launch.
---

## The short version

CompliHub360 is in a **closed beta**. The core flow is built end to end: wizard, Risk Map, anonymous matching, booking, provider onboarding and review, billing in test mode, and an admin cockpit. It runs on two environments, **Staging** and **Beta**. There is no public live version, no company yet, and no real providers or payments.

:::facts
~171,000 | lines of code
~2,600 | automated tests
80 | database changes (migrations)
#601 | the latest pull request, mid-December 2026
:::

## Timeline

| When | Milestone |
|---|---|
| Feb 2026 | First recorded architecture decision. The project exists. |
| Jun–Jul 2026 | Design system "Compass" in Figma. Security audit and fixes. Four languages live. |
| Aug 2026 | User flow v2: wizard → Risk Map → anonymous matching → booking. Claim **"Always on your side."** Brand DNA V1, binding for every AI. |
| Sep–Oct 2026 | Provider pricing v2. Anonymity by reference, booking and charge, grace periods, no-shows, ranking from facts, Enterprise API. |
| 17/18 Oct 2026 | **Closed beta goes live**, one login per tester. |
| Oct 2026 | AI moves from Google Gemini to open models at Scaleway in Paris. All user-facing text rewritten against the DNA. |
| Nov 2026 | Wizard rebuilt (today and planned are separate). Storage evaluated. First German storage rule released by the domain reviewer. New typography. |
| Dec 2026 | Admin cockpit. Risk Map regrouped and redesigned. Question Bank in the wizard. Matching per service and market. Test mode with invented providers. |

## Who tests

- **The co-founder** acts as domain reviewer, tests every beta build across all nine areas and releases rule drafts. Findings arrive in bundles, and each bundle becomes a set of changes and one new beta build.
- **An AI test agent** plays providers and users, inside the team only. It must be removed before external testers arrive.
- **Invented test providers** for the matching test mode.
- **External testers: not invited yet.** An invitation is drafted.

## Environments

:::diagram envs
Local: a copy on a computer, for building and trying things
Staging: internal, updates itself after every accepted change
Beta: closed, invited testers, updated by hand with a chosen version
Live: does not exist yet
:::

## What is missing before going live

| Area | Missing |
|---|---|
| Company | Not founded. The beta runs as the co-founder's sole proprietorship. |
| Contracts | No data processing agreements yet, including for the AI provider account (a personal project for now). |
| Legal pages | The terms page has 20 placeholders and a draft banner. Texts wait for a lawyer. |
| Payments | Stripe live mode, the payment mandate text, the VAT treatment of platform invoices. |
| Calendar | A production calendar app with its own Google and Microsoft review, which takes weeks. |
| Content | Release of the VAT rules, the storage and customs drafts, and the mapping from answers to services. |
| Translations | Spanish and Turkish texts from recent months are not proofread. |
| Accessibility | A keyboard, focus and screen-reader audit is still open. |

## Open questions to verify with the founder

:::callout warn Do not present these as settled
- **Hosting location.** A move to US servers was recorded as decided in October 2026 but never carried out. Everything still runs in Frankfurt, and the privacy policy says so.
- **Assistant Pro.** Whether a paid upgrade for businesses will exist at all.
- **Working mode for new screens.** The instructions describe one workflow, recent practice another (Chapter C2).
:::

## Where it goes next

The planned phases are: matching and engagement tracking (today), then monitoring and alerts, then enterprise compliance infrastructure, and in the long run a global regulatory intelligence network. Entry market: cross-border EU e-commerce, then SaaS companies entering the EU, then agencies in regulated industries. Main channel: search, with guides per country and topic.

:::quiz
Q: Name the two environments that run today.
A: Staging (internal, updates automatically) and Beta (closed, invited testers, updated by hand).
Q: Why can no real money flow yet?
A: Stripe runs in test mode and the code refuses live keys until a company exists and the payment texts are legally cleared.
Q: What is the status of the move to US hosting?
A: Recorded as decided, not carried out. Everything still runs in Frankfurt. Verify with the founder before mentioning it.
:::
