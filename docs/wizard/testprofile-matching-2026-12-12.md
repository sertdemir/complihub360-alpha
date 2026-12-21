# Testprofile für die Matching-Abnahme (isolierter Testmodus)

Stand 12.12.2026. Alle Profile sind **fiktiv**, in den Daten als Test gekennzeichnet und nicht buchbar. Sie erscheinen nur in der Suche eines gekennzeichneten Testkontos auf Staging und Beta. Normale Anfragen, auch als Gast, sehen sie nie; echte Profile sind nicht geändert.

Auf der Anbieterkarte steht im Testmodus „Testprofil (fiktiv): <Name>".

## Was der Testmodus prüft

- Leistung je Land über die vorbereiteten, **nicht freigegebenen** Zuordnungen (siehe `zuordnung-karte-fuer-karte-2026-12-12.md`). Außerhalb des Testmodus bleibt allein die USt-Registrierung aktiv.
- Jede Leistung gegen ihr eigenes Land.
- Paket und Fracht je **gerichteter Strecke**. DE → UK bestätigt weder UK → DE noch DE → US; eine Paket-Strecke bestätigt keine Fracht.
- Handlung, Dokumentart, Personen- und Produktgruppe, Kanal (E-Mail, SMS) und Umfang der Umsatzsteuer-Leistung gegen das, was das Profil **für die angefragte Leistung** hinterlegt hat. Drei Zustände: hinterlegt, nicht hinterlegt (keine Ablehnung), nicht geprüft (das Profil hat dazu nichts hinterlegt).
- Ein vollständiger Treffer entsteht nur, wenn jede angefragte Leistung, jede Strecke und jede angefragte Angabe bestätigt bzw. hinterlegt ist.

- Fiskalvertretung und Schwellenüberwachung als eigene Leistungen mit **eigenem Land**. Das Land wird nie aus der allgemeinen Steuer-Länderfrage übernommen; ohne Antwort steht es als offen.
- Die Liste ist nicht auf den allgemeinen Markt oder Bereich beschränkt, wenn eine Leistung ihr eigenes Land oder eine Strecke hat: Ein Profil mit der angefragten Leistung in **deren** Land erscheint auch, wenn der allgemeine Markt ein anderer ist.

Grenze: Die Handlung bei Produktkennzeichnung (R08) und die Produktgruppe werden an derselben Leistung **einzeln** geprüft. Die Paarung „Handlung X für Produktgruppe Y" bildet das Anbieterprofil nicht ab.

## Profile und Freigaben

