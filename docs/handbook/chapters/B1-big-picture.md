---
id: b1-big-picture
title: The big picture
part: B
lead: One web app, one back office, a filing cabinet and a few specialised couriers.
---

## The system at a glance

:::diagram system
Browser: the web app the user sees, in four languages
Server in Frankfurt (one rented machine, "VPS"):
  - web server: delivers the website files
  - API: the back office that does all the thinking
Outside services, each for one job:
  - Supabase: database, logins, file storage
  - Scaleway (Paris): the AI model for the assistant
  - Stripe: payments (test mode)
  - Resend: emails
  - Nylas: provider calendars
GitHub: where the code lives, gets checked and is shipped from
:::

## The same picture as a shop

| Part | Analogy | Technical name |
|---|---|---|
| What you see in the browser | The shop front | Web app (React) |
| Where the work happens | The back office with labelled counters | API (`compliance-api`) |
| Where data is kept | A locked filing cabinet, with a lock on every drawer | Supabase (Postgres database) |
| The rule books | Binders on the back-office shelf | Rule engine (`compliance-engine`) |
| Outside helpers | Couriers, each called for one job | Stripe, Resend, Nylas, Scaleway |
| The workshop | Where new parts are built and inspected | GitHub with automated checks |

## The pieces, briefly

**The web app.** Built with React, a toolkit of reusable building blocks for screens. It shows the wizard, the Risk Map and the three workspaces (business, provider, admin). It talks to the database only to log in. Everything else goes through the API.

**The API.** One program that answers every request: build a Risk Map, search providers, book, charge, send emails, run the admin views. Inside it run small timed helpers called **watchers**, which every few minutes send reminders, check expiring evidence, reconcile payments and delete old logs.

**The rule engine.** A library of rules written as code: which obligation applies, in which market, under which facts. It is **deterministic**: the same answers always give the same Risk Map. No AI is involved.

**The database.** Supabase provides a Postgres database, logins and file storage. There are two separate projects, one for Staging and one for Beta. Every table has row-level security, a lock that only opens for those entitled to the data.

**Outside services.** Each one does exactly one job and is called only for it.

## What really runs, and what is history

The repository is larger than the product. Over the year, several approaches were tried and abandoned. They are still in the folders.

| Runs | History |
|---|---|
| The web app (`apps/vs1-demo/ui`) | Empty service folders from an earlier plan with many small services |
| The API (`services/compliance-api`) | An older "agent" chain that does simple keyword checks, bundled but unused |
| The rule engine (`packages/compliance-engine`) | A storage package with placeholder code only |
| The redaction library (`services/redaction`) | Automation blueprints for a tool called n8n, never deployed |
| | Configuration for two earlier hosting services, Render and Railway |

:::callout note Why the web app is called "vs1-demo"
It started as "vertical slice 1 demo", a first prototype. It grew into the real product, and the folder name stayed. Renaming it is on the list of known debt.
:::

## A request, end to end

A user clicks "See my Risk Map":

1. The browser sends the answers to the API.
2. The API passes them to the rule engine, which returns the rows.
3. The API asks the database which providers are matchable for those markets and services, and orders them.
4. The API sends back the map and the anonymous provider cards.
5. The browser draws the screen.

No AI was involved, and nothing left Europe.

:::quiz
Q: Which part of the system decides what appears on the Risk Map?
A: The rule engine, called by the API. It is deterministic and uses no AI.
Q: Does the browser talk directly to the database?
A: Only for logging in. All data goes through the API.
Q: Why are there empty folders like `services/matching-service`?
A: They are left over from an earlier plan with many small services. Their work now lives in the one API.
:::
