# Zuordnung Karte und Antwort zu Leistungscode — Karte für Karte (12.12.2026), unbestätigt

Von der Mitgründerin angefordert (12.12.2026) und nach ihrer Durchsicht desselben Tages umgebaut. **Arbeitsstand, keine Freigabe. Keine dieser Zuordnungen ist im Code aktiv.** Aktiv ist allein „Tax registration" → `tax-vat.registrations` bei VAT/GST.

Grundlage: die gebauten Karten in `apps/vs1-demo/ui/src/components/home/wizardDomainCards.ts` und die Leistungscodes aus `services/compliance-api/src/serviceCatalog.ts`. Die Codeliste ist aus dem Repo gelesen, nicht erneut aus der Datenbank.

## So ist die Tabelle zu lesen

Jede Zeile trennt zwei Fragen:

- **Basisleistung** — welcher Leistungscode die Antwort trägt. Das sagt nur, um welche Art Leistung es geht.
- **Für die Bestätigung der konkreten Anfrage fehlt** — was noch nötig ist, bevor ein Anbieter für genau diese Anfrage als bestätigt gelten darf:
  - **Antwort** — eine genauere Antwort oder Folgefrage,
  - **Land** — das Land dieser Leistung,
  - **Code** — ein passender Leistungscode,
  - **Anbieterangabe** — eine geprüfte Angabe im Anbieterprofil.

Fehlt eine Anbieterangabe, ist das keine Ablehnung der Zuordnung: Die Basisleistung kann bestätigt sein, die konkrete Anfrage bleibt „nicht geprüft", und daraus entsteht kein vollständiger Treffer. „Not sure" bekommt nirgends einen Code.

## Tax / VAT

Land je Leistung: T02. Alle Codes sind Umsatzsteuer-Leistungen und gelten nur bei T03 = VAT/GST.

| Karte und Antwort | Basisleistung | Für die Bestätigung fehlt |
|---|---|---|
| T01 Tax registration + T03 VAT/GST | `tax-vat.registrations` | nichts; bestätigt und aktiv |
| T01 Update or close + T08 Close a registration | `tax-vat.deregistration` | nichts weiter; saubere Zuordnung |
| T01 Returns and ongoing support + T05 Upcoming returns | `tax-vat.returns` | nichts weiter |
| T05 Overdue returns | `tax-vat.returns` | Anbieterangabe: verspätete Erklärungen ausdrücklich abgedeckt |
| T05 Correcting past returns | `tax-vat.returns` | Anbieterangabe: Korrekturen ausdrücklich abgedeckt |
| T05 Not sure | keine | Antwort |
| T08 Business details / Tax scheme or status | keine | Code (Registrierung ändern, inaktiv angelegt) |
| T01 Review and advice + T07 Tax on sales or purchases | keine | Antwort: eine ausdrückliche Prüfung von Umsätzen, nicht allgemeine Beratung; dann `tax-vat.transaction-review` |
| T07 Registration requirements / Existing setup / Business change / Tax planning | keine | Code (Beratung, inaktiv angelegt) |
| T01 Notice or existing issue + T06 | keine | Code (inaktiv angelegt) |
| T03 Sales tax / Business income tax / Payroll taxes | keine | Code je Steuerart (inaktiv angelegt) |
| Zusatzfrage OSS (neu) | `tax-vat.oss-ioss` | Anbieterangabe: OSS oder IOSS, der Code fasst beides zusammen |
| Zusatzfrage IOSS (neu) | `tax-vat.oss-ioss` | Anbieterangabe wie oben |
| Zusatzfrage Fiskalvertretung (neu) | `tax-vat.fiscal-representation` | Land aus T02 |
| Zusatzfrage Schwellenüberwachung (neu) | `tax-vat.threshold-monitoring` | Land aus T02 |

## EPR & Packaging

Land je Leistung: E05.