| Profil | Freigegebene Leistung (Code) | Land | Hinterlegte Angaben, Strecken | Zweck |
|---|---|---|---|---|
| TEST · Steuer A | `tax-vat.registrations` | DE | – | Positivkontrolle: USt-Registrierung in DE bestätigt |
|  | `tax-vat.returns` | DE | – |  |
| TEST · Steuer B | `tax-vat` | DE | – | Nur Bereichsfreigabe in DE, keine einzelne Leistung |
| TEST · Fiskal Einfuhr NL | `tax-vat.registrations` | NL | – | Fiskalvertretung in NL, Umfang: Einfuhrumsatzsteuer |
|  | `tax-vat.fiscal-representation` | NL | Umfang: `import_vat` |  |
| TEST · Fiskal Fernverkauf NL | `tax-vat.registrations` | NL | – | Gleiche Leistung, Umfang: Fernverkäufe |
|  | `tax-vat.fiscal-representation` | NL | Umfang: `distance_sales` |  |
| TEST · Schwellen EU DE | `tax-vat.registrations` | DE | – | Schwellenüberwachung in DE, Umfang: EU-Schwellen |
|  | `tax-vat.threshold-monitoring` | DE | Umfang: `eu_vat_thresholds` |  |
| TEST · Nexus US | `tax-vat.threshold-monitoring` | US | Umfang: `us_sales_tax_nexus` | Schwellenüberwachung in den USA, nur Sales-Tax-Nexus |
| TEST · Zoll | `logistics-customs.declarations` | DE | – | Nur Zollabfertigung (Anmeldung und Vertretung) in DE |
|  | `logistics-customs.broker` | DE | – |  |
| TEST · Zollanmeldung | `logistics-customs.declarations` | DE | – | Zollanmeldung ohne Vertretung in DE |
| TEST · Zoll DE und UK | `logistics-customs.declarations` | DE, UK | – | Stand 16.12.2026 · Zollabdeckung **bestätigt**: Anmeldung in DE und UK, Vertretung in UK |
|  | `logistics-customs.broker` | UK | – |  |
| TEST · Zollvertretung DE | `logistics-customs.broker` | DE | – | Stand 16.12.2026 · Zollabdeckung **passt nicht**, wenn die Vertretung im UK oder eine Anmeldung angefragt ist |
| TEST · Zoll nur Bereich | `logistics-customs` | DE, UK | – | Stand 16.12.2026 · Zollabdeckung **nicht bestätigt**: nur Bereichsfreigabe, keine einzelne Zollleistung |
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
| TEST · Fulfilment US | `logistics-customs.fulfillment` | US | – | Nur Fulfilment in den USA |
| TEST · Paket Kreuzstrecken | `logistics-customs.parcel` | DE | Strecken: DE → US, NL → UK | Nur die nicht angefragten Kreuzstrecken aus Fall 10 |
| TEST · Marketing E-Mail Setup | `marketing-seo.email-sms` | UK | Handlung: `setup_and_improvements`; Kanal: `email` | E-Mail im UK, Handlung: Setup |
| TEST · Marketing E-Mail Beratung | `marketing-seo.email-sms` | UK | Handlung: `review_and_advice`; Kanal: `email` | Gleiche Leistung, andere Handlung |
| TEST · Marketing SMS Setup | `marketing-seo.email-sms` | UK | Handlung: `setup_and_improvements`; Kanal: `sms_text_messages` | Gleiche Leistung und Handlung, anderer Kanal |
| TEST · Marketing Cookies | `marketing-seo.cookies` | UK | – | Gleicher Bereich, andere Leistung |
| TEST · Datenschutz Personal | `data-privacy.notices` | UK | Dokumentart: `staff_or_recruitment_privacy_notice`; Handlung: `review_existing_documents`; Personengruppe: `employees_or_job_applicants` | Datenschutzhinweise im UK: Personal, Prüfung |
| TEST · Datenschutz Website | `data-privacy.notices` | UK | Dokumentart: `website_or_app_privacy_notice`; Handlung: `create_new_documents`; Personengruppe: `website_or_app_users` | Gleiche Leistung: Website, Erstellung |
| TEST · Datenschutz AVV | `data-privacy.dpa` | UK | – | Gleicher Bereich, andere Leistung |
| TEST · Recht Vertragsprüfung | `legal-advisory.contracts` | UK | Handlung: `review`; Vertragsart: `customer_or_supplier`; Paar: `customer_or_supplier:review` | Kunden- und Lieferantenverträge im UK, Handlung: Prüfung |
| TEST · Recht Vertragserstellung | `legal-advisory.contracts` | UK | Handlung: `create_new_documents`; Vertragsart: `customer_or_supplier`; Paar: `customer_or_supplier:create_new_documents` | Gleiche Vertragsart, andere Handlung |
| TEST · Recht Arbeitsvertragsprüfung | `legal-advisory.contracts` | UK | Handlung: `review`; Vertragsart: `employment_or_contractor`; Paar: `employment_or_contractor:review` | Gleiche Handlung, andere Vertragsart |
| TEST · Recht Arbeit | `legal-advisory.employment` | UK | – | Gleicher Bereich, anderes Thema |
| TEST · Kennzeichnung Kosmetik | `product-compliance.labeling` | DE | Produktgruppe: `cosmetics_or_personal_care`; Handlung: `review_or_update_existing_ones` | Kennzeichnung in DE für Kosmetik, Handlung: prüfen oder aktualisieren |
| TEST · Kennzeichnung Elektro | `product-compliance.labeling` | DE | Produktgruppe: `electrical_or_electronic_products`; Handlung: `create_new_labels_or_instructions` | Gleiche Leistung, andere Produktgruppe und Handlung |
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

