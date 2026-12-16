---
id: c2-steering
title: How to steer the AI
part: C
lead: You decide what and why. The AI decides how. The guard rails keep both honest.
---

:::diagram steering
You: the goal, the why, the yes or no
The AI: reads, plans, builds, tests, reports
Guard rails: instructions, hooks and automatic checks
Memory: the vault keeps what was decided, for the next session
:::

## Your role

You do not need to write code. You need to:

- describe **what** you want and **why**, in plain words,
- say **what done looks like**,
- look at the result (screenshots, the changed screen on Staging),
- approve or reject,
- and stop the AI when something feels off.

## A good request

:::prompt A good first message
Goal: On the Risk Map, the button "Save this map" should say "Save this Risk Map".
Why: Testers did not understand which map was meant.
Scope: Only this button. All four languages.
Done means: The new text shows on Staging in EN, DE, ES and TR. All checks green.
Before you start: Read the DNA node, because this is copy. Tell me which files you will change.
:::

What makes it good:

- **One goal**, small enough to review.
- **The why**, so the AI can judge edge cases.
- **The scope**, so it does not wander.
- **A definition of done** you can check yourself.
- **A request to plan first**, so you see the approach before code is written.

## The working loop

:::steps
Plan | Ask the AI to read the relevant files and tell you its plan. Correct it before it builds.
Build | The AI changes the code on its branch.
Check | The AI runs the tests and the build. For screens, it takes screenshots.
Review | You look. Ask "what could go wrong?" and "what did you not test?".
Ship | The AI opens a draft pull request. When the checks are green and you agree, it merges.
Remember | The AI writes the log and the decisions into the vault.
:::

## Design work: two modes

The written instructions describe the UI workflow like this: **canvas** (a preview page with three variants per section, you choose) → **Figma** with Compass components → **local** build with screenshots and your review → **Staging**.

:::callout warn The instructions and practice differ
In October 2026 the founder decided "no more canvas: pick the best fit and roll out locally directly". The instruction file was never updated, because it is protected. In December, canvas rounds were used again for some sections. **Ask the founder which mode applies** before your first design task, and then ask an AI to update `CLAUDE.md` so the file tells the truth.
:::

## Questions that keep the AI honest

- "What did you assume that I did not say?"
- "Which tests prove this works, and did you run them?"
- "What would a user who is worried feel when reading this?"
- "Does this touch the DNA triggers? Which filter questions apply?"
- "Is there already a component or a pull request for this?"
- "What is left open?"

## When to stop the AI

- It wants to skip a check or a hook ("just this once").
- It says a DNA conflict is "acceptable" or "temporary".
- It touches more files than the goal needs.
- It cannot explain a change in plain words.
- It writes personal data or secrets anywhere.

:::callout rule The one decision that is always yours
An AI must never resolve a conflict with the DNA by itself. If it finds one, it stops and names it. Then you decide, and the decision goes into the vault.
:::

## Several sessions at once

Work often runs in parallel sessions. Before starting a task, ask the AI to check open pull requests and the main version for the same topic. Two sessions fixing the same thing in different ways cost more than they save.

:::quiz
Q: What are the five parts of a good request?
A: One goal, the why, the scope, a definition of done, and a request to plan first.
Q: Which design workflow applies today?
A: The written one (canvas → Figma → local → Staging) and recent practice differ. Ask the founder, then get `CLAUDE.md` updated.
Q: Name two moments when you should stop the AI.
A: Any two of: it wants to skip a check, calls a DNA conflict acceptable, touches far more files than needed, cannot explain a change, or writes personal data or secrets.
:::
