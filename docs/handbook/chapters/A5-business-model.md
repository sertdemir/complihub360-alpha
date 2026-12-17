---
id: a5-business-model
title: The business model
part: A
lead: Who pays what, when, and what money can never buy.
---

## The principle

Businesses use the core flow for free. **Providers pay**: a monthly plan, plus a fee when a confirmed booking comes out of a match. They do not pay for being listed, per click or per profile view.

:::callout warn Today: test money only
No real money moves yet. Stripe, the payment provider, runs in test mode, and the code refuses live keys until a reviewed change switches them on. That switch waits for a company to be founded and for the legal texts to be cleared.
:::

## For businesses

- Assessment, Risk Map, matching and booking: **free**. "At no point is anything charged to you."
- **A mandatory 10 % discount**: every booked provider gives the business 10 % off their fee for the booked service (authority fees and taxes excluded), whatever plan the provider has.
- **One exception, built but hidden:** *Assistant Pro*, a paid upgrade for the AI assistant. 5 questions a day are free, Assistant Pro raises this to 200 for €12 a month. It sits behind a switch and has never been offered.

:::callout rule Open decision
Assistant Pro would be the first charge to a business. That sits uneasily next to "it costs you nothing". The decision to launch it belongs to the founder, checked against the DNA. When you present, mention it as an optional idea, not as part of the offer.
:::

## For providers: three plans

| Plan | Monthly | Yearly (10 months) | Main categories | Lead discount | Analytics | Enterprise API |
|---|---|---|---|---|---|---|
| Essential | $59 | $590 | 1 | none | basic | no |
| Growth | $99 | $990 | up to 5 | 10 % on the first 3 leads per cycle | enhanced | no |
| Global | $189 | $1,890 | all | 15 % on the first 6 leads per cycle | advanced, with CSV | on request |

Prices are in US dollars and stored as configuration with dates. A subscription keeps the price version it started with.

## The lead fee

| Band | Name | Fee per booked lead |
|---|---|---|
| 1 | Focused | $99 |
| 2 | Core | $149 |
| 3 | Advanced | $299 |
| 4 | Strategic | $499 |

The band depends on the **opportunity** (area × country × complexity), never on the provider's size or plan. A solo adviser pays the same as a large firm for the same lead. The table that maps opportunities to bands is still empty, so today **every lead is Band 1, $99**.

**Legal services carry no lead fee** in any country, because professional rules for lawyers (for example in Germany) restrict such fees. They are switched on per country only after legal clearance.

## The booking order

:::steps
Confirm | The business picks a slot and confirms a versioned text that names exactly what is shared.
Charge | The provider's card is charged right away. A record is written first, so a retry never charges twice.
Card fails | No booking. The slot stays free. The business reads a neutral message ("this is not because of you").
Reveal | Only after a successful charge are both sides revealed.
:::

## Fairness rules around money

- **Payment status blocks booking, never visibility.** An unpaid provider can still be seen, just not booked.
- 14 days to pay a subscription invoice, then 7 days of grace before new bookings are blocked.
- Plan changes and cancellations are self-service and take effect at the end of the period. An open invoice can never block a cancellation.
- Coming back after leaving is allowed any time, with no waiting period.
- If a business does not show up and does not rebook within 14 days, the provider gets **30 % of the lead fee back as credit**.
- The same business with the same provider within 30 days: no second fee.

## Enterprise API

Global-plan providers can request an API to pull their own leads (after the reveal only), events and invoices into their systems. Keys are shown once and stored only as a fingerprint. Lower plans never see the section and get no upgrade prompt. No real client uses it yet.

## What older documents say

Early planning documents mention paid "featured placement", priority ranking for paying partners and per-click fees. **These are superseded.** The DNA won: placement is never for sale. Where those documents still exist, they carry correction notes or are listed as stale in Chapter C7.

:::say In one sentence
"Businesses pay nothing. Providers pay a plan and a fee per booked lead, set by the size of the opportunity, not by the size of the firm, and no one can pay for a better place."
:::

:::quiz
Q: What decides the lead fee band?
A: The opportunity: area, country and complexity. Never the provider's size or plan.
Q: What happens if the provider's card fails at booking?
A: There is no booking. The slot stays free, the business gets a neutral message, and the provider must fix the card before new bookings.
Q: Why do legal services have no lead fee?
A: Professional rules for lawyers restrict such fees. They stay off per country until legally cleared.
:::
