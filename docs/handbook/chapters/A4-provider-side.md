---
id: a4-provider-side
title: The provider side
part: A
lead: How specialists get in, how they are checked, and why no one can buy a better place.
---

## Who a provider is

A provider is a professional firm: a tax or VAT adviser, a lawyer, a customs agent, an EPR and packaging service, a product-compliance consultant. It offers services in one or more of the nine areas, per country.

## How a provider gets in

Providers **cannot register themselves**. Every account starts with a human decision.

:::steps
Apply | The firm fills in the public form "Become a provider".
Screening | A person on the team invites the firm to onboarding (a personal link, valid 14 days) or declines with a reason. A decline is not final.
Account | The firm creates its account. "Invited" does not mean "verified".
Dossier | Services as entries, countries as rows. An evidence checklist is derived automatically from what is offered.
Review | A reviewer checks each **service × country** cell and approves, limits or rejects it.
Live | Only approved cells can appear in results.
:::

## The evidence

The checklist is the same for every provider with the same services. The plan never changes it. Typical items:

- company register extract
- EU VAT ID, checked live against the European Commission's VIES service
- professional liability insurance
- a professional licence per country for regulated areas (tax and legal advice)

Evidence expires. A watcher warns 30 days ahead, and when evidence runs out the provider drops out of results by itself. "Matchable" is not a switch someone flips. It is calculated on every search.

## Anonymous until booking

Before booking, a provider appears as "Verified Provider A/B/C" with a description the system writes (at most two areas and a rough region). Providers cannot write their own pseudonym. When they save free text, a scanner with fixed rules blocks company names, domains, phone numbers and register numbers. Only a random 12-character reference ever reaches the browser.

## How the order is decided

:::diagram ranking
Score = 0.6 × relevance + 0.3 × quality + 0.1 × verification depth
Relevance: markets covered (60 %) and confirmed services (40 %)
Quality: rating from real bookings, completed appointments, incidents. Too little data counts as a neutral 0.5
Verification depth: share of proofs independently verified (1) or reviewed (0.5)
Never counts: plan, payment, size, age of the firm
:::

Two rules make this fair:

- **Missing data is neutral.** A new provider with no history gets 0.5, no bonus and no penalty. Until October 2026 the code filled gaps with friendly guesses, which let untested firms outrank honest ones. That was removed.
- **Money is not an input.** A database test proves the matching view does not touch any pricing table. An API test proves two providers that differ only in their plan get the same score. There is exactly one "Verified" level, no gold or platinum badges.

:::say When someone asks "can providers pay to be on top?"
"No. The order comes from fit, quality from real bookings and depth of verification. The plan is not an input, and we test that automatically."
:::

## Quality and consequences

- 2 provider no-shows in 90 days: a notice and an alert for the team.
- 3 in 90 days: an automatic **booking pause**. The provider stays visible, but cannot be booked. They may appeal once, and a person decides.
- Users with reported no-shows are never blocked automatically.

## The provider portal

![The provider portal, here with the demo provider from the mock data](assets/07-provider.jpg)

| Page | What it offers |
|---|---|
| Overview | Status, plan, leads this cycle, next appointments, expiring evidence, to-dos |
| Appointments | Booked leads with the agreed contact fields, attendance report |
| Performance | Facts with count, base and rate. Rates only from 5 bookings on, otherwise "not enough data yet" |
| Coverage · Verification | Services per country, the approval matrix |
| Billing · Plan | Invoices, card status and why booking might be blocked, plan changes |
| Settings | Profile, a preview of "how you appear before booking", weekly availability |

The calendar is connected through one service (Nylas). Slots come from weekly windows minus existing bookings and busy times.

## The operator's view: admin cockpit

![The admin cockpit, "Today"](assets/08-admin.jpg)

The team works in an **admin cockpit** with an inbox of things that need a decision (applications, disputes, overdue invoices, expiring evidence, market requests) and areas for revenue, demand, supply, quality, system health, privacy and AI cost, and audit. Its design rule: *what is not measured is shown as missing, never as zero*.

:::quiz
Q: Can a firm register itself as a provider?
A: No. It applies, and a person invites or declines it. Every approval is made per service and per country.
Q: What happens to a provider whose evidence expires?
A: It drops out of results automatically, because "matchable" is calculated on every read and needs valid evidence.
Q: Name two inputs that never affect the ranking.
A: Any two of: the subscription plan, payment status, firm size, firm age.
:::
