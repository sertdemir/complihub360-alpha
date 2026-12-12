# Testprofile für die Matching-Abnahme (isolierter Testmodus)

Stand 12.12.2026. Alle Profile sind **fiktiv**, in den Daten als Test gekennzeichnet und nicht buchbar. Sie erscheinen nur in der Suche eines gekennzeichneten Testkontos auf Staging und Beta. Normale Anfragen, auch als Gast, sehen sie nie; echte Profile sind nicht geändert.

Auf der Anbieterkarte steht im Testmodus „Testprofil (fiktiv): <Name>".

## Was der Testmodus prüft

- Leistung je Land über die vorbereiteten, **nicht freigegebenen** Zuordnungen (siehe `zuordnung-karte-fuer-karte-2026-12-12.md`). Außerhalb des Testmodus bleibt allein die USt-Registrierung aktiv.
- Jede Leistung gegen ihr eigenes Land.
- Handlung, Dokumentart, Personengruppe und Produktgruppe stehen getrennt als „nicht geprüft". Daraus entsteht nie ein vollständiger Treffer.

Noch **nicht** prüfbar: Strecken für Paket und Fracht sowie die Angaben der Anbieter zu Handlung, Dokumentart, Personen- und Produktgruppe. Diese Kontraste folgen, sobald das Matching die Angaben liest.

## Profile und Freigaben

| Profil | Freigegebene Leistung (Code) | Land | Zweck |
|---|---|---|---|
| TEST · Steuer A | `tax-vat.registrations` | DE | Positivkontrolle: USt-Registrierung in DE bestätigt |
|  | `tax-vat.returns` | DE |  |
| TEST · Steuer B | `tax-vat` | DE | Nur Bereichsfreigabe in DE, keine einzelne Leistung |
| TEST · Zoll | `logistics-customs.declarations` | DE | Nur Zollabfertigung (Anmeldung und Vertretung) in DE |
|  | `logistics-customs.broker` | DE |  |
| TEST · Zollanmeldung | `logistics-customs.declarations` | DE | Zollanmeldung ohne Vertretung in DE |
| TEST · Lager UK | `logistics-customs.warehousing` | UK | Lager, Fulfilment und Retouren nur im UK |
|  | `logistics-customs.fulfillment` | UK |  |
|  | `logistics-customs.returns` | UK |  |
| TEST · Logistik UK und US | `logistics-customs.warehousing` | UK | Lager im UK, Fulfilment und Retouren in den USA |
|  | `logistics-customs.fulfillment` | US |  |
|  | `logistics-customs.returns` | US |  |
| TEST · Marketing E-Mail | `marketing-seo.email-sms` | UK | E-Mail- und SMS-Compliance im UK |
| TEST · Marketing Cookies | `marketing-seo.cookies` | UK | Gleicher Bereich, andere Leistung |
| TEST · Datenschutz Hinweise | `data-privacy.notices` | UK | Datenschutzhinweise im UK |
| TEST · Datenschutz AVV | `data-privacy.dpa` | UK | Gleicher Bereich, andere Leistung |
| TEST · Recht Verträge | `legal-advisory.contracts` | UK | Verträge im UK |
| TEST · Recht Arbeit | `legal-advisory.employment` | UK | Gleicher Bereich, anderes Thema |
| TEST · Produkt Kennzeichnung | `product-compliance.labeling` | DE | Kennzeichnung in DE |
| TEST · Produkt Prüfung | `product-compliance.testing` | DE | Gleicher Bereich, andere Leistung |
| TEST · Agent US | `corporate-structure.registered-agent` | US | Nur Registered Agent in den USA |
| TEST · Agent und Adresse US | `corporate-structure.registered-agent` | US | Agent und Registrierungsadresse in den USA |
|  | `corporate-structure.registered-address` | US |  |
| TEST · Verpackung DE | `product-packaging.packaging` | DE | Nur Verpackungsregistrierung in DE |
| TEST · WEEE und Batterien DE | `environment.weee` | DE | WEEE und Batterien in DE, keine Verpackung |
|  | `environment.batteries` | DE |  |

## Erwartete Ergebnisse

„Voll" = vollständiger Treffer, „Teil" = Teiltreffer, „Option" = für den Bereich freigegeben, angefragte Leistung nicht bestätigt, „–" = erscheint nicht.

