---
id: b4-data-security
title: Data, security and accounts
part: B
lead: Who can see what, how the doors are locked, and what keeps watch at night.
---

## Roles

| Role | Who | What they can do |
|---|---|---|
| Guest | Anyone, no account | Wizard and Risk Map, kept briefly under a random key |
| User | A business with a free account | Saved maps, full matching, booking |
| Provider | A member of a provider firm | The provider portal of their own firm |
| Admin | The team | The cockpit, reviews, decisions |
| Test account | Flagged by the server | Draft rules and the matching test mode |
| API client | A Global-plan provider's system | Its own leads after reveal |

The admin role and the test flag live in a part of the login token that **only the server** can set. A user cannot make themselves an admin by editing their profile.

## Logging in

Login runs through Supabase: email and password, or a magic link by email. Google login exists but is switched off in the beta. The API checks every request's token itself, including its tamper-proof signature.

*Analogy:* every visitor gets a badge that says which rooms they may enter. The guard checks the badge's seal, not what the visitor claims.

## The database

- One Postgres database per environment, run by Supabase.
- About 64 tables, built by **80 migrations**. A migration is a numbered change script. Replayed in order, they rebuild the database from nothing.
- **Row-level security** on at least 39 tables: each row has a lock, and only the right people get the key.
- **36 database test files** run on a throw-away database in every check.
- At every deploy, the API compares the expected list of migrations with the database. If the database is behind, the deploy turns red.

## Locks on the doors

- Magic links for provider actions are stored only as a fingerprint, work once and expire. A click only shows a page. The change happens on a confirm button, so email scanners cannot trigger it.
- Limits on request size and request rate.
- Error messages carry a code and a reference ID, never internal details.
- Payment, mail, calendar and AI keys live only on the server and in GitHub's secret store, never in the code. The repository is public, so this matters.

## Watching at night

| What | How often | It checks |
|---|---|---|
| Watchdog on the server | Every 5 minutes | Website, API, database, containers. Emails on change. |
| Watchers inside the API | Every 5 minutes | Reminders, expiring evidence, payments, deletions |
| System check from outside | Twice a day | Do database, Stripe, mail, calendar and AI still answer? |
| Scenario tests | After each Staging deploy and daily | Real test accounts walk real paths |
| Source drift | Weekly | VAT rates against the EU's official database |

Each log line carries a **reference ID** that travels from the browser to the server log, so one error can be traced end to end.

## Backups

- **Staging:** daily export of all tables, 14 kept.
- **Beta:** daily full database dump, encrypted. Only the public key is on the server. A restore was rehearsed in October 2026.

## Known gaps

- No automatic scanning for vulnerable dependencies.
- The code style check (lint) is not part of the automatic checks and currently shows two errors.
- No production environment, so no production monitoring yet.

:::quiz
Q: Why can a user not make themselves an admin?
A: The admin role lives in a part of the login token that only the server can write.
Q: What is a migration?
A: A numbered change script for the database. Replayed in order, all migrations rebuild the database.
Q: Where are secret keys kept?
A: On the server in protected files and in GitHub's secret store. Never in the code, which is public.
:::
