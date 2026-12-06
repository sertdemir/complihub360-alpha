# CompliHub360 — Projektkontext für Claude

CompliHub360 ist eine Orchestrator-Plattform für Compliance: Sie macht aus unstrukturiertem Compliance-Bedarf strukturierte Problemdefinitionen, belegte Informationen und passende Provider-Optionen. npm-Workspaces-Monorepo, Node ≥ 22.12, TypeScript.

---

# Die DNA gilt immer

CompliHub360 verkauft nicht Compliance-Services, sondern **Vertrauen**. Vor jeder Entscheidung, die ein User spüren wird, gilt:

> **Does this decision make the user feel that CompliHub360 is still always on their side?**

Kurzfassung: **Always on your side.** · Trust is our product. · Experience is how trust is delivered. · Voice: Professional first. Human always.

## Harte Grenzen — nicht abwägbar

Diese sind keine Filterfragen, sondern Blocker. Ein Verstoß ist ein Grund, die Arbeit zu stoppen:

- **Angst wird nie zur Conversion eingesetzt.** Dringlichkeit ist keine Verkaufstaktik.
- **We do not create needs. We identify them.** Optionale kommerzielle Chancen werden nie als Compliance-Pflicht dargestellt.
- Die AI gibt sich **nie** als Anwältin, Steuerberaterin, Zollspezialistin oder andere menschliche Fachperson aus.
- Unsicherheit wird nie hinter selbstsicherer Sprache versteckt — lieber die Grenze benennen.
- Respekt und Tonalität variieren **nie** nach Unternehmensgröße oder kommerziellem Wert.
- Es wird nie Reibung erzeugt, um den Zugang zu einem Menschen zu verhindern.
- Keine Hype-Sprache („revolutionary", „game-changing", „#1", „ultimate"). *Let the experience create the wow.*

> **Never make the user feel small so CompliHub360 can feel smart.**

## Wann du den vollen Knoten laden musst

Berührt die Aufgabe eines dieser Dinge, lies **vor** der Umsetzung
[`.knowledge/memory/nodes/KN-BRAND-001-complihub360-dna.md`](.knowledge/memory/nodes/KN-BRAND-001-complihub360-dna.md)
und prüfe gegen den Decision Filter:

Copy und Microcopy · Wizard (Fragen, Reihenfolge, Abbruchpunkte) · Risk Map (Darstellung, Dringlichkeitssprache) · Ranking und Matching · AI-Verhalten (Prompts, Antworten, Handoff) · Monetarisierung (Paywalls, Upsells, CTAs) · Registrierung und Gating · Provider-Policies

**Im Zweifel: prüfen.** Eine überflüssige Prüfung kostet Minuten, eine ausgelassene kostet Vertrauen.

Nicht ausgelöst durch: Refactorings ohne Verhaltensänderung, Build- und CI-Konfiguration, Tests, Dependency-Updates, Typ- und Lint-Korrekturen.

## Bei Konflikt

Widerspricht ein Spec, ein Ticket oder bestehender Code der DNA, **gewinnt die DNA** — den Widerspruch benennen und die andere Stelle korrigieren, statt ihn still zu umgehen.

**Einen DNA-Konflikt nie selbst auflösen.** Nicht befinden, ein Verstoß sei „vertretbar", „temporär" oder „durch Geschäftsinteresse gedeckt" — das ist die eine Entscheidung, die beim Menschen liegt. Stoppen, den Widerspruch benennen (welcher Filterpunkt, welche Stelle), eskalieren.

Regelwerk: [`.agents/rules/dna-decision-filter.md`](.agents/rules/dna-decision-filter.md) · Begründung: [ADR-0002](docs/decisions/ADR-0002-dna-as-binding-agent-rule.md)

## Wenn du Subagenten einsetzt

Subagenten erben diese Datei **nicht** zuverlässig — in der Remote-Umgebung erhalten sie empirisch gar keinen Projektkontext (geprüft 2026-08-20 mit `general-purpose`). Delegierst du eine Aufgabe aus dem Auslöserkatalog oben, gib die harten Grenzen und den Pfad zu `KN-BRAND-001` **explizit im Prompt mit**. Sonst arbeitet der Subagent ohne DNA.

Eigene Projekt-Agenten unter [`.claude/agents/`](.claude/agents/) tragen diesen Block deshalb fest im Prompt (z. B. `silent-failure-hunter`). Wer einen neuen Agenten anlegt, gibt ihm denselben Block mit.

---

# Privacy — ebenfalls nicht verhandelbar

Die Privacy-Architektur ist deterministisch und der AI immer vorgelagert. Details in [`.agents/rules/`](.agents/rules/):

- **Nie Rohdaten an eine AI.** Ein `raw://`-Ref oder Roh-Buffer darf keinen AI-Endpoint erreichen — nur `sanitized_storage_ref`.
- **Redaction bleibt deterministisch.** Regex und feste Heuristiken zur PII-Erkennung, keine LLMs oder probabilistischen Modelle.
- **Grenzübertritte werden auditiert** (Raw speichern, Sanitized speichern, Sanitized an AI, Retention-Löschung).
- Kundendokumente und PII gehören ausschließlich in die Laufzeit-Vaults (`packages/storage`, Zonen C/D) — **niemals** ins Repository.

---

# Arbeitskonventionen

## Design

- **"Gradient"** (Nutzer-Vokabular, Festlegung 2026-08-25): Sagt der Nutzer
  "Gradient" / "der Verlauf", ist IMMER genau diese Farbkombination gemeint —
  `linear-gradient(165deg, #EAF3F1 0%, #DDECE8 55%, #E9E4D3 100%)`
  (Petrol- zu Gold-Tint). Sie liegt unter den Showcase-Panels der Homepage
  (EntryDoorDemo, RiskMapShowcase) und ist der Konsistenzanker für alle
  weiteren getönten Flächen. Keine Varianten erfinden.
- **FAQ** (Festlegung 2026-08-28): Es gibt genau EINE FAQ-Komponente auf der
  Site — die geteilte `FaqList` aus `components/home/HomeFaq.tsx`
  (Chevron-Disclosure, single-open, erste Frage standardmäßig offen). Jede
  Fläche, die eine FAQ bekommt, nutzt sie; keine Parallel-Implementierungen
  bauen. Thematische Tabs (wie auf der Startseite) sind Sache des Aufrufers,
  nicht der Liste.
- **Redesign-Workflow** (Festlegung 2026-08-28): Bei einer Seiten-Überarbeitung
  oder einer neuen Seite ZUERST die ganze Seite durchgehen und für ALLE
  Sektionen je drei Varianten in EINEM Canvas abbilden — nicht Sektion für
  Sektion nachliefern. Der Nutzer geht dann alles in einem Durchgang durch und
  nennt seine Wahl je Sektion; erst danach wird ausgerollt.
- **UI-Workflow** (Festlegung 2026-09-22): Neue Screens und Komponenten
  entstehen in dieser Reihenfolge, keine Stufe wird übersprungen:
  1. **Canvas der Session** (Artifact) zum Bearbeiten und Anpassen — nach
     dem Redesign-Workflow oben, bis der Nutzer abnimmt.
  2. **Figma**: erst nach der Abnahme den finalen Screen aufbauen, mit
     Compass-Komponenten und -Variablen.
  3. **Lokal** ausrollen (Feature-Branch, `npm run dev:ui`, Screenshots) —
     dann Review durch den Nutzer.
  4. **Staging** erst nach diesem Review.
  Backend-Anteile dürfen parallel zu 1–2 entstehen; der UI-Rollout wartet.

## Ansprache

- **Du, nicht Sie** (Festlegung 2026-08-29). Der Nutzer und Claude duzen sich.
  Gilt für Chat-Antworten; Produkt-Copy und Oberflächentexte bleiben davon
  unberührt — die siezen weiter.

## Vault-Log (Festlegung 2026-09-01)

- Das Projekt-Gedächtnis liegt im Obsidian-Vault-Repo
  **`sertdemir/complihub360-vault`**, Haupt-Vault im Ordner
  `Complihub360/` (1:1 vom Mac importiert; Konvention im dortigen README).
- **Nach jedem Merge in dieses Repo** schreibt Claude dort fort und
  pusht direkt auf `main` des Vault-Repos — kein PR-Umweg:
  Sitzungs-Log → `08 Daily/JJJJ-MM-TT Kurztitel.md` · Doku →
  `05 Technik/` + Wikilink in der Technik-MOC · Entscheidungen → eine
  Notiz je Entscheidung in `07 Entscheidungen/` (Template
  `13 Templates/Entscheidung.md`) + Zeile oben im Entscheidungslog ·
  Merk-Fakten → `11 Claude Memory/` (eine Notiz = ein Fakt).
- Frontmatter wie in den Vault-Templates, Wikilinks statt Pfade.
  Keine Secrets, keine personenbezogenen Daten.
- **Prüf-Hook aktivieren, bevor du schreibst** (Festlegung 2026-12-06): Ein
  frischer Klon kennt den Pre-Commit-Hook des Vaults nicht. Direkt nach dem
  Klonen im Vault-Repo einmal `git config core.hooksPath .githooks` ausführen.
  Der Hook (`scripts/check_notes.py`) stoppt Commits mit Secrets, E-Mail-Adressen
  außerhalb von `.notes-check.json` und nicht gefüllten Template-Feldern. Meldet
  er einen Fehler: die Notiz korrigieren, nie mit `--no-verify` umgehen. Ein
  GitHub-Workflow prüft jeden Push zusätzlich, aber erst danach.

---

# Wo was liegt

| Pfad | Inhalt |
|---|---|
| [`.knowledge/memory/INDEX.md`](.knowledge/memory/INDEX.md) | **Einstieg ins Projektwissen** — Register aller Wissensknoten |
| `.knowledge/vault/` | kanonische Originale, unveränderlich, mit SHA-256 |
| `GoogleDrive_Docs/` | Produkt-, User- und Feature-Anforderungen (Vision, Personas, Flows, Ranking, Monetarisierung) |
| `docs/decisions/` | Architecture Decision Records |
| `docs/api/openapi.yaml` | maßgeblich für Backend und Services |
| `.agents/rules/` | bindende Regeln für Agenten |
| `.tickets/` | Ticket-Lifecycle (`doing` → `review` → `done`) |
| `.claude/hooks/` | Guard-Hooks für Claude Code (Git-Hooks, geschützte Configs/Regeln, Privacy-Gate, UI-Typecheck) — Übersicht im README dort |
| `.claude/agents/` | Projekt-Subagenten mit festem DNA- und Privacy-Block |
| `.claude/settings.json` → `permissions.allow` | MCP-Aufrufe ohne Rückfrage: **alle** Supabase- und Figma-Tools (Server-Regeln `mcp__Supabase` / `mcp__Figma`, Festlegung 2026-12-05 durch den Nutzer — auch schreibende wie `execute_sql`, `apply_migration`, Branches, Edge-Deploy, `use_figma`; sie ändern Beta/Staging bzw. Figma-Dateien direkt, also vorher im Chat ankündigen) sowie Scaleway (alle 41 Tools des nur lesend gestarteten Servers aus `.mcp.json`, Runbook `docs/runbooks/scaleway-mcp.md`). Greift nur in Sessions, die von einem Branch mit diesem Stand starten. |

## Drei Dinge heißen „Vault" — sie sind nicht dasselbe

| Was | Wo | Inhalt |
|---|---|---|
| **Obsidian-Vault** „Complihub360" | Repo `sertdemir/complihub360-vault`, Ordner `Complihub360/` | das laufende Projekt-Gedächtnis: Sitzungen, Entscheidungen, Technik, Merk-Fakten (siehe Vault-Log oben) |
| **`.knowledge/vault/`** | dieses Repo | kanonische Original-Dokumente, unveränderlich, mit Prüfsumme |
| **Raw / Sanitized Vault** | `packages/storage` | Laufzeit-Speicher für **Kunden**dokumente (Zonen C/D) |

Kundendaten und PII gehören ausschließlich in den dritten — **niemals** in die ersten beiden.

Der Obsidian-Vault ist das *laufende* Gedächtnis und lebt in seinem eigenen Repo; `.knowledge/` hält die *kanonischen* Grundlagendokumente dort, wo CI und Remote-Sessions sie lesen können.

# Befehle

```bash
npm run typecheck    # tsc über alle Workspaces
npm run test         # Tests über alle Workspaces
npm run lint         # eslint (.ts/.tsx)
npm run build        # Build über alle Workspaces
npm run dev:ui       # UI (@vs1-demo/ui)
npm run dev:service  # API (@complihub/compliance-api)
npm run i18n:check   # Übersetzungen prüfen (Schlüsselparität)
npm run i18n:stale   # Übersetzungen älter als ihr EN-Text? Nach jeder Copy-Änderung: npm run i18n:stamp
npm run terminology:check  # verbotene Begriffe in den Sprachdateien
npm run db:test      # Migrationen + pgTAP gegen eine Wegwerf-Datenbank
npm run hooks:test   # Tests der Guard-Hooks unter .claude/hooks/
```

> `npm run db:test` braucht ein laufendes Postgres 16 mit `pgtap` und `vector`
> (`apt install postgresql-16-pgtap postgresql-16-pgvector`) und respektiert
> `PGHOST`/`PGPORT`/`PGUSER`/`PGPASSWORD`. Er spielt **alle** Migrationen in
> Reihenfolge ein — ein Lauf beantwortet damit auch die Frage, ob sich der
> Stand von Staging noch aus dem Repo herstellen lässt.

CI (`quality-gates`) läuft bei jedem PR gegen `main`. Vor dem Push mindestens `typecheck` und `test` lokal grün haben.

> `npm run typecheck` deckt **die UI gar nicht ab** — `@vs1-demo/ui` hat kein
> `typecheck`-Skript, `--if-present` überspringt den Workspace still. Ein
> Typfehler irgendwo unter `apps/vs1-demo/ui/src/` (Quelltext wie Tests) fällt
> erst bei `npm run build` auf, wo `npx tsc` läuft. Wer bei UI-Änderungen nur
> `typecheck` fährt, hält einen roten Build für grün. (Nachgemessen 2026-09-22:
> ein falscher Prop-Typ in `ResultsRiskMap.tsx` — `typecheck` 0 Fehler, `build` rot.)
> In Claude-Code-Sessions fängt das jetzt der Hook `.claude/hooks/ui-typecheck.mjs`
> nach jedem Edit unter `apps/vs1-demo/ui/src/` ab. Vor dem Push bleibt
> `npm run build` trotzdem Pflicht: Der Hook sieht keine Änderungen über Bash.