> **Paare (Vorgabe der Fachprüfung, 15.12.2026):** Ein angefragtes Paar aus Vertragsart und Handlung bestätigt nur ein Profil, das genau dieses Paar im Feld `document_actions` hinterlegt hat. Die beiden einzelnen Listen bestätigen kein Paar; ohne hinterlegte Paare heißt es „nicht bestätigt“.
>
> **Stand 15.12.2026 (Vorgabe der Fachprüfung):** Passt das einzige angefragte Detail (Kanal, Handlung, Dokumentart, Produktgruppe) nachweislich nicht, ist das Profil eine **Option**, kein Teiltreffer. Ein nicht geprüftes Detail heißt „nicht bestätigt" und ändert die Einstufung nicht. Das ändert die Fälle 13, 13c, 14, 16, 16b, 16c, 17, 18, 28 und 30: Die dort als „Teil" geführten Profile mit unpassender Handlung, Vertragsart, Dokumentart oder Produktgruppe sind jetzt „Option". In 16c bleiben „Recht Vertragserstellung" und „Recht Arbeitsvertragsprüfung" Teiltreffer (je ein Paar von zweien), „Recht Vertragsprüfung" ist Option. Maßgeblich ist der Test `Testprofile der Matching-Abnahme`.

| Nr. | Anfrage | Markt | Erwartung |
|---|---|---|---|
| 1 | Tax/VAT · T01 „Tax registration" · T03 VAT/GST | DE | Steuer A, Schwellen EU DE: Voll · Steuer B: Option, Zeile „Für den Bereich freigegeben" |
| 2 | wie 1, aber T03 nicht VAT/GST | DE | Keine Zuordnung: Steuer A, Steuer B, Schwellen EU DE: Option |
| 3 | Tax/VAT · „Returns and ongoing support" · VAT/GST · T05 „Upcoming returns" und „Overdue returns" | DE | Steuer A: Teil (anstehende bestätigt, verspätete nicht geprüft) · Steuer B, Schwellen EU DE: Option |
| 4 | Logistik · Zollabfertigung · Anmeldung und Vertretung · Land DE | DE | Zoll, Zoll und Paket: Voll · Zollanmeldung: Teil · Paket DE nach UK, Fracht DE nach UK, Paket Kreuzstrecken: Option |
| 5 | Logistik · Zollabfertigung ohne Folgeantwort | DE | Kein Treffer: alle sechs Logistik-Profile mit DE als Option |
| 6 | Logistik · Lager UK, Fulfilment US, Retouren US | UK | Logistik UK und US: Voll · Lager UK: Teil (nur Lager) · Fulfilment US: Teil (nur Fulfilment), obwohl der allgemeine Markt nur UK ist |
| 7 | Logistik · nur Lager UK | UK | Lager UK, Logistik UK und US: Voll |
| 8 | Logistik · Paket · Strecke DE → UK | DE | Paket DE nach UK, Zoll und Paket: Voll · Fracht DE nach UK, Zoll, Zollanmeldung, Paket Kreuzstrecken: Option |
| 9 | Logistik · Paket · Gegenrichtung UK → DE | DE | Kein Treffer: alle sechs als Option; an der Strecke steht „keine Freigabe für diese Strecke hinterlegt" |
| 10 | Logistik · Paket · DE → UK und NL → US | DE | Paket DE nach UK, Zoll und Paket: Teil (eine von zwei Strecken) · Paket Kreuzstrecken: Option (DE → US und NL → UK bestätigen keine der beiden) |
| 11 | Logistik · Fracht · DE → UK | DE | Fracht DE nach UK: Voll · Paket DE nach UK, Zoll und Paket, Paket Kreuzstrecken: Option |
| 12 | Logistik · Zollabfertigung (Anmeldung und Vertretung, DE) und Paket DE → UK | DE | Zoll und Paket: Voll · Zoll, Zollanmeldung, Paket DE nach UK: Teil · Fracht DE nach UK, Paket Kreuzstrecken: Option |
| 13 | Marketing · E-Mail/SMS · Kanal E-Mail · Handlung „Setup" | UK | Marketing E-Mail Setup: Voll · Marketing E-Mail Beratung: Teil (Handlung nicht hinterlegt) · Marketing SMS Setup: Option (deckt den einzigen angefragten Kanal nicht ab, Stand 15.12.2026) · Marketing Cookies: Option |
| 13b | Marketing · E-Mail/SMS · Kanal SMS · Handlung „Setup" | UK | Marketing SMS Setup: Voll · Marketing E-Mail Setup: Option · Marketing E-Mail Beratung: Option · Marketing Cookies: Option |
| 13c | Marketing · E-Mail/SMS · Kanal „Both" · Handlung „Setup" | UK | Marketing SMS Setup: Teil · Marketing E-Mail Setup: Teil · Marketing E-Mail Beratung: Teil · Marketing Cookies: Option |
| 14 | Datenschutz · Datenschutzhinweis für Personal prüfen · Personengruppe Beschäftigte | UK | Datenschutz Personal: Voll · Datenschutz Website: Teil (Dokument, Handlung, Personengruppe nicht hinterlegt) · Datenschutz AVV: Option |
| 15 | Datenschutz · „Client or supplier data agreements" | UK | Kein Treffer: keine Zuordnung zu AVV, alle drei als Option |
| 16 | Legal · Verträge · Vertragsart Kunden oder Lieferanten · Handlung „Review" · Land UK | UK | Recht Vertragsprüfung: Voll · Recht Vertragserstellung: Teil (Handlung) · Recht Arbeitsvertragsprüfung: Teil (Vertragsart) · Recht Arbeit: Option |
| 16b | Legal · Verträge · Paar „Kunden oder Lieferanten: Review" · Land UK | UK | Recht Vertragsprüfung: Voll · Recht Vertragserstellung: Teil · Recht Arbeitsvertragsprüfung: Teil · Recht Arbeit: Option |
| 16c | Legal · Verträge · Paare „Kunden oder Lieferanten: Create" und „Arbeit oder Auftragnehmer: Review" · Land UK | UK | Recht Vertragsprüfung: Teil (keines der Paare hinterlegt) · Recht Vertragserstellung: Teil (eigenes Paar) · Recht Arbeitsvertragsprüfung: Teil (eigenes Paar) · Recht Arbeit: Option |
| 17 | Product · Kennzeichnung · Produktgruppe Kosmetik | DE | Kennzeichnung Kosmetik: Voll · Kennzeichnung Elektro: Teil · Produkt Prüfung: Option |
| 18 | wie 17, zusätzlich Handlung „Review or update" (R08) | DE | Kennzeichnung Kosmetik: Voll (Produktgruppe und Handlung hinterlegt) · Kennzeichnung Elektro: Teil · Produkt Prüfung: Option |
| 19 | Company · Registrierungsadresse und Agent „Both" · beide USA | US | Agent und Adresse US: Voll · Agent US: Teil |
| 20 | Company · „Both", Agent USA, Land für die Adresse offen | US | Adresse steht als offen · Agent und Adresse US, Agent US: Teil |
| 21 | EPR · neue Registrierung · Verpackungen, Elektrogeräte, Batterien | DE | Verpackung DE: Teil (nur Verpackung) · WEEE und Batterien DE: Teil (nur WEEE und Batterien), ohne dass der Bereich Umwelt gewählt ist |
| 22 | EPR · neue Registrierung · nur Verpackungen | DE | Verpackung DE: Voll |
| 23 | EPR · Registrierung ändern · Verpackungen | DE | Kein Treffer: Verpackung DE als Option |
| 24 | Umwelt · Registrierungen · WEEE und Batterien | DE | WEEE und Batterien DE: Voll · die beiden Datenblatt-Profile: Option |
| 25 | Umwelt · Sicherheitsdatenblatt (H07) · Handlung „Review or update" | DE | Sicherheitsdatenblatt DE, Datenblatt und Etikett DE: Voll · WEEE und Batterien DE: Option |
| 26 | Umwelt · H07 „Both" | DE | Datenblatt und Etikett DE: Voll · Sicherheitsdatenblatt DE: Teil (nur Datenblatt) |
| 27 | Umwelt · H07 nur Gefahrenkennzeichnung | DE | Datenblatt und Etikett DE: Voll · Sicherheitsdatenblatt DE: Option |
| 28 | Umwelt · Sicherheitsdatenblatt · Handlung „Create new" | DE | Datenblatt und Etikett DE: Voll · Sicherheitsdatenblatt DE: Teil (Handlung nicht hinterlegt) |
| 29 | Umwelt · „Safety data sheets / hazard labels", H07 nicht beantwortet | DE | Kein Treffer: alle drei Umwelt-Profile als Option |
| 30 | Product · Kennzeichnung · Kosmetik · Handlung „Translate or adapt" | DE | Kennzeichnung Kosmetik: Teil (Handlung nicht hinterlegt) · Kennzeichnung Elektro: Teil · Produkt Prüfung: Option |
| 31 | Tax/VAT · „Tax registration" · VAT/GST · Fiskalvertretung · Land NL · Umfang Fernverkäufe | NL | Fiskal Fernverkauf NL: Voll · Fiskal Einfuhr NL: Teil (Umfang nicht hinterlegt) |
| 32 | wie 31, aber Land der Fiskalvertretung nicht gewählt (T02 nennt NL) | NL | Kein Land übernommen: Fiskalvertretung steht als offen · beide Fiskal-Profile: Teil (nur Registrierung) |
| 33 | wie 31, ohne T02-Land · Land NL an der Leistung gewählt · Umfang Einfuhrumsatzsteuer | NL | Fiskal Einfuhr NL: Voll · Fiskal Fernverkauf NL: Teil |
| 34 | Tax/VAT · „Tax registration" · VAT/GST · Schwellenüberwachung · Land DE · Umfang EU-Schwellen | DE | Schwellen EU DE: Voll · Steuer A: Teil (nur Registrierung) · Steuer B: Option |
| 35 | wie 34, aber Land der Schwellenüberwachung USA, Umfang EU-Schwellen | DE | Nexus US: Teil (Leistung in den USA bestätigt, Umfang nicht hinterlegt) · Schwellen EU DE, Steuer A: Teil (nur Registrierung) · Steuer B: Option |
| 37 | Logistics · „Customs clearance" · Anmeldung und Vertretung · Ausfuhranmeldung DE · Einfuhranmeldung UK · Vertretung bei der Einfuhr, Land UK | DE, UK | Zoll DE und UK: Voll (die Richtung steht als „nicht bestätigt" dabei, weil Profile je Land hinterlegen, nicht je Richtung) · Zoll, Zoll und Paket, Zollanmeldung: Teil (nur Anmeldung in DE) · Zollvertretung DE: Option (Vertretung nur in DE, passt nicht) · Zoll nur Bereich: Option (nur Bereichsfreigabe, nicht bestätigt) · Paket-, Fracht- und Lagerprofile: Option |
| 36 | Als Gast oder mit normalem Konto, beliebige Anfrage | – | Kein Testprofil sichtbar, keine der neuen Zuordnungen, keine Strecken- oder Detailprüfung |