| Karte und Antwort | Basisleistung | Für die Bestätigung fehlt |
|---|---|---|
| E06 Register, update or close + E08 Start or complete a registration | `product-packaging.packaging` | Antwort: Verpackung muss als Gegenstand der Registrierung bestätigt sein |
| dasselbe für Elektrogeräte oder Batterien | keine | Antwort: welche Registrierung gewünscht ist (auch mehrere). Produktangaben allein lösen WEEE oder Batterien nicht aus. |
| E08 Update a registration | keine | Code (inaktiv angelegt) |
| E08 Close a registration | keine | Code (inaktiv angelegt) |
| E06 Reporting and fees + E09 Upcoming reporting | `product-packaging.reporting` | nichts weiter |
| E09 Overdue reporting / Correct past reporting | `product-packaging.reporting` | Anbieterangabe: verspätete oder korrigierte Meldungen abgedeckt |
| E09 Calculate quantities or fees | keine | Antwort: Gebühren berechnen oder Mengen für eine Meldung aufbereiten |
| E06 Take-back or recycling | `product-packaging.take-back` | Antwort: Rücknahme oder Recycling; beides nur, wenn Code und Nachweis beides tragen |
| E06 Authorized representative | `product-packaging.authorized-rep` | Antwort: Bedarf prüfen, neu benennen oder wechseln |
| E06 Check requirements | keine | Code (inaktiv angelegt) |
| E06 Notice or existing issue + E10 | keine | Code (inaktiv angelegt) |

## Data & Privacy

Land je Leistung: D04.

| Karte und Antwort | Basisleistung | Für die Bestätigung fehlt |
|---|---|---|
| D01 Privacy review and advice + D12 Understand requirements / Review current practices | `data-privacy.assessments` | nichts weiter |
| D12 Using data across countries | `data-privacy.transfers` | Antwort: dass Unterstützung bei Übermittlungen gewünscht ist |
| D12 New product or project | keine | Antwort: ein neues Projekt ist nicht von selbst eine Folgenabschätzung |
| D12 Sharing data with other organizations | keine | Antwort: Datenweitergabe ist nicht von selbst ein Auftragsverarbeitungsvertrag |
| D01 Policies and agreements + D07 Website or app privacy notice | `data-privacy.notices` | Anbieterangabe: Dokumentart, Tätigkeit (D08) und Personengruppe (D02), soweit angefragt |
| D07 Staff or recruitment privacy notice | `data-privacy.notices` | Anbieterangabe wie oben |
| D07 Client or supplier data agreements | keine | Antwort: erst wenn die Antwort einen Auftragsverarbeitungsvertrag benennt; dann `data-privacy.dpa` |
| D07 Internal privacy policies | keine | Code (inaktiv angelegt) |
| Zusatzfrage Verzeichnis der Datenverarbeitungen (neu) | `data-privacy.ropa` | nichts weiter |
| D01 Request, complaint or authority notice + D10 Request from an individual | `data-privacy.rights-requests` | nichts weiter |
| D10 Privacy complaint / Authority notice | keine | Code (inaktiv angelegt) |
| D01 Data breach + D11 | `data-privacy.breach-support` | nichts weiter |
| D01 Ongoing privacy support + D09 | keine | Code (inaktiv angelegt) |

## Marketing

Land je Leistung: M03.

| Karte und Antwort | Basisleistung | Für die Bestätigung fehlt |
|---|---|---|
| M01 Cookies and tracking | `marketing-seo.cookies` | Anbieterangabe: Kanal (M04) und Tätigkeit (M02), soweit es darauf ankommt |
| M01 Email/SMS marketing | `marketing-seo.email-sms` | Anbieterangabe: Kanal (M05) und Tätigkeit |
| M01 Advertising and product claims + M06 Ads and social media / Claims about products | `marketing-seo.advertising-claims` | Anbieterangabe: Tätigkeit |
| M06 Prices, discounts and offers | keine | Antwort: nur wenn es um die Bewerbung eines Angebots geht; dazu Anbieterangabe |
| M01 Influencers, affiliates and reviews + M07 Influencer promotions / Affiliate marketing | `marketing-seo.influencer-affiliate` | Anbieterangabe: Tätigkeit |
| M07 Customer reviews or testimonials | keine | Code (inaktiv angelegt); Bewertungen allein sind kein Influencer- oder Affiliate-Fall |
| M01 Consent and opt-out + M08 Collecting consent / Recording or managing choices | `marketing-seo.consent` | Anbieterangabe: Tätigkeit |
| M08 Unsubscribes or opt-outs | `marketing-seo.suppression` | Anbieterangabe: Tätigkeit |
| M01 Search and AI visibility + M10 | keine | Code (inaktiv angelegt) |
| M01 Notice or existing issue + M09 | keine | Code (inaktiv angelegt) |