| Nr. | Anfrage | Erwartung |
|---|---|---|
| 1 | Tax/VAT · T01 „Tax registration" · T03 VAT/GST · Markt DE | Steuer A: Voll · Steuer B: Option, Zeile „Für den Bereich freigegeben" |
| 2 | wie 1, aber T03 nicht VAT/GST | Keine Zuordnung: Steuer A und B als Option, Leistung „nicht einzeln geprüft" |
| 3 | Tax/VAT · „Returns and ongoing support" · VAT/GST · T05 „Upcoming returns" und „Overdue returns" · Markt DE | Steuer A: Teil (anstehende bestätigt, verspätete nicht geprüft) · Steuer B: Option |
| 4 | Logistik · Zollabfertigung · Anmeldung und Vertretung · Land DE · Markt DE | Zoll: Voll · Zollanmeldung: Teil |
| 5 | Logistik · Zollabfertigung ohne Folgeantwort · Markt DE | Kein Treffer: Zoll und Zollanmeldung als Option |
| 6 | Logistik · Lager UK, Fulfilment US, Retouren US · Markt UK | Logistik UK und US: Voll · Lager UK: Teil (nur Lager bestätigt) |
| 7 | Logistik · nur Lager UK · Markt UK | Lager UK und Logistik UK und US: Voll |
| 8 | Logistik · Paketversand mit Strecke DE → UK · Markt UK | Kein Treffer: Lager UK und Logistik UK und US als Option; die Strecke steht als „nicht geprüft" |
| 9 | Marketing · E-Mail/SMS · Handlung „Setup" · Markt UK | Marketing E-Mail: Teil (Leistung bestätigt, Handlung nicht geprüft) · Marketing Cookies: Option |
| 10 | Datenschutz · Datenschutzhinweis für Beschäftigte prüfen · Markt UK | Datenschutz Hinweise: Teil (Dokument, Handlung, Personengruppe nicht geprüft) · Datenschutz AVV: Option |
| 11 | Datenschutz · „Client or supplier data agreements" · Markt UK | Kein Treffer: keine Zuordnung zu AVV, beide als Option |
| 12 | Legal · Verträge · Handlung „Review" · Land UK · Markt UK | Recht Verträge: Teil (Handlung nicht geprüft) · Recht Arbeit: Option |
| 13 | Product · Kennzeichnung · Kosmetik · Markt DE | Produkt Kennzeichnung: Teil (Produktgruppe und Handlung nicht geprüft) · Produkt Prüfung: Option |
| 14 | Company · Registrierungsadresse und Agent „Both" · beide USA · Markt US | Agent und Adresse US: Voll · Agent US: Teil |
| 15 | Company · „Both", Agent USA, Land für die Adresse offen · Markt US | Adresse steht als offen; Agent und Adresse US sowie Agent US: Teil |
| 16 | EPR · neue Registrierung · Verpackungen, Elektrogeräte, Batterien · DE | Verpackung DE: Teil (nur Verpackung) · WEEE und Batterien DE: erscheint nur, wenn auch Umwelt gewählt ist |
| 17 | EPR · neue Registrierung · nur Verpackungen · DE | Verpackung DE: Voll |
| 18 | EPR · Registrierung ändern · Verpackungen · DE | Kein Treffer: Verpackung DE als Option |
| 19 | Umwelt · Registrierungen · WEEE und Batterien · DE | WEEE und Batterien DE: Voll |
| 20 | Als Gast oder mit normalem Konto, beliebige Anfrage | Kein Testprofil sichtbar, keine der neuen Zuordnungen |

Die Trefferliste zeigt nur Anbieter mit einer Freigabe in einem **Markt der Anfrage**. Der Markt muss deshalb das Land enthalten, in dem das Profil freigegeben ist (Spalte „Markt" oben).

Jede Zeile 1 bis 19 ist als automatischer Test hinterlegt (`services/compliance-api/src/__tests__/api.test.ts`, „Testprofile der Matching-Abnahme").

Zeile 16: Die Trefferliste zeigt Anbieter mit einer Freigabe in einem der gewählten Bereiche. Ein Profil mit nur WEEE und Batterien gehört zum Bereich Umwelt.

## Testkonten

Ein Testkonto ist ein normales Konto mit dem Kennzeichen `test_account` in den geschützten Kontodaten. Es wird je Umgebung von uns gesetzt; der Nutzer kann es nicht selbst setzen. Nach dem Setzen einmal neu anmelden.

Stand: Auf Staging ist noch kein Konto gekennzeichnet, auf Beta ist der Testmodus noch nicht ausgerollt.