Die Trefferliste zeigt Anbieter mit einer Freigabe in einem **Markt der Anfrage**, dazu Anbieter, die eine angefragte Leistung in **deren eigenem Land** freigegeben haben oder eine angefragte Streckenleistung führen.

Seit dem 16.12.2026 erscheinen die drei neuen Zollprofile zusätzlich in den Logistik-Fällen 4 bis 12 (Zoll DE und UK und Zollvertretung DE in 4 und 12 als Teil, sonst als Option; Zollvertretung DE fehlt in den UK-Fällen 6 und 7; Zoll nur Bereich immer als Option).

Jede Zeile 1 bis 35 und Zeile 37 ist als automatischer Test hinterlegt (`services/compliance-api/src/__tests__/api.test.ts`, „Testprofile der Matching-Abnahme").

## Testkonten

Ein Testkonto ist ein normales Konto mit dem Kennzeichen `test_account` in den geschützten Kontodaten. Es wird je Umgebung von uns gesetzt; der Nutzer kann es nicht selbst setzen. Nach dem Setzen einmal neu anmelden.

Stand 13.12.2026: Der Testmodus und die 35 Testprofile sind auf Staging und Beta ausgerollt. Ein Testkonto ist noch auf keiner Umgebung gekennzeichnet; das folgt nach der Registrierung.
