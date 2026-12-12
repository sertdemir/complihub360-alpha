# Testprofile für die Matching-Abnahme (isolierter Testmodus)

Stand 12.12.2026. Alle Profile sind **fiktiv**, in den Daten als Test gekennzeichnet und nicht buchbar. Sie erscheinen nur in der Suche eines gekennzeichneten Testkontos auf Staging und Beta. Normale Anfragen, auch als Gast, sehen sie nie; echte Profile sind nicht geändert.

Auf der Anbieterkarte steht im Testmodus „Testprofil (fiktiv): <Name>".

## Was der Testmodus prüft

- Leistung je Land über die vorbereiteten, **nicht freigegebenen** Zuordnungen (siehe `zuordnung-karte-fuer-karte-2026-12-12.md`). Außerhalb des Testmodus bleibt allein die USt-Registrierung aktiv.
- Jede Leistung gegen ihr eigenes Land.
- Paket und Fracht je **gerichteter Strecke**. DE → UK bestätigt weder UK → DE noch DE → US; eine Paket-Strecke bestätigt keine Fracht.
- Handlung, Dokumentart, Personen- und Produktgruppe gegen das, was das Profil **für die angefragte Leistung** hinterlegt hat. Drei Zustände: hinterlegt, nicht hinterlegt (keine Ablehnung), nicht geprüft (das Profil hat dazu nichts hinterlegt).
- Ein vollständiger Treffer entsteht nur, wenn jede angefragte Leistung, jede Strecke und jede angefragte Angabe bestätigt bzw. hinterlegt ist.

Noch **nicht** prüfbar:
- Die Handlung bei Produktkennzeichnung (R08): Dafür gibt es kein Anbieterfeld. Sie steht immer als „nicht geprüft".

## Profile und Freigaben

| Profil | Freigegebene Leistung (Code) | Land | Hinterlegte Angaben, Strecken | Zweck |
|---|---|---|---|---|
| TEST · Steuer A | `tax-vat.registrations` | DE | – | Positivkontrolle: USt-Registrierung in DE bestätigt |
|  | `tax-vat.returns` | DE | – |  |
| TEST · Steuer B | `tax-vat` | DE | – | Nur Bereichsfreigabe in DE, keine einzelne Leistung |
| TEST · Zoll | `logistics-customs.declarations` | DE | – | Nur Zollabfertigung (Anmeldung und Vertretung) in DE |
|  | `logistics-customs.broker` | DE | – |  |
| TEST · Zollanmeldung | `logistics-customs.declarations` | DE | – | Zollanmeldung ohne Vertretung in DE |
| TEST · Paket DE nach UK | `logistics-customs.parcel` | DE | Strecke: DE → UK | Nur Paket, nur die Strecke DE → UK |
| TEST · Zoll und Paket | `logistics-customs.declarations` | DE | – | Zollabfertigung in DE und Paket DE → UK |
|  | `logistics-customs.broker` | DE | – |  |
|  | `logistics-customs.parcel` | DE | Strecke: DE → UK |  |
| TEST · Fracht DE nach UK | `logistics-customs.freight` | DE | Strecke: DE → UK | Nur Fracht auf DE → UK, kein Paket |
| TEST · Lager UK | `logistics-customs.warehousing` | UK | – | Lager, Fulfilment und Retouren nur im UK |
|  | `logistics-customs.fulfillment` | UK | – |  |
|  | `logistics-customs.returns` | UK | – |  |
| TEST · Logistik UK und US | `logistics-customs.warehousing` | UK | – | Lager im UK, Fulfilment und Retouren in den USA |
|  | `logistics-customs.fulfillment` | US | – |  |
|  | `logistics-customs.returns` | US | – |  |
| TEST · Marketing E-Mail Setup | `marketing-seo.email-sms` | UK | Handlung: `setup_and_improvements` | E-Mail/SMS im UK, Handlung: Setup |
| TEST · Marketing E-Mail Beratung | `marketing-seo.email-sms` | UK | Handlung: `review_and_advice` | Gleiche Leistung, andere Handlung |
| TEST · Marketing Cookies | `marketing-seo.cookies` | UK | – | Gleicher Bereich, andere Leistung |
| TEST · Datenschutz Personal | `data-privacy.notices` | UK | Dokumentart: `staff_or_recruitment_privacy_notice`; Handlung: `review_existing_documents`; Personengruppe: `employees_or_job_applicants` | Datenschutzhinweise im UK: Personal, Prüfung |
| TEST · Datenschutz Website | `data-privacy.notices` | UK | Dokumentart: `website_or_app_privacy_notice`; Handlung: `create_new_documents`; Personengruppe: `website_or_app_users` | Gleiche Leistung: Website, Erstellung |
| TEST · Datenschutz AVV | `data-privacy.dpa` | UK | – | Gleicher Bereich, andere Leistung |
| TEST · Recht Vertragsprüfung | `legal-advisory.contracts` | UK | Handlung: `review` | Verträge im UK, Handlung: Prüfung |
| TEST · Recht Vertragserstellung | `legal-advisory.contracts` | UK | Handlung: `create_new_documents` | Gleiches Thema, andere Handlung |
| TEST · Recht Arbeit | `legal-advisory.employment` | UK | – | Gleicher Bereich, anderes Thema |
| TEST · Kennzeichnung Kosmetik | `product-compliance.labeling` | DE | Produktgruppe: `cosmetics_or_personal_care` | Kennzeichnung in DE für Kosmetik |
| TEST · Kennzeichnung Elektro | `product-compliance.labeling` | DE | Produktgruppe: `electrical_or_electronic_products` | Gleiche Leistung, andere Produktgruppe |
| TEST · Produkt Prüfung | `product-compliance.testing` | DE | – | Gleicher Bereich, andere Leistung |
| TEST · Agent US | `corporate-structure.registered-agent` | US | – | Nur Registered Agent in den USA |
| TEST · Agent und Adresse US | `corporate-structure.registered-agent` | US | – | Agent und Registrierungsadresse in den USA |
|  | `corporate-structure.registered-address` | US | – |  |
| TEST · Verpackung DE | `product-packaging.packaging` | DE | – | Nur Verpackungsregistrierung in DE |
| TEST · WEEE und Batterien DE | `environment.weee` | DE | – | WEEE und Batterien in DE, keine Verpackung |
|  | `environment.batteries` | DE | – |  |
| TEST · Sicherheitsdatenblatt DE | `environment.safety-data-sheets` | DE | Handlung: `review_or_update_existing_materials` | Nur Sicherheitsdatenblatt in DE, nur Prüfung |
| TEST · Datenblatt und Etikett DE | `environment.safety-data-sheets` | DE | Handlung: `create_new_materials`, `review_or_update_existing_materials` | Datenblatt und Gefahrenkennzeichnung in DE |
|  | `environment.hazard-labels` | DE | Handlung: `create_new_materials`, `review_or_update_existing_materials` |  |

