---
id: b5-idea-to-live
title: From idea to live
part: B
lead: Every change takes the same road, and every stop on it has a check.
---

## The road

:::diagram release
1. Idea: a wish, a tester's finding, a bug
2. Design: decided with the founder (canvas or direct, see Chapter C2)
3. Build: the AI writes the change on its own branch
4. Checks: 16 automatic steps must all pass
5. Review: the founder approves, the change is merged
6. Staging: updates itself and checks its health
7. Beta: updated by hand with this exact version
8. Memory: the AI writes the day's log and decisions into the vault
:::

## The words you need

| Word | Meaning |
|---|---|
| **Repository** | The project folder with its full history, on GitHub |
| **Branch** | A parallel copy for one change, so the main version stays clean |
| **Commit** | A saved step with a short message |
| **Pull request (PR)** | A request to take a branch into the main version, with the changes shown for review |
| **CI** | Continuous integration: the automatic checks that run on every pull request |
| **Merge** | Taking the change into the main version (`main`) |
| **Deploy** | Installing a version on a server |

## The 16 checks

Every pull request runs the same list. A red step stops the road.

- Safety of the server setup: the server may only receive finished builds, never run repository code.
- Tests of the AI guard rails and the helper scripts.
- Translations: the same keys in all four languages, none older than its English source.
- Design tokens match the shipped colours.
- Forbidden terms, and 17 approved texts that must stay word for word.
- The database: all 80 migrations replayed on a fresh database, then 36 test files.
- Building the code, type checks, all unit tests and component tests in a real browser.
- End-to-end tests: a robot clicks through the main flows.

:::callout warn Two known holes in the net
The type check command skips the web app. Only the full build catches its type errors, so the build must always run before a push. And the code style check (lint) is not part of CI at all.
:::

## Staging and Beta

:::diagram envs
Local: a copy on a computer, for building and trying things
Staging: internal, updates itself after every accepted change
Beta: closed, invited testers, updated by hand with a chosen version
Live: does not exist yet
:::

- **Staging** updates itself after every merge that touches the app, the API, the engine or the database. The finished build is copied onto the server, the API restarts first, its health and database state are checked, then the website follows. A last check from the internet confirms the right version is served.
- **Beta** uses the same steps with its own database and its own password wall per tester. It is started by hand with the exact version, so testers only see builds someone chose. Current rule: after a merge, Beta follows without asking, and findings from one test report go into one beta build.
- **Database changes are not applied by the deploy.** After a merge with a migration, the AI applies it to Staging and Beta through the Supabase connection, or hands the founder an SQL block to run.

## The memory

After every merge, the AI writes into the project memory, an Obsidian vault in its own repository: a daily log, technical notes, one note per decision, and single facts to remember. A check before every commit stops secrets, private email addresses and unfilled templates. Chapter C3 explains why this matters so much.

:::say When someone asks "how do you make sure nothing breaks?"
"Every change runs 16 automatic checks, including all database changes on a fresh database and a robot clicking through the main flows. Then a person approves it. It goes to an internal environment first, and only a chosen version reaches the testers."
:::

:::quiz
Q: What is a pull request?
A: A request to take a branch into the main version, with all changes shown for review and checked automatically.
Q: Which environment updates itself after a merge?
A: Staging. Beta is updated by hand with a chosen version.
Q: Why must the full build run before every push?
A: Because the type check command skips the web app. Only the build catches its type errors.
:::
