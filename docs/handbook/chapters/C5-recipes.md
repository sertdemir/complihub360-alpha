---
id: c5-recipes
title: Recipes with ready-made prompts
part: C
lead: The tasks you will ask for most often, with what is involved and a prompt to start from.
---

Each recipe has three parts: what it involves (so you can check the AI's plan), the prompt, and the checks that must pass. Replace the text in angle brackets.

## Change a text

**What it involves.** Texts live in four languages under `apps/vs1-demo/ui/public/locales/`. Copy is a DNA trigger, so the DNA document is read first. The same text may also appear in the mock data or in tests that check it word for word. After the change, the translation timestamps are refreshed (`npm run i18n:stamp`). Product copy addresses users formally, uses no gender-neutral language forms, US spelling in English, and never counts wizard questions or markets in copy. Seventeen approved status texts can only change with a new approval.

:::prompt Change a text
I want to change a text in the product.
Where: <page and element, or paste a screenshot description>
Now: "<current text>"
New: "<new text>"
Why: <reason>
Please: read the DNA node first, because this is copy. Find every place this text lives, including other languages, mock data and tests. Propose translations for DE, ES and TR and mark them as not proofread. Show me the plan before changing anything. When done, run i18n:check, i18n:stale, terminology:check and copy:check, then the build.
:::

## Add a FAQ question

**What it involves.** There is exactly one FAQ component, `FaqList` in `components/home/HomeFaq.tsx`. A question appears only when it is complete in all languages.

:::prompt Add a FAQ question
Add a FAQ question to <page>.
Question: "<question>"
Answer: "<answer>"
Use only the shared FaqList component. Read the DNA node first. Add all four languages, stamp the translations, run the checks and show me a screenshot of the section on desktop and mobile.
:::

## Fix a bug

**What it involves.** Reproduce first. Write a test that fails without the fix (a "counter-test"), then fix, then run the tests of the changed part plus the full build. Check first whether the main version or another session already fixed it.

:::prompt Fix a bug
There is a bug.
What I did: <steps>
What I expected: <expected>
What happened: <actual>
Where: <Staging or Beta, which account type, which page>
Please: check open pull requests and main for an existing fix first. Then reproduce it, write a test that fails because of the bug, fix it, and show me the test failing before and passing after. Run the build. Open a draft pull request and tell me what you did not test.
:::

## A new page or a larger screen change

**What it involves.** A page in `src/pages/`, a route, texts in the locale files, Compass colours and fonts (no raw colour values, gold only as accent). Screenshots on desktop and mobile. A smoke test if the navigation changes. Agree on the design mode first (Chapter C2).

:::prompt A new page
I want a new page: <purpose, audience, content>.
Before building: read CLAUDE.md, the DNA node and the compass skill. Tell me which existing components you will reuse. Ask me which design mode we use (canvas first, or build locally directly).
When building: use Compass tokens and fonts only, all four languages, desktop and mobile screenshots, and run the build and the tests.
:::

## Add or change a compliance rule

**What it involves.** Rules are TypeScript in `packages/compliance-engine/`, with tests in `__tests__/`. Every statement needs an official source, and a new rule starts as a **draft**. Only the domain reviewer releases it, recording a reviewer ID and date. Note which knowledge feeds which screen: `obligation-enrichment.ts` feeds what users see, while the facts tables in the database feed only the assistant.

:::prompt A compliance rule
I want a rule for <market> about <topic>.
Source: <link to the official source>
Please: draft it as a rule with status draft, never released. Explain in plain words what triggers it and what it does not prove. Add tests. Show me how it looks in the test view for a test account. List the questions the domain reviewer must answer before release.
:::

## Change a colour or design token

**What it involves.** Change `index.css`, map it in the Tailwind configuration if needed, refresh the export with `npm run tokens:check -- --write`, restart the dev server. Mirror the change in Figma with the `compass` skill.

:::prompt Change a design token
I want to change <token or colour> from <old> to <new>, because <reason>.
Check where it is used, show me before and after screenshots of the three most affected screens, refresh tokens.json, and tell me what changes in Figma.
:::

## Change the database

**What it involves.** A new migration file in `supabase/migrations/` with a unique timestamp, a database test, `npm run db:test`. After the merge, the migration is applied to Staging and Beta by hand (through the Supabase connection or as an SQL block) and verified.

:::prompt A database change
I need to store <what> because <why>.
Please: propose the table or column change and explain who may read and write it (row-level security). Write the migration and a database test, run db:test. After the merge, apply it to Staging and Beta and show me the migration list to confirm.
:::

## Prepare a beta build for the reviewer

:::prompt Beta build after a test report
Here is the reviewer's report: <paste>.
Treat each point as a finding, not an order. Group them, tell me which you would fix now and why, and which need a decision from me. After my go-ahead: fix them in one bundle, merge, deploy Beta once, and write me a short answer for the reviewer with the build ID and a list of fixed and still open.
:::

## Every recipe ends the same way

- All checks green, the build run.
- A draft pull request with a plain description.
- Your review and approval.
- Staging checked, Beta updated if agreed.
- The vault log written.

:::quiz
Q: Why must a bug fix come with a counter-test?
A: The test proves the bug existed (it fails without the fix) and that the fix works (it passes with it), and it keeps the bug from coming back.
Q: Who releases a new compliance rule?
A: The domain reviewer. A new rule always starts as a draft, invisible to normal users.
Q: What happens to a migration after the merge?
A: It is applied by hand to Staging and Beta, through the Supabase connection or as an SQL block, and then verified.
:::