## Erwartete Ergebnisse

„Voll" = vollständiger Treffer, „Teil" = Teiltreffer, „Option" = für den Bereich freigegeben, angefragte Leistung nicht bestätigt. Nicht genannte Profile erscheinen nicht.

| Nr. | Anfrage | Markt | Erwartung |
|---|---|---|---|
| 1 | Tax/VAT · T01 „Tax registration" · T03 VAT/GST | DE | Steuer A: Voll · Steuer B: Option, Zeile „Für den Bereich freigegeben" |
| 2 | wie 1, aber T03 nicht VAT/GST | DE | Keine Zuordnung: Steuer A und B: Option |
| 3 | Tax/VAT · „Returns and ongoing support" · VAT/GST · T05 „Upcoming returns" und „Overdue returns" | DE | Steuer A: Teil (anstehende bestätigt, verspätete nicht geprüft) · Steuer B: Option |
| 4 | Logistik · Zollabfertigung · Anmeldung und Vertretung · Land DE | DE | Zoll, Zoll und Paket: Voll · Zollanmeldung: Teil · Paket DE nach UK, Fracht DE nach UK: Option |
| 5 | Logistik · Zollabfertigung ohne Folgeantwort | DE | Kein Treffer: alle fünf Logistik-Profile mit DE als Option |
| 6 | Logistik · Lager UK, Fulfilment US, Retouren US | UK | Logistik UK und US: Voll · Lager UK: Teil (nur Lager) |
| 7 | Logistik · nur Lager UK | UK | Lager UK, Logistik UK und US: Voll |
| 8 | Logistik · Paket · Strecke DE → UK | DE | Paket DE nach UK, Zoll und Paket: Voll · Fracht DE nach UK, Zoll, Zollanmeldung: Option |
| 9 | Logistik · Paket · Gegenrichtung UK → DE | DE | Kein Treffer: alle fünf als Option; an der Strecke steht „keine Freigabe für diese Strecke hinterlegt" |
| 10 | Logistik · Paket · DE → UK und NL → US | DE | Paket DE nach UK, Zoll und Paket: Teil (eine von zwei Strecken) |
| 11 | Logistik · Fracht · DE → UK | DE | Fracht DE nach UK: Voll · Paket DE nach UK, Zoll und Paket: Option |
| 12 | Logistik · Zollabfertigung (Anmeldung und Vertretung, DE) und Paket DE → UK | DE | Zoll und Paket: Voll · Zoll, Zollanmeldung, Paket DE nach UK: Teil · Fracht DE nach UK: Option |
| 13 | Marketing · E-Mail/SMS · Handlung „Setup" | UK | Marketing E-Mail Setup: Voll · Marketing E-Mail Beratung: Teil (Handlung nicht hinterlegt) · Marketing Cookies: Option |
| 14 | Datenschutz · Datenschutzhinweis für Personal prüfen · Personengruppe Beschäftigte | UK | Datenschutz Personal: Voll · Datenschutz Website: Teil (Dokument, Handlung, Personengruppe nicht hinterlegt) · Datenschutz AVV: Option |
| 15 | Datenschutz · „Client or supplier data agreements" | UK | Kein Treffer: keine Zuordnung zu AVV, alle drei als Option |
| 16 | Legal · Verträge · Handlung „Review" · Land UK | UK | Recht Vertragsprüfung: Voll · Recht Vertragserstellung: Teil · Recht Arbeit: Option |
| 17 | Product · Kennzeichnung · Produktgruppe Kosmetik | DE | Kennzeichnung Kosmetik: Voll · Kennzeichnung Elektro: Teil · Produkt Prüfung: Option |
| 18 | wie 17, zusätzlich Handlung „Review or update" (R08) | DE | Kennzeichnung Kosmetik: Teil (Handlung nicht geprüft) · Kennzeichnung Elektro: Teil · Produkt Prüfung: Option |
| 19 | Company · Registrierungsadresse und Agent „Both" · beide USA | US | Agent und Adresse US: Voll · Agent US: Teil |
| 20 | Company · „Both", Agent USA, Land für die Adresse offen | US | Adresse steht als offen · Agent und Adresse US, Agent US: Teil |
| 21 | EPR · neue Registrierung · Verpackungen, Elektrogeräte, Batterien | DE | Verpackung DE: Teil (nur Verpackung) |
| 22 | EPR · neue Registrierung · nur Verpackungen | DE | Verpackung DE: Voll |
| 23 | EPR · Registrierung ändern · Verpackungen | DE | Kein Treffer: Verpackung DE als Option |
| 24 | Umwelt · Registrierungen · WEEE und Batterien | DE | WEEE und Batterien DE: Voll · die beiden Datenblatt-Profile: Option |
| 25 | Umwelt · Sicherheitsdatenblatt (H07) · Handlung „Review or update" | DE | Sicherheitsdatenblatt DE, Datenblatt und Etikett DE: Voll · WEEE und Batterien DE: Option |
| 26 | Umwelt · H07 „Both" | DE | Datenblatt und Etikett DE: Voll · Sicherheitsdatenblatt DE: Teil (nur Datenblatt) |
| 27 | Umwelt · H07 nur Gefahrenkennzeichnung | DE | Datenblatt und Etikett DE: Voll · Sicherheitsdatenblatt DE: Option |
| 28 | Umwelt · Sicherheitsdatenblatt · Handlung „Create new" | DE | Datenblatt und Etikett DE: Voll · Sicherheitsdatenblatt DE: Teil (Handlung nicht hinterlegt) |
| 29 | Umwelt · „Safety data sheets / hazard labels", H07 nicht beantwortet | DE | Kein Treffer: alle drei Umwelt-Profile als Option |
| 30 | Als Gast oder mit normalem Konto, beliebige Anfrage | – | Kein Testprofil sichtbar, keine der neuen Zuordnungen, keine Strecken- oder Detailprüfung |

Die Trefferliste zeigt nur Anbieter mit einer Freigabe in einem **Markt der Anfrage**. Der Markt muss deshalb das Land enthalten, in dem das Profil freigegeben ist. Bei Paket und Fracht ist das hier das Abgangsland DE.

Jede Zeile 1 bis 29 ist als automatischer Test hinterlegt (`services/compliance-api/src/__tests__/api.test.ts`, „Testprofile der Matching-Abnahme").

Zeile 21: Ein Profil mit nur WEEE und Batterien gehört zum Bereich Umwelt und erscheint bei einer EPR-Anfrage nur, wenn auch Umwelt gewählt ist.

## Testkonten

Ein Testkonto ist ein normales Konto mit dem Kennzeichen `test_account` in den geschützten Kontodaten. Es wird je Umgebung von uns gesetzt; der Nutzer kann es nicht selbst setzen. Nach dem Setzen einmal neu anmelden.

Stand: Auf Staging ist noch kein Konto gekennzeichnet, auf Beta ist der Testmodus noch nicht ausgerollt.
