# Legal-Texte · Bestand und Lücken

**Stand: 06.12.2026 · Kein Rechtsrat.**

> **Nachtrag 07.12.2026:** L8 (ohne Gast-Speicherdauer), L9 und L10 sind erledigt. L6 ist als Hinweis gelöst; ob ES/TR übersetzt werden, entscheidet die Rechtsprüfung. Alles Übrige liegt bei Demet: `uebergabe-demet-2026-12.md`. Neu dazugekommen ist L16 (Löschfrist für Gast-Sitzungen).

 Hier steht, was im Code liegt und was fehlt. Eine Wertung, ob ein Text rechtlich trägt, gehört in die anwaltliche Prüfung.

## 1 · Bestand

| Dokument | Route / Ort | Sprachen (Fließtext) | Zustand |
|---|---|---|---|
| Datenschutzerklärung (Nutzer) | `/privacy` · `LegalPages.tsx` `PrivacyPage` | DE, EN. ES/TR zeigen EN-Text unter übersetzten Überschriften | Inhalt da, Draft-Banner, nicht anwaltlich geprüft |
| Impressum | `/imprint` · `ImprintPage` | DE, EN (ES/TR: EN) | Inhalt da, Draft-Banner |
| Cookies & Speicher | `/cookies` · `CookiePage` + `STORAGE_KEYS` | DE, EN (ES/TR: EN) | Inhalt da, per Test gegen Code abgeglichen; Prüfauftrag `speicher-seite-2026-10-pruefauftrag.md` offen |
| Beta-Vereinbarung | `/terms` · `BetaAgreementPage`, Text aus `user_agreements` (`beta-2026-11`) | DE, EN, ES, TR | vollständig, versioniert, Annahme-Schritt `/beta-agreement` |
| AGB (Launch) | `TermsPage`, nicht geroutet | DE, EN | Gerüst: 8 von 12 Abschnitten nur `[PLACEHOLDER]` |
| Abrechnungsermächtigung (Anbieter) | Modal in `provider/ApplicationPage.tsx`, Text `providerws.json` `application.mandate` | DE, EN, ES, TR | Platzhaltertext seit 15.10., Prüfauftrag `zahlungsmandat-2026-10-pruefauftrag.md` offen |
| Anbietervereinbarung | Modal `provider_agreement`, Fassung `2026-09` | — | **kein Text** (siehe L1) |
| Datenschutzhinweise für Anbieter | Modal `privacy_notice`, Fassung `2026-09` | — | **kein Text** (siehe L1) |
| Kommerzielle Bedingungen | `commercial_terms`, laut Code bei der Tarifwahl | nicht geprüft | Ort der Anzeige noch verifizieren |

## 2 · Lücken, nach Gewicht

### Blocker vor öffentlichem Start

