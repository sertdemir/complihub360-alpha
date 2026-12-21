# Rechtstexte · Übergabe an Demet

**Stand: 07.12.2026 · Absender: CompliHub360 (Produkt/Technik) · Empfängerin: Demet, für die Rechtsprüfung · Grundlage: `legal-texte-audit-2026-12.md`**

> Kein Rechtsrat. Dieses Blatt listet, was an den Rechtstexten offen ist und eine Entscheidung oder einen Text von dir bzw. der Rechtsprüfung braucht. Was ohne Anwalt ging, ist erledigt (Abschnitt 4).

## 1 · Zuerst: eine Frage, an der alles hängt

**L3 · Wer ist Vertragspartner?** Impressum, Datenschutzerklärung, Beta-Vereinbarung und AGB-Entwurf nennen heute „Demet Kale, Einzelunternehmerin, Bellevue WA". Das bleibt so, bis du den Vertragspartner für den Launch bestätigst. Die Rechtsform (C-Corp oder S-Corp) ist noch offen, eine deutsche Gesellschaft gibt es nicht. Der Mandats-Prüfauftrag fragt ebenfalls nach `[Betreiber]`.
*Wir brauchen:* deine Bestätigung der Partei, ab wann sie auftritt, mit Name, Anschrift, Register und Vertretung. Bis dahin tragen wir keine künftige Gesellschaft als Vertragspartner ein. Danach ziehen wir alle Seiten, das Mandat und das Stripe-Konto in einem Schritt nach.

## 2 · Blocker vor dem öffentlichen Start

| # | Thema | Was fehlt | Was wir zurückbrauchen |
|---|---|---|---|
| **L1** | Anbietervereinbarung + Datenschutzhinweise für Anbieter | Anbieter „nehmen" beide in der Bewerbung an (Fassung `2026-09`, mit Name und Funktion gespeichert). Einen Text dazu gibt es nicht: Das Fenster zeigt nur einen Satz zur Protokollierung. Die gespeicherten Annahmen belegen deshalb nichts. | Beide Texte. Wir hinterlegen sie in vier Sprachen und lassen alle Anbieter neu annehmen. Inhalt der Datenschutzhinweise siehe L7. |
| **L2** | AGB für den Launch | Die Seite liegt als Gerüst vor (nicht verlinkt). 8 von 12 Abschnitten sind Platzhalter: Konto, Entgelte/Reverse Charge, Pflichten, Haftung, Laufzeit, Änderungen, Recht/Gerichtsstand; dazu SLA-Fristen und Kriterien für Anbieter. | Ausformulierte Abschnitte. Die vier beschreibenden Abschnitte (Leistung, keine Beratung, Anbieter, Monitoring) bitte mitprüfen. |
| **L4** | EU-Vertreter (Art. 27 DSGVO) | Die Datenschutzerklärung stützt sich auf die Ausnahme „gelegentliche Verarbeitung". Eine Plattform, die sich gezielt an EU-Unternehmen richtet, verarbeitet aber laufend. Die Seite kündigt die Neubewertung vor dem Start selbst an. | Entscheidung. Falls ein Vertreter nötig ist: wer, ab wann. |
| **L11** | Abrechnungsermächtigung | Der Mandatstext ist seit 15.10. Platzhalter. Die Lead-Gebühr ist off-session gebaut und läuft auf Staging und Beta, beide nur im Stripe-Testmodus (geprüft 07.12.2026). Eine Live-Umgebung gibt es nicht. Prüfauftrag liegt vor: `zahlungsmandat-2026-10-pruefauftrag.md`. | Antworten auf die sieben Prüffragen + freigegebener Text. |

## 3 · Weitere offene Punkte

