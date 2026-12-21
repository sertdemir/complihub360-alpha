---
id: c4-repository-map
title: Map of the repository
part: C
lead: Where things live, what is alive, and what you can leave alone.
---

## The living parts

| Path | What it is |
|---|---|
| `apps/vs1-demo/ui/` | **The web app.** Pages in `src/pages/`, building blocks in `src/components/`, texts in `public/locales/{en,de,es,tr}/` |
| `services/compliance-api/` | **The API.** All server logic, in one program |
| `packages/compliance-engine/` | **The rule engine.** Markets, obligations, VAT, packaging and storage rules, with tests |
| `services/redaction/` | The redaction library |
| `packages/types/` | Shared type definitions |
| `supabase/migrations/` | The 80 database changes, in order |
| `supabase/tests/database/` | The database tests |
| `.github/workflows/` | CI, deploys and timed jobs |
| `scripts/` | Check scripts and helpers (translations, tokens, terminology, beta access) |

## The knowledge

| Path | What it is |
|---|---|
| `CLAUDE.md` | The AI briefing |
| `.agents/rules/` | Binding rules |
| `.knowledge/memory/` | Condensed knowledge nodes, starting with `INDEX.md`. The DNA is `KN-BRAND-001` |
| `.knowledge/vault/` | Original documents, unchangeable, with checksums |
| `docs/decisions/` | Architecture decision records, ADR-0001 to 0011 |
| `docs/runbooks/` | Step-by-step guides for operations |
| `docs/api/openapi.yaml` | The description of the API |
| `docs/wizard/` | The Question Bank |
| `docs/handbook/` | **This handbook** |
| `GoogleDrive_Docs/` | Early product requirements. Partly outdated, see Chapter C7 |

## The AI's workbench

| Path | What it is |
|---|---|
| `.claude/settings.json` | Permissions and hook wiring |
| `.claude/hooks/` | The guard hooks, with a README |
| `.claude/agents/` | The project helper `silent-failure-hunter` |
| `.claude/skills/` | Skills: `compass`, `uxui-architect`, `svg-icon-builder`, Stripe skills |
| `plugins/complihub-loops/` | Loop and gauntlet workflows for repeated build-check cycles |

## Three things called "vault"

| Name | Where | Content |
|---|---|---|
| **Obsidian vault** | Repository `complihub360-vault`, folder `Complihub360/` | The project memory |
| **`.knowledge/vault/`** | This repository | Unchangeable original documents |
| **Raw / Sanitized vault** | `packages/storage` | Runtime storage for customer documents (placeholder today) |

Customer data belongs only in the third, never in the first two.

## The vault's structure

`00 Start` home · `02 Strategie` strategy · `03 Produkt` product · `04 Design` · `05 Technik` technical notes · `07 Entscheidungen` decisions with a log · `08 Daily` session logs · `10 Tasks` · `11 Claude Memory` single facts · `12 Repo-Referenz` read-only mirror · `13 Templates` · `15 DNA`. Most notes are in German. Notes link with `[[wikilinks]]`.

## Leave alone (history)

`.agent/`, `.kiro/`, `automations/n8n/`, `stitch_exports/`, `tailkits-ui/`, `ui/design-system`, empty folders in `services/` and `infra/`, `render.yaml`, the root `Dockerfile`s, the loose `*.py` and `update_*.js` scripts in the root, `packages/agent-core` and its neighbours.

## Commands worth knowing

You will rarely run these yourself, but you will see the AI run them.

```bash
npm ci               # install everything after a fresh clone
npm run dev:ui       # the web app on your machine
npm run build        # build everything, includes the web app's type check
npm run test         # all unit tests
npm run i18n:check   # same keys in every language
npm run db:test      # migrations and database tests on a fresh database
```

## Rebuilding this handbook

The handbook is generated from the Markdown files in `docs/handbook/chapters/`. To change it, edit a chapter (or ask an AI to), then run:

```bash
node docs/handbook/build.mjs
```

The result is `docs/handbook/CompliHub360-Handbook.html`, one file with everything embedded. Screenshots live in `docs/handbook/assets/`, diagrams in `docs/handbook/diagrams.mjs`.

:::quiz
Q: Where are the texts of the web app stored?
A: In `apps/vs1-demo/ui/public/locales/`, one folder per language.
Q: Which of the three "vaults" may hold customer data?
A: Only the raw and sanitized runtime storage in `packages/storage`. Never the Obsidian vault or `.knowledge/vault/`.
Q: How do you rebuild this handbook after changing a chapter?
A: Run `node docs/handbook/build.mjs`. It writes `CompliHub360-Handbook.html`.
:::
