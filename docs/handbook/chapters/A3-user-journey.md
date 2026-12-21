---
id: a3-user-journey
title: The user journey
part: A
lead: From the first question to a booked call, step by step, with what the user sees.
---

:::diagram journey
1. Entry: homepage, "Assess My Needs" or a typed question
2. Wizard: Business, Markets, Areas of Support, Review
3. Risk Map: what applies, what is likely, what is still open, with sources
4. Free account: save the map and see the full provider cards
5. Matching: Verified Provider A, B, C, ordered by facts
6. Booking: free 30-minute intro call, both sides revealed
:::

## 1. Entry

The homepage has one main action: **Assess My Needs**. Next to it, the promise: *Anonymous · No credit card · Results in your browser.* No account is needed for the assessment or the Risk Map.

There is also a free-text field ("What do you need help with?"). In the beta it routes the question to the right area and into the assessment. It does not yet answer the question directly, and the screen says so.

## 2. The wizard

The wizard is a full page, never a pop-up. A progress rail shows four sections: **Business → Markets → Areas of Support → Review**.

![The wizard: every question is a set of cards, most with a "Not sure" answer](assets/02-wizard.jpg)

- Every question is a set of **cards**. Most allow several answers.
- Almost every question has **"Not sure"**. That answer is kept and shown later as "still open". It is never guessed away.
- General questions cover the situation, what is sold, to whom, how, where it is sold today and where it is planned, and where goods are stored.
- The user then picks the **areas** they want help with, out of nine. The wizard may *suggest* areas with a visible reason ("You sell physical products"), using fixed rules, no AI.
- Each chosen area adds its own questions. These come from a **Question Bank** written by domain experts, with IDs like `T01` (Tax) or `E13` (packaging materials). Follow-up questions appear only when the earlier answer makes them relevant.

:::callout rule A principle written into the code
"The answers describe the request. They do not decide whether an obligation applies." Asking for help with something is interest, not proof that a duty exists.
:::

The last step is the **Review**: "Your situation, summarized." Everything can be edited.

![The review step before the Risk Map](assets/03-summary.jpg)

## 3. The Risk Map

The Risk Map is calculated in seconds by a **rule engine**, not by AI. Every row is one obligation in one market.

![A Risk Map in the guest view](assets/04-riskmap.jpg)

Each row shows:

| Element | What it says |
|---|---|
| **Priority** | Immediate · High · Medium · Low |
| **Certainty** | *Applies* (every fact the rule needs is known and true) · *Likely applies* (something points to it, something still decides) · *Not clear yet* |
| **Why is this here?** | The facts behind the row, and what is still missing |
| **Source** | A link to the law (EU law via EUR-Lex) or an official page. If none is held: "This doesn't mean there are no obligations." |
| **Penalty** | Only as context, labelled "For context, not a current warning" |
| **In-row question** | A question that settles an open row on the spot |

Rows are grouped: *what you chose* (today, then planned), *outside what you chose*, *on the radar* (law that starts later), *whether it applies is open*, and **support you asked for**, kept apart from obligations.

![Lower part of the Risk Map: planned markets and support wishes](assets/05-riskmap-2.jpg)

## 4. Guest, account and PDF

| | Guest | Free account | PDF |
|---|---|---|---|
| Obligations | Full list | Same, plus your own status per row, history, edit and recalculate | Same sections and order |
| Providers | Number of matches and up to 3 locked cards | Full anonymous cards and booking | Not included |
| Kept | "Guest map · kept for 30 min" | In the account | Download |

A guest who creates an account keeps their map. The first sign-in shows the **beta agreement**: ten plain sentences, among them "nothing is charged" and "every provider in the beta is a test account answered by a person on our team".

## 5. Anonymous matching

Signed-in users see providers as **"Verified Provider A / B / C"**. The letter is only the position in this list. Each card explains the match with facts in two groups: *Fits your request* ("Covers your market (UK)", "1 of 2 services confirmed") and *Verified and measured* ("All 4 required proofs independently verified", reply time, rating from real appointments). There is no match percentage: testers found it misleading.

Services that are not checked one by one are shown as **"Not checked individually"**, neither as covered nor as a gap. Providers can be saved to a shortlist. They are not told.

## 6. Booking

- **Free intro call · 30 minutes · non-binding.**
- Pick a slot, add an optional message, read the booking terms.
- See exactly what will be shared: company name, email, message, topic. Tick a box that is never pre-ticked.
- Confirm. Only now do both sides see each other's name and contact. A calendar invitation follows.

Afterwards the workspace asks "Did this appointment take place?" and offers an anonymous review.

![The signed-in workspace](assets/06-user-dashboard.jpg)

## The workspace

13 pages, among them Dashboard, Risk Maps (with PDF export), Appointments, Saved Providers, Notifications and Account. Three are marked **coming soon** and are not built: Alerts (threshold monitoring), Calendar (filing dates) and Library.

:::callout warn Honest limits to know
- Service-level matching is confirmed for one service only (VAT registration). All others match at area and market level.
- Of 13 storage and VAT rules, one is released (German VAT for local stock). The others are drafts, visible only to test accounts.
- In the beta every provider is a test account answered by a team member.
:::

:::quiz
Q: Who decides what appears on the Risk Map?
A: A deterministic rule engine, from the user's answers. No AI.
Q: What is the difference between "Applies" and "Likely applies"?
A: "Applies" means every fact the rule needs is known and true. "Likely applies" means at least one fact points to it, but something still decides.
Q: When does the user learn the provider's name?
A: Only when the booking is confirmed. Both sides are revealed at the same time.
:::
