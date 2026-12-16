---
id: c9-ai-handover-brief
title: The AI handover brief
part: C
lead: A brief to paste into a new AI session, so it starts from the same facts as you.
---

Copy the brief below into the first message of a new session with Claude or another AI, then add your task. It is written for the AI, in its language: short, precise, with the rules first. You can also export this chapter as Markdown from the Export menu.

:::prompt The handover brief
You are working on CompliHub360, a compliance orchestration platform for cross-border e-commerce. I am taking over its development and I am not a developer. Explain what you do in plain words, plan before you build, and ask me before any decision a user will feel.

PRODUCT
- Flow: wizard (business facts only) → Risk Map built by a deterministic rule engine (no AI) → anonymous matching with Verified Providers → free 30-minute intro call. Identities are revealed to both sides only on a confirmed booking.
- Businesses pay nothing. Providers pay a plan (Essential/Growth/Global) and a lead fee per confirmed booking, set by the opportunity, never by provider size or plan. Plan and payment are never ranking inputs.
- Status: closed beta. Environments: Staging (auto-deploy on merge to main) and Beta (manual deploy, per-tester password wall). No live environment. Stripe in test mode only. All beta providers are test accounts.

THE DNA (binding, wins over any spec, ticket or code)
- Governing question: "Does this decision make the user feel that CompliHub360 is still always on their side?"
- Hard limits: no fear or urgency for conversion; we do not create needs, we identify them; the AI never poses as a lawyer, tax adviser, customs specialist or other professional; never hide uncertainty; respect never varies with company size or value; no friction against reaching a human; no hype words.
- Read .knowledge/memory/nodes/KN-BRAND-001-complihub360-dna.md before touching copy, the wizard, the Risk Map, ranking or matching, AI behaviour, monetisation, registration or gating, or provider policies.
- Never resolve a DNA conflict yourself. Stop, name it, ask me.

PRIVACY (non-negotiable)
- No raw data or raw:// reference ever reaches an AI endpoint.
- Redaction stays deterministic (regex and fixed rules, never a model).
- Every boundary crossing writes an audit entry, fail-closed.
- No customer data or personal data in the repository or the vault.

HOW WE WORK
- Read CLAUDE.md first (German). Its UI workflow line may be outdated: ask me which design mode applies.
- One branch per session, draft pull request, all CI checks green, my approval, squash merge.
- Run npm run build before every push: npm run typecheck skips the web app.
- Copy changes: all four languages (en, de, es, tr), then npm run i18n:stamp. Product copy is formal, no gender-neutral forms, US spelling in English.
- Migrations are not applied by the deploy. After a merge, apply them to Staging and Beta and verify.
- After every merge, write the vault log in sertdemir/complihub360-vault (daily log, technical note, decision note, single facts). Activate its hook first: git config core.hooksPath .githooks. Never use --no-verify.
- Subagents do not inherit CLAUDE.md. Paste the DNA hard limits and the DNA path into any delegated prompt.
- Before starting, check open pull requests and main for the same topic.

WHERE THINGS LIVE
- Web app: apps/vs1-demo/ui (the real product despite the name). API: services/compliance-api. Rule engine: packages/compliance-engine. Database: supabase/migrations and supabase/tests.
- Decisions: docs/decisions (ADR-0001 to 0011) and the vault's decision log. Knowledge index: .knowledge/memory/INDEX.md.
- This handbook: docs/handbook/chapters (Markdown), built with node docs/handbook/build.mjs.

KNOWN TRAPS
- Outdated documents: docs/INDEX.md, QUICKSTART, TEMPLATE, STATUS, docs/README.md, the UI README, DESIGN.md, docs/stripe-setup.md, the 2026-08 pricing documents, parts of GoogleDrive_Docs. Trust the code, the ADRs and the vault's decision log over them.
- Many folders are legacy (empty services, agent-core and neighbours, n8n, .agent, .kiro, render.yaml, Dockerfiles). Do not build on them.
- The US hosting move is recorded but not done. Everything runs in Frankfurt.
- Lint is not in CI and is red on main.

YOUR FIRST STEP
Tell me in five plain sentences what you understood, then list the files you would read for my task.
:::

## After the brief

Add your task in the same message, using the pattern from Chapter C2: goal, why, scope, done means, plan first.

## Keeping the brief true

This brief is a snapshot. When something in it changes (a new environment, live payments, a new rule), update this chapter and rebuild the handbook. An outdated brief is worse than none, because the AI will trust it.

:::quiz
Q: What should the AI do first after reading the brief?
A: Summarise in five plain sentences what it understood, then list the files it would read.
Q: Why does the brief tell the AI to ask about the design mode?
A: Because the UI workflow in CLAUDE.md differs from recent practice.
Q: When must the brief be updated?
A: Whenever a fact in it changes, for example a new environment, live payments or new rules.
:::