## Company Setup & Filings

Land: C02 bei Gründung, C07 bei Registrierung an weiterem Ort. Für alle anderen Leistungen fragt noch keine Karte ein Land; es wird nicht von einer anderen Leistung übernommen.

| Karte und Antwort | Basisleistung | Für die Bestätigung fehlt |
|---|---|---|
| C01 New company formation | `corporate-structure.formation` | nichts weiter; Land aus C02 |
| C01 Register an existing company in … | `corporate-structure.qualification` | nichts weiter; Land aus C07 |
| C01 Close a company + C14 A company | `corporate-structure.closure` | Land |
| C14 A branch or local registration | keine | Antwort und Code: Abmeldung einer Zweigniederlassung ist keine Schließung der Gesellschaft; Land |
| C10 Registered address or agent + C13 Registered agent | `corporate-structure.registered-agent` | Land |
| C13 Registered address | keine | Code (Registrierungsadresse, inaktiv angelegt); Land |
| C13 Both | `corporate-structure.registered-agent` und der neue Code | beide einzeln bestätigen; nur Registered Agent ergibt Teilabdeckung, nie einen vollständigen Treffer; Land |
| C13 Not sure | keine | Antwort |
| C10 Ongoing filings (+ C11, C12) | keine | Antwort: Jahresabschluss oder andere wiederkehrende Meldungen; Land |
| C10 Company records or registers | keine | Antwort: Meldung zu Eigentümern oder Pflege interner Register; Land |
| C10 Company administration | keine | Code (inaktiv angelegt); Land |
| C01 Update details or structure + C09 Company type or structure | keine | Antwort: Umstrukturierung oder Routineänderung; Land |
| C09 Ownership or shares | keine | Antwort: Eigentümermeldung oder Anteilsänderung, die eine andere Leistung braucht; Land |
| C09 Name or address / Directors / Other details | keine | Code (inaktiv angelegt); Land |

## Product Compliance

Land je Leistung: R03.

| Karte und Antwort | Basisleistung | Für die Bestätigung fehlt |
|---|---|---|
| R01 Testing, certification and approvals + R06 Arrange or carry out testing | `product-compliance.testing` | Anbieterangabe: Produktgruppe (R02) |
| R06 Certification or approval applications | keine | Antwort: welches Zeichen; eine Zertifizierung ist nicht von selbst CE |
| R06 Identify required tests / Review existing reports | keine | Code (Beratung, inaktiv angelegt) |
| R01 Registrations and compliance documents + R07 Create / Review or update documents | `product-compliance.documentation` | Anbieterangabe: Produktgruppe und Tätigkeit |
| R07 New registrations / Update or renew | keine | Code (inaktiv angelegt) |
| R01 Labels, warnings and instructions + R08 Create new / Review or update | `product-compliance.labeling` | Anbieterangabe: Produktgruppe und Tätigkeit |
| R08 Translate or adapt for another market | keine | Antwort: Übersetzung oder Anpassung der Kennzeichnung an die Vorgaben eines anderen Markts |
| R01 Responsible person + R09 Appoint a new | `product-compliance.responsible-person` | Anbieterangabe: Neubenennung abgedeckt |
| R09 Change an existing representative | `product-compliance.responsible-person` | Anbieterangabe: Wechsel abgedeckt |
| R09 Check whether one is needed / Review current arrangements | keine | Code (Beratung, inaktiv angelegt) |
| R01 Product issue, notice or recall + R10 Withdrawal or recall | `product-compliance.recalls` | Antwort: Rücknahme oder Rückruf; Rücknahme nur, wenn Code und Nachweis sie tragen |
| R10 Safety concern / Authority notice / Marketplace request / Another issue | keine | Code (inaktiv angelegt) |
| R01 Review and advice + R11 | keine | Code (inaktiv angelegt) |
| Zusatzfrage GPSR (neu, nur bei EU-Land) | `product-compliance.gpsr` | Anbieterangabe: Produktgruppe |

## Logistics & Customs

Land je Leistung: G07 für Lagerung, sonst die eigene Länderfrage der Leistung. „3PL" bestätigt keine Einzelleistung.

