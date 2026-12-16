---
id: c3-guard-rails
title: Guard rails
part: C
lead: Four layers that keep an AI safe to work with: instructions, rules, hooks and checks.
---

## Why layers

An AI follows instructions well, but not perfectly. So CompliHub360 does not rely on instructions alone. Each layer catches what the one before it might miss.

| Layer | What it does | Strength |
|---|---|---|
| **Instructions** | Tell the AI what matters | Broad, but can be forgotten |
| **Rules** | Binding rule files the instructions point to | Precise, still read by the AI |
| **Hooks** | Small programs that check the AI's actions as they happen | Mechanical, cannot be argued with |
| **Checks (CI)** | Automatic tests on every pull request | Mechanical, catch the result |
| **You** | The final review and approval | Judgement |

## Layer 1: `CLAUDE.md`

The briefing every Claude session reads first. It is written in German and holds:

- what the product is,
- **the DNA and its hard limits**, and when the full DNA document must be read (copy, wizard, Risk Map, ranking, AI behaviour, money, registration, provider policies),
- that a DNA conflict is **never** resolved by the AI,
- **privacy rules**: no raw data to an AI, redaction with fixed rules only, every boundary crossing logged, no customer data in the repository,
- design conventions (the gradient, the one FAQ component, the UI workflow),
- the vault rule: after every merge, write the log,
- where things live, and the most important commands.

## Layer 2: rule files

In `.agents/rules/`:

| File | Content |
|---|---|
| `dna-decision-filter.md` | When the DNA check is required, how to document it, and the duty to escalate |
| `privacy-no-raw-to-ai.md` | No raw data or raw reference ever reaches an AI endpoint |
| `privacy-redaction-deterministic.md` | Redaction uses fixed rules only |
| `privacy-audit-required.md` | Which steps must write a log entry |
| `engine-safety.md`, `agent-governance.md` | Older rules from the early phase, partly outdated |

The DNA itself lives in `.knowledge/memory/nodes/KN-BRAND-001-complihub360-dna.md`.

## Layer 3: hooks

Hooks run automatically around the AI's actions. They are tested in CI.

| Hook | Effect |
|---|---|
| **block-no-verify** | Blocks any attempt to skip git's own checks |
| **config-protection** | Asks you before the AI changes lint settings, the hooks themselves, the rule files, the DNA, the canonical documents or the check scripts |
| **privacy-raw-to-ai** | Blocks an edit that brings raw data and an AI endpoint together in one file |
| **ui-typecheck** | After each change to the web app, reports type errors straight back to the AI |

:::callout note Why `CLAUDE.md` is hard to change
The config-protection hook asks a human before protected files change. That is intended. It also explains why the instruction file still describes an older design workflow: nobody approved an update yet.
:::

:::callout warn A limit to know
Hooks watch the AI's edit tools and shell commands. A change made by a shell script can slip past them. So protected files are changed only with the normal edit tool, and you review the diff.
:::

## Layer 4: automatic checks

The 16 CI steps from Chapter B5. Among them, guard-rail specific ones: forbidden terms, the 17 approved texts, translation parity and freshness, and a check that the server only ever receives finished builds.

:::callout note On purpose: no automatic DNA check
There is no test that "checks the DNA". The decision (ADR-0002) says a checklist robot would reduce the DNA to ticking boxes. The DNA check is a written justification in the pull request, and a human judges it.
:::

## Subagents need the rules spelled out

When the AI starts a helper AI (a subagent), the helper does **not** reliably get `CLAUDE.md`. In the cloud it gets no project context at all, as tested in August 2026. So when delegating anything that touches the DNA triggers, the hard limits and the path to the DNA document must be written into the helper's prompt. The project's own helper, `silent-failure-hunter`, carries that block permanently.

## The memory as a guard rail

The vault is also a safety net. It stores what was decided and why, so the next session does not undo a decision it never heard of. Its own pre-commit check blocks secrets, private email addresses and unfilled template fields. Activate it once after cloning with `git config core.hooksPath .githooks`, and never skip it.

:::quiz
Q: Why is there no automatic DNA test?
A: A decision (ADR-0002) says a checklist would turn the DNA into box-ticking. A written justification judged by a human is required instead.
Q: What does the config-protection hook do?
A: It asks a human before the AI changes protected files: lint settings, the hooks, rule files, the DNA, canonical documents or check scripts.
Q: What must you add when an AI delegates DNA-related work to a subagent?
A: The hard limits and the path to the DNA document, written into the subagent's prompt.
:::