- **L1 · Anbieter nehmen Dokumente an, die es nicht gibt.** Das Annahme-Modal für `provider_agreement` und `privacy_notice` zeigt nur `application.agreements.intro` („Jede Annahme wird mit Fassung … festgehalten"). Einen Vertragstext gibt es weder im Code noch in `docs/`. Trotzdem wird die Annahme mit Fassung `2026-09`, Name und Funktion in `provider_agreement_acceptance` gespeichert. Diese Annahme belegt nichts. *Braucht: beide Texte in vier Sprachen, dann alle Anbieter neu annehmen lassen.*
- **L2 · AGB für den Launch.** Offen sind Konto, Entgelte/Reverse Charge, Pflichten, Haftung, Laufzeit, Änderungen, Recht/Gerichtsstand, dazu SLA-Fristen und Anbieter-Kriterien. Während der Beta deckt die Beta-Vereinbarung das ab.
- **L3 · Vertragspartner widerspricht sich.** Alle Seiten nennen „Demet Kale, Einzelunternehmerin, Bellevue WA". Geplant ist eine US-Gesellschaft, die Rechtsform (C-Corp oder S-Corp) ist offen (Demet, 07.12.2026). Eine deutsche Gesellschaft gibt es nicht. Der Zahlungsmandat-Prüfauftrag fragt ausdrücklich nach `[Betreiber]`. Impressum, Datenschutz-Verantwortliche, AGB, Mandat und Stripe-Konto müssen dieselbe Partei nennen.
- **L4 · EU-Vertreter (Art. 27 DSGVO).** Die Datenschutzerklärung stützt sich auf die Ausnahme „gelegentliche Verarbeitung". Eine Plattform, die sich gezielt an EU-Unternehmen richtet, verarbeitet aber laufend. Die Seite kündigt selbst eine Neubewertung vor dem Start an. *Braucht: Entscheidung + ggf. Vertreter benennen.*

### Vor dem Hosting-Umzug USA

- **L5 · Datenschutzerklärung nennt Frankfurt.** Hostinger Frankfurt, Supabase eu-central-1 und „Daten werden in Frankfurt gespeichert" stehen in DE und EN. Der Umzug ist entschieden (20.10., Google Cloud us-east4 + Supabase us-east-1), `deploy-staging.sh` deployt heute noch auf Hostinger. Beim Cutover müssen Abschnitt Verantwortliche, Empfänger und Drittlandtransfer (DPF/SCC) gleichzeitig geändert werden, ebenso Cookies → „Dritte" (Supabase Frankfurt).

### Inhaltliche Lücken in vorhandenen Texten

- **L6 · ES und TR haben keinen Fließtext.** `PrivacyPage`, `ImprintPage`, `CookiePage` prüfen nur `locale === 'de'`. Wer `/es/privacy` oder `/tr/privacy` öffnet, bekommt den englischen Text unter spanischen bzw. türkischen Überschriften. Das Draft-Banner auf ES/TR verspricht sogar, offene Punkte seien „im Text markiert".
- **L7 · Datenschutzerklärung deckt die Anbieterseite kaum ab.** Es fehlen u. a.: Bewerbungs- und Nachweisdaten, USt-IdNr. und deren Prüfung, Zahlungsdaten über Stripe (Karte, Off-Session-Belastungen), Kalenderdaten über Nylas, Buchungsdaten und SLA-Watchdog. Das ist genau der Inhalt des fehlenden `privacy_notice` (L1).
- **L8 · Datenschutzerklärung fehlt Pflichtangaben bzw. Aktualität.**
  - Passwort-Login (seit 28.11.) fehlt bei den Kontodaten.
  - Gast-Sitzungen vor der Registrierung (`ch360_guest_key`) werden serverseitig gespeichert. Das steht nur auf der Cookie-Seite, nicht unter „Welche Daten".
  - Matching/Ranking: Ein Hinweis zu Profiling bzw. automatisierter Entscheidung (Art. 13 Abs. 2 lit. f) fehlt, auch wenn er nur „findet nicht statt" lautet.
  - Pflicht zur Bereitstellung (Art. 13 Abs. 2 lit. e) fehlt.
  - Der Stand ist „Oktober 2026", die Inhalte haben sich seitdem geändert.
- **L9 · Impressum EN ohne „Verantwortlich für den Inhalt"** (DE hat § 18 MStV-Abschnitt, EN lässt ihn weg).
- **L10 · OS-Plattform-Link ist veraltet.** Die EU-Plattform zur Online-Streitbeilegung wurde am 20.07.2025 eingestellt (VO (EU) 2024/3228). Der Link und der Satz dazu sollten raus. Bei reinem B2B entfällt auch der VSBG-Hinweis, er schadet aber nicht.
- **L11 · Mandatstext ist Platzhalter.** Die Lead-Gebühr ist off-session gebaut und läuft auf Staging und Beta, beide im Stripe-Testmodus (Schlüssel `rk_test_`, geprüft 07.12.2026). Vor einem Live-Schlüssel muss der Text geprüft sein.

### Dokumente, die es gar nicht gibt

- **L12 · AVV/DPA für Kunden.** Kunden laden Geschäftsdokumente hoch. B2B-Kunden werden einen Auftragsverarbeitungsvertrag oder eine klare Rollenbeschreibung (Verantwortlicher vs. Auftragsverarbeiter) verlangen.
- **L13 · Rolle zwischen Plattform und Anbieter.** Anbieter erhalten Anfragedaten. Es fehlt eine Regelung, ob sie eigenständig Verantwortliche sind oder gemeinsam verantworten (Art. 26), samt Pflichten.
- **L14 · Unterauftragsverarbeiter-Liste.** Die Dienstleister stehen nur als Fließtext in der Datenschutzerklärung. Es gibt keine eigene, versionierte Liste mit Änderungsankündigung, wie sie ein DPA üblicherweise verweist.
- **L15 · Nutzungsrichtlinie (Acceptable Use).** Sie ist in den AGB als Platzhalter vorgesehen, ein eigener Text existiert nicht.

## 3 · Was stimmt (geprüft)

- Die Drittdienste im Backend (Stripe, Resend, Scaleway, Nylas EU) stimmen mit der Datenschutzerklärung überein. Gemini wird nicht mehr aufgerufen. Im Code steht nur noch Altbestand-Bezug (`gemini-embedding-001`, „Gemini-Altbestand").
- Die Modelle Mistral Small und Qwen3-Embedding stimmen mit dem Code überein.
- Das UI lädt keine externen Ressourcen. Erwähnt sind nur eur-lex/ec.europa.eu als Links.
- Die Cookie-Seite wird per Test (`LegalPages.storage.test.ts`) in beide Richtungen gegen die Speicher-Schlüssel abgeglichen.
- Die Registrierung verlinkt `/terms` und `/privacy`, der Footer verlinkt alle vier Seiten.
- Die Beta-Vereinbarung ist vollständig, versioniert und in vier Sprachen vorhanden.

## 4 · Vorschlag Reihenfolge

1. **L3** klären (wer ist Vertragspartner). Davon hängen L1, L2, L11 und das Impressum ab.
2. **L1 + L7** als ein Paket an die Rechtsprüfung, zusammen mit dem offenen Mandat (L11).
3. **Sofort ohne Anwalt machbar:** L9, L10, L8 (Passwort, Gast, Stand), L6 (ES/TR übersetzen oder ehrlich auf EN verweisen).
4. **L5** an den Cutover-Plan koppeln.
5. **L2, L4, L12–L15** vor dem öffentlichen Start.
