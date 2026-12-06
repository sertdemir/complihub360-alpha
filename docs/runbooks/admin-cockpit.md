# Runbook: Admin-Cockpit (Stand 06.12.2026)

Überarbeitung nach Figma-Seite „🛠 Admin Cockpit“. Code: `services/compliance-api/src/adminAreas.ts` (Lesemodelle), `apps/vs1-demo/ui/src/pages/admin/cockpit/` (Seiten).

## Datenbank

Migration `20261206000000_admin_cockpit_ops.sql`: `operating_costs`, `llm_usage`, `dependency_checks`, `watcher_runs`. RLS an, keine Policy, keine Personendaten.

| Umgebung | Stand |
|---|---|
| Staging (`kqylqwogxbiwpnomkzsn`) | eingespielt 06.12.2026 |
| Beta (`vwpcknwxtffybmagakxk`) | eingespielt 06.12.2026, ausgeliefert ab Beta-Lauf 77 (`03097d7b`) |

Die Migration ist rein additiv. Ältere API-Stände ignorieren die Tabellen; der neue Stand ohne Migration zeigt die Quellen als „nicht lesbar“ statt Zahlen zu erfinden.

## Umgebung (`/docker/complihub-api/.env`, Beta: `/docker/complihub-beta-api/.env`)

| Variable | Beispiel | Ohne sie |
|---|---|---|
| `ADMIN_FX_TO_EUR` | `USD=0.92` | Lead-Gebühren in USD fehlen in der EUR-Summe; das Cockpit nennt die Währung |
| `LLM_PRICE_EUR_PER_MTOK_IN` / `_OUT` | Preise laut Scaleway-Preisliste für `LLM_CHAT_MODEL` | Token ja, Betrag „—“ |
| `LLM_PRICE_EUR_PER_MTOK_EMBED` | Preis für `LLM_EMBED_MODEL` | Embeddings zum Chat-Eingangspreis |
| `LLM_MONTHLY_BUDGET_EUR` | `50` | keine Budget-Leiste |

Werte aus der aktuellen Preisliste übernehmen, nicht aus diesem Runbook — sie ändern sich. Der Kurs ist ein fester Buchungskurs, kein Tageskurs; bei Bedarf monatlich nachziehen.

Nach dem Eintragen: `docker compose up -d` im API-Ordner (die `.env` wird nur beim Start gelesen).

Build und Commit auf „System & Fehler“ kommen aus `api-build-info.json`, die `deploy-staging.yml` / `deploy-beta.yml` neben `index.cjs` legen. `APP_ENV` / `GIT_COMMIT_SHA` überschreiben das nur, wenn gesetzt.

## Prüfen

1. Als Admin `/de/admin` öffnen: Eingang und Puls laden, kein „nicht lesbar“-Banner.
2. `/de/admin/system`: nach spätestens einer Stunde erscheint der erste Streifen (`dependency_checks`), nach dem ersten Wächter-Takt die Takt-Zahl.
3. `/de/admin/privacy`: nach der ersten Assistenten-Anfrage Token in der Tabelle; mit Preisen ein Betrag.
4. `/de/admin/finance`: eine Ausgabe erfassen und wieder löschen → beide stehen im Audit (`operating_cost_added` / `_removed`).

## Noch ohne Quelle („Quelle fehlt“)

Uptime (externer Monitor), CI (GitHub), Monitoring-Umsatz (nur Status im Bestand), Affiliate, Leakage, Wizard-Schritte (Plausible), Upload-Gate (nur Server-Log).
