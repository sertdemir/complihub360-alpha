---
id: c7-open-work
title: Open work and known debt
part: C
lead: What is unfinished, what is outdated, and what will trip up an AI that does not know.
---

## Open before a public launch

| Area | Open item | Who decides |
|---|---|---|
| Company | Found the company, settle the operator for the privacy texts | Founders |
| Contracts | Data processing agreements, including a company account at the AI provider | Founders, lawyer |
| Legal texts | Terms (20 placeholders), provider agreement, provider privacy notice, sub-processor list | Lawyer |
| Payments | Live mode, payment mandate text, VAT on platform invoices | Founders, lawyer, tax adviser |
| Calendar | Production calendar app with Google and Microsoft review (takes weeks) | Founders |
| Rules | Release of VAT rules A, B and C, the storage and customs drafts, the mapping from answers to services | Domain reviewer |
| Languages | Proofreading of recent Spanish and Turkish texts. Legal pages in ES and TR | Native speakers |
| Accessibility | Keyboard, focus and screen-reader audit | Team |
| Testers | Remove the AI test agent's logins, list known limits, choose a feedback channel, send the invitation | Founders |

## Decisions waiting for the founder

- Should *planned* rows keep the "Immediate" priority when the engine rates them that way?
- Should the PDF show penalties on rows that are still open?
- Should the homepage and pricing demos keep example match percentages, now that real cards show none?
- The half weight for area-level approvals in matching was set by the AI and needs confirmation.
- Assistant Pro: launch, change or drop.
- The hosting location (stay in Frankfurt, or the recorded US move).

## Business configuration still empty

- The mapping from opportunity to lead band. Until it is filled, every lead is $99.
- Lead fees for legal services per country after clearance.
- How the 10 % discount applies to recurring services.
- A meeting tool with attendance timestamps.
- Payment webhooks and an automatic monthly invoice run for production.
- The invoice retry switch (built, off).

## Documents that mislead

An AI reads everything with the same trust. These files describe an older state and should be updated or marked:

| File | Problem |
|---|---|
| `CLAUDE.md`, UI workflow | Describes canvas → Figma → local → Staging. Practice changed in October 2026 |
| `docs/INDEX.md`, `docs/QUICKSTART.md`, `docs/TEMPLATE.md` | From February 2026. Point to things that no longer exist |
| `docs/STATUS.md`, `docs/README.md` | Partly outdated. Name an old AI provider |
| `apps/vs1-demo/ui/README.md` | Says "neutral mode, no brand colours", long over |
| `DESIGN.md` | An early design spec with a different palette |
| `docs/stripe-setup.md` | Describes an old fee model |
| `docs/pricing/pricing-benchmarks-2026-08.md`, VAT decision brief | Use the superseded first prices |
| `GoogleDrive_Docs/` (parts) | Paid placement and priority ranking, superseded by the DNA |
| `.agents/rules/agent-governance.md`, `engine-safety.md` | Early multi-agent model, partly outdated |
| `ai-governance.md`, `docs/ai/` | Plans that mention tools never used |

:::callout tip A good first task
Ask an AI to add a short "outdated, see …" note at the top of each of these files, in one pull request. It is low risk, teaches you the whole loop, and protects every later session.
:::

## Technical debt

- The web app folder is still called `apps/vs1-demo`.
- Lint is not in CI and currently shows two errors on the main version.
- The type check command skips the web app.
- Loose scripts and leftover folders in the root (Chapter C4, "Leave alone").
- Migrations are applied by hand, so Beta has lagged behind before.
- Staging and Beta share one AI key.
- No automatic scanning for vulnerable dependencies.
- The terminology check only covers English. Other languages rely on separate tests.

## People and knowledge

- **One approver, one reviewer.** Every merge needs the founder, every rule the co-founder.
- **The vault holds personal names.** Many notes name team members and testers by first name. Clean it before sharing it outside the team.
- **The vault is mostly German.** An AI reads it without trouble. For yourself, ask the AI to summarise.

:::quiz
Q: Why are outdated documents a risk when working with an AI?
A: The AI reads them with the same trust as current ones and may build on a superseded state.
Q: What is every lead charged today, and why?
A: $99, because the mapping from opportunity to lead band is still empty, so every lead falls into Band 1.
Q: Name one decision waiting for the founder.
A: For example: Assistant Pro, the hosting location, the "Immediate" level on planned rows, penalties on open rows in the PDF, or demo percentages on the homepage.
:::