| Karte und Antwort | Basisleistung | Für die Bestätigung fehlt |
|---|---|---|
| G01 Warehousing/fulfillment + G06 Storage | `logistics-customs.warehousing` | nichts weiter; Land aus G07. Bestätigt weder Fulfilment noch Retouren. |
| G01 Duties, classification or origin + G10 Customs product codes (HS codes) | `logistics-customs.classification` | nichts weiter; eigenes Land. Bestätigt weder Ursprung noch Zollwert. |
| G06 Order fulfillment | keine | Code (Fulfilment, inaktiv angelegt) |
| G06 Returns handling | keine | Code (Retouren, inaktiv angelegt) |
| G06 Marketplace preparation | keine | Code (inaktiv angelegt) |
| G01 Customs clearance | keine | Antwort: Zollanmeldung selbst oder Vertretung durch einen Zollagenten |
| G10 Customs duties and import tax / Customs value / Origin or trade agreements / Duty relief or refunds | keine | Code je Thema (inaktiv angelegt) |
| G01 Import/export review and advice + G11 Registrations, licenses or permits | keine | Antwort: eine ausdrückliche Zollregistrierung, nicht irgendeine Genehmigung |
| G11 Requirements / Documents or processes / Review current arrangements | keine | Antwort: Umfang der Prüfung; bestätigt kein bestimmtes Dokument und keinen lokalen Importeur |
| G11 Local importer/exporter support | keine | Code (inaktiv angelegt) |
| G01 Shipping/freight + G04 Parcel/courier | keine | Code (Paket, inaktiv angelegt); Antwort: Herkunft und Ziel; Anbieterangabe: Strecke |
| G04 Freight (+ G05) | keine | Code (Fracht, inaktiv angelegt); Antwort: Herkunft und Ziel; Anbieterangabe: Strecke und Verkehrsträger |
| G01 Shipment or customs issue + G12 | keine | Code (inaktiv angelegt) |

## Legal Support

Es gibt keinen aktiven Code. Land je Thema: J02. Die Tätigkeit ist getrennt erfasst: Beratung, Prüfung, Neuerstellung, Änderung. Bei Verträgen wird sie je Vertragsart gefragt.

| Karte und Antwort | Basisleistung | Für die Bestätigung fehlt |
|---|---|---|
| J01 je Thema | keine | Code je Thema (sieben, inaktiv angelegt) |
| J03 je Thema: Beratung / Prüfung / Neuerstellung / Änderung / Anträge / Streitfall / laufende Betreuung / Übernahme | keine | Anbieterangabe: Tätigkeiten je Thema. Das Thema allein bestätigt die Tätigkeit nicht. |
| J06 Vertragsart + J03 je Vertragsart | keine | Anbieterangabe: Tätigkeit je Dokumentart; eine Vertragsprüfung ist kein Treffer für eine Vertragserstellung |
| J13 Notarize signatures or documents / Certify copies / Notarial deeds or transactions / Apostille or legalization support | keine | Code je Leistung (vier, inaktiv angelegt) |
| J15 In person / Online | keine | Anbieterangabe: Durchführung |

## Environmental & Chemical

Land je Leistung: H02. Vorhanden sind nur `environment.weee`, `environment.batteries` und `environment.reach`.

| Karte und Antwort | Basisleistung | Für die Bestätigung fehlt |
|---|---|---|
| Zusatzfrage Thema (neu): Elektrogeräte (WEEE) + H03 Registrations or notifications + H05 New filing | `environment.weee` | nichts weiter |
| dasselbe mit Batterien | `environment.batteries` | nichts weiter |
| dasselbe mit Chemikalien und Stoffe (REACH) | `environment.reach` | nichts weiter |
| Thema „Anderes" oder „Nicht sicher" | keine | Antwort; löst keinen der drei Codes aus |
| H03 Substance restrictions or product checks + H06 | keine | Antwort: erst mit dem Thema REACH; sonst kein Code |
| H05 Continue / Update or maintain / Take over / Resolve an issue | keine | Code (inaktiv angelegt) |
| H03 Safety data sheets / hazard labels + H07, H08 | keine | Code je Dokument (inaktiv angelegt); Anbieterangabe: Tätigkeit |
| H03 Local representative + H09 | keine | Code (inaktiv angelegt) |
| H03 Ongoing reporting or updates + H10 | keine | Code (inaktiv angelegt) |
| H03 Authority notice or existing issue + H11 | keine | Code (inaktiv angelegt) |
| H03 Review and advice + H12 | keine | Code (inaktiv angelegt) |

