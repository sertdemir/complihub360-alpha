# Anbieter-Personas v2 – Abbildung im Testmodus (18.12.2026)

Quelle: Vorgabe der Fachprüfung „Anbieter-Personas für den Beta-Matchingtest", Fassung 2.0 vom 17.12.2026.
Lader: `supabase/test-data/matching_personas_v2.sql` (nur Beta/Staging, nur Testmodus, Schlüssel `test-fiktiv-v2-…`).

## Abbildung

Je Profil sind Leistungscode und Land einzeln hinterlegt. Details stehen nur, wo das Modell ein Feld hat:
Handlung (`actions`), Dokumentart (`document_types`), Produktgruppe (`product_groups`) und Vertragspaare (`document_actions`).
Länderkürzel folgen dem Modell: GB steht als `UK`.

## Nicht prüfbar (Wizard ordnet im Testmodus keine Leistung zu)

Die Profile sind angelegt, der Wizard erzeugt für diese Antworten aber noch keinen Code. Neue Zuordnungen erst nach Bestätigung der Fachprüfung.

- TAX-C, TAX-E, TAX-F: Unternehmenssteuer, Sales Tax, Lohnsteuer (Codes gelten nur bei VAT/GST)
- EPR-A, EPR-B (Meldung), EPR-C–F: Meldung vorbereiten, Anforderungen prüfen
- ENV-B, ENV-D, ENV-E (Beratung): Stoffberatung
- DAT-C, DAT-D, DAT-F, DAT-G: Betroffenenanfragen, Datentransfer, DPO
- COR-A, COR-B (Jahresbericht): laufende Meldungen (C10)
- PRD-A–D: Vertretung, Prüfung, Beratung, Dokumente
- LEG-F: Rechtsberatung je Land ist als Code angelegt; die fachlichen Schwerpunkte je Land sind kein Feld

## Nicht getrennt speicherbar

- PRD-D: Produktgruppe je Land (NL andere Gruppe als GB) – Feld bleibt leer, also „nicht bestätigt"
- PRD-A: „gewöhnliche Verbraucherprodukte" als `household_products_or_furniture` angenommen
- ENV-02: Gefahrenetikett ist eine eigene Leistung, kein Dokumentdetail – ENV-A wird dort kein Treffer statt Option
- MKT-02: Umgebung Website/App ist kein Feld
- LEG-C: EUIPO ist kein Land
- LOG: Richtung Einfuhr/Ausfuhr ist am Anbieter nicht speicherbar (bleibt „nicht bestätigt")
- TAX-E/COR-B: Bundesstaat und Rechtsform sind keine Felder
