---
id: c6-when-things-go-wrong
title: When something goes wrong
part: C
lead: Stay calm, find out what happened, undo if needed, and write it down.
---

## The first five minutes

:::steps
Breathe | Staging and Beta hold test data only. Nothing that happens there hurts a real customer.
Look | What exactly is wrong? Which environment, which page, which account, since when?
Find the ID | Error messages carry a reference ID. Note it. It leads straight to the log line.
Ask the AI | Give it the ID, the steps and the environment. Ask it to find the cause before changing anything.
Decide | Fix forward with a small change, or undo the last change.
:::

## Undoing a change

Every change is a merged pull request, so every change can be **reverted**: GitHub creates a new pull request that undoes it, which runs through the same checks.

:::prompt Undo a change
The last change <pull request link or title> broke <what>. Please create a revert pull request, run the checks, and after my approval merge it and confirm Staging is back to the previous behaviour. Then help me find the cause, without redoing the change yet.
:::

- **Staging** follows the main version automatically, so a revert fixes it.
- **Beta** keeps whatever version was last deployed. To roll it back, deploy the previous good version by hand from the "Deploy Beta" workflow.
- **The database** does not roll back with a revert. A migration that already ran needs a new migration that undoes it. Ask the AI to write one, and test it with `db:test`.

## Common situations

| Situation | What to do |
|---|---|
| A check is red on a pull request | Ask the AI to read the failing step's output and fix the cause. Never skip a check or a test to get green |
| The deploy says the database is behind (`ERR_SCHEMA_BEHIND`) | A migration was not applied. Ask the AI to compare the migration list and apply the missing one |
| A watchdog email arrives | Open Staging or Beta. Ask the AI to read the API health and the latest errors in the admin cockpit |
| An outside service fails (mail, calendar, AI) | The system check names which. Check the provider's status page, then the key's expiry date |
| The AI says something is "temporarily acceptable" against the DNA | Stop. That decision is yours alone |
| A secret was written somewhere it should not be | Treat it as leaked. Rotate the key at the provider, then remove it. Removing it from the code alone is not enough |
| Two sessions changed the same thing | Pick one, close the other pull request, and note the decision in the vault |

## Runbooks

The step-by-step guides in `docs/runbooks/` cover the operational cases:

| Runbook | For |
|---|---|
| `beta-deploy.md` | Shipping a beta build, tester access |
| `beta-supabase.md` | The beta database, including backups |
| `staging-backup-restore.md` | Restoring Staging data |
| `staging-alerting.md` | The watchdog and its emails |
| `system-check.md` | Checking that every integration still answers |
| `beta-test-providers.md`, `beta-test-users.md` | Test accounts |
| `e2e-scenarios.md` | The scenario tests against the real API |
| `admin-cockpit.md` | What each cockpit area reads |

## Questions that help the AI help you

- "What changed since it last worked?"
- "Show me the log line for reference ID <ID>."
- "Is this a code problem, a data problem or an outside service?"
- "What is the smallest change that makes it safe again?"
- "Which test would have caught this, and can you add it?"

## Afterwards

Ask the AI to write a short note into the vault: what happened, why, what was done, and which test now guards it. The next session, and the next person, will thank you.

:::quiz
Q: How do you undo a merged change?
A: With a revert pull request, which runs through the same checks before it is merged.
Q: Does a revert also undo a database migration?
A: No. A migration that ran needs a new migration that undoes it.
Q: A key was accidentally written into a file. What is the first step?
A: Treat it as leaked and rotate the key at the provider. Then remove it from the file.
:::