## Abnahmefälle

1. **Eindeutiger Treffer:** Tax registration, VAT/GST, Deutschland → `tax-vat.registrations`. Dazu: Wechselt die Antwort in T03 weg von VAT/GST, entfällt die Zuordnung.
2. **Sammelantwort ohne Folgefrage:** G01 Customs clearance → „Nicht einzeln geprüft". Sobald die Folgefrage existiert: beide Zweige (Zollanmeldung, Zollagent) und der unbeantwortete Zustand.
3. **Treffer mit fehlender Anbieterangabe:** D07 Staff or recruitment privacy notice → Basisleistung `data-privacy.notices` im Land bestätigt; fehlen Nachweise zu Personengruppe oder Tätigkeit, erscheint nie ein vollständiger Treffer.
4. **Logistik, erster Test (heute):** Lager im UK, Fulfilment und Retouren in den USA. Die inaktiven Codes erscheinen als nicht geprüft, mit Land.
5. **Logistik, zweiter Test (mit aktiven Codes):** UK-Lager bestätigt, US-Fulfilment und US-Retouren nicht bestätigt → kein vollständiger Treffer. Ein freigegebenes UK-Lager erfüllt weder Fulfilment noch Retouren in den USA.
6. **C13 „Both":** Ein Anbieter, der nur Registered Agent abdeckt, ergibt Teilabdeckung, keinen vollständigen Treffer.

## Vorbereitete Codes und Felder

Die Migration `20261212000000_prepared_service_codes_and_provider_fields.sql` legt die in der Spalte genannten Codes inaktiv an (`active = false`), dazu die Anbieterfelder `actions`, `people_groups`, `document_types`, `product_groups`, `subtopics`, `delivery_modes`, `transport_modes` und die Tabelle `provider_service_routes`. `20261212010000_registered_address_code.sql` ergänzt den Code für die Registrierungsadresse. Nichts davon wird vom Matching gelesen, bis Code und Zuordnung einzeln freigegeben sind.

## Nachtrag: Folgefragen im Wizard (gebaut, nichts zugeordnet)

| Frage | Erscheint bei | Antworten | Wozu |
|---|---|---|---|
| `EX_registration` Um welche Registrierung geht es? | E08 Start, Update oder Close | Verpackungen, Elektrogeräte (WEEE), Batterien, andere, nicht sicher (mehrere wählbar) | Die Registrierung wird gefragt und nie aus Produktangaben abgeleitet. |
| `EX_take_back` Rücknahme, Recycling oder beides? | E06 Take-back or recycling | Rücknahme, Recycling, nicht sicher (mehrere wählbar) | Rücknahme und Recycling getrennt bestätigen. |
| `GX_clearance` Wobei bei der Zollabfertigung? | G01 Customs clearance | Zollanmeldungen, Zollvertretung, nicht sicher (mehrere wählbar) | „Customs clearance" allein ordnet weder Declarations noch Broker zu. |
| `CL_…` Land je Leistung | C13 Adresse, Agent, Both; C01 Close a company | Länder, nicht sicher | Kein Land wird von einer anderen Leistung übernommen. |
| `G02_parcel`, `G02_freight` Strecken | G04 Paket/Kurier, Fracht oder beides | gerichtete Paare Abgang → Ziel, mehrere je Leistung, nicht sicher | Kein Kreuzprodukt; Paket und Fracht getrennt. Bleibt ungeprüft, bis Anbieter Strecken hinterlegen. |
| `TXL_…` Länder je Leistung | TX_schemes Fiskalvertretung oder Schwellenüberwachung, wenn T02 mehrere Länder nennt | nur die T02-Länder, nicht sicher | Kein T02-Land wird automatisch übernommen. |
| `RX_consumer` Verbrauchernutzung | R03 mit EU-Land, wenn die Kundengruppe nicht schon Verbraucher nennt | Ja, Nein, Nicht sicher | GPSR-Frage nur bei „Ja" oder feststehender Verbraucher-Kundengruppe. |