- **L5 · Hosting-Umzug USA.** Die Datenschutzerklärung nennt Frankfurt (Hostinger, Supabase eu-central-1). Der Umzug zu Google Cloud us-east4 und Supabase us-east-1 ist entschieden, aber noch nicht umgesetzt. *Wir brauchen:* die Transfergrundlage für die neue Lage (DPF, SCC oder beides) und ob sich am Text „Verantwortliche" etwas ändert. Den Text tauschen wir am Tag des Umzugs.
- **L6 · Spanisch und Türkisch.** Datenschutz, Impressum und Cookies stehen auf /es und /tr noch auf Englisch. Die Seiten sagen das jetzt oben ausdrücklich. *Frage:* Sollen wir übersetzen, sobald die DE/EN-Fassung geprüft ist, oder bleibt Englisch maßgeblich? Übersetzte Rechtstexte müssten mitgeprüft werden.
- **L7 · Datenschutz für Anbieter.** Die Erklärung beschreibt die Nutzerseite. Für Anbieter fehlen: Bewerbungs- und Nachweisdaten, USt-IdNr. und deren Prüfung, Karte und Belastungen über Stripe, Kalender über Nylas, Buchungsdaten, Fristüberwachung. Das gehört in die Datenschutzhinweise für Anbieter (L1).
- **L16 · Speicherdauer für Gast-Sitzungen (neu).** Wer vor der Registrierung ein Ergebnis speichert, hinterlässt Wizard-Antworten unter einer Zufallskennung. Eine Löschfrist für nie übernommene Gast-Sitzungen gibt es weder im Code noch in der Erklärung. *Wir brauchen:* eine Frist (Vorschlag aus Produktsicht: 90 Tage nach der letzten Änderung, wie bei Dokumenten). Wir bauen dann die Löschung und nennen die Frist.
- **Speicher-Seite.** Der Prüfauftrag liegt seit 23.10. vor (`speicher-seite-2026-10-pruefauftrag.md`): Ist jeder Eintrag im Browser „unbedingt erforderlich"?

## 3a · Dokumente, die es noch gar nicht gibt

- **L12 · AVV/DPA für Kunden.** Kunden laden Geschäftsdokumente hoch. B2B-Kunden werden einen Auftragsverarbeitungsvertrag verlangen, oder eine klare Aussage, dass wir Verantwortliche sind.
- **L13 · Rolle Plattform ↔ Anbieter.** Anbieter erhalten Anfragedaten. Sind sie eigenständig verantwortlich oder gemeinsam mit uns (Art. 26)? Was folgt daraus für die Anbietervereinbarung?
- **L14 · Liste der Unterauftragsverarbeiter.** Heute stehen die Dienstleister nur im Fließtext. Ein DPA verweist üblicherweise auf eine eigene, versionierte Liste mit Ankündigung von Änderungen.
- **L15 · Nutzungsrichtlinie.** In den AGB als Platzhalter vorgesehen, als Text nicht vorhanden.

## 4 · Bereits erledigt (07.12.2026, ohne Anwalt)

- **Impressum:** Link zur OS-Plattform entfernt. Die EU hat die Plattform am 20.07.2025 eingestellt. Die englische Fassung nennt jetzt wie die deutsche den Verantwortlichen nach § 18 Abs. 2 MStV.
- **Datenschutzerklärung (DE, EN):**
  - Passwort ergänzt (nur als Hash beim Anmeldedienst).
  - Gast-Sitzungen ergänzt.
  - Hinweis ergänzt, dass keine Pflicht zur Bereitstellung besteht (Art. 13 Abs. 2 lit. e).
  - Hinweis ergänzt, dass Risk Map und Anbieter-Vorschläge automatisiert berechnet werden, aber keine automatisierte Entscheidung nach Art. 22 sind (lit. f).
  - Stand auf Dezember 2026 gesetzt.
- **ES/TR:** Hinweis, dass der Text nur auf Englisch und Deutsch vorliegt. Der englische Text ist für Screenreader als Englisch ausgezeichnet.

Alle Texte tragen weiter den Hinweis „ohne anwaltliche Prüfung" und gehören in dieselbe Prüfung.
