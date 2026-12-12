# Zuordnung Karte und Antwort zu Leistungscode — Karte für Karte (12.12.), unbestätigt

Von der Mitgründerin angefordert (12.12.2026). **Vorschlag, fachlich ungeprüft. Keine dieser Zuordnungen ist im Code aktiv.** Aktiv ist allein „Tax registration" → `tax-vat.registrations` bei VAT/GST.

Grundlage: die gebauten Karten in `apps/vs1-demo/ui/src/components/home/wizardDomainCards.ts` (Stand `7463eded`) und die 50 Leistungscodes aus `services/compliance-api/src/serviceCatalog.ts`. Die Codeliste ist aus dem Repo gelesen, nicht erneut aus der Datenbank.

## Legende

Spalte **Fehlt**:

- **Freigabe** — Frage und Code sind vorhanden, es fehlt nur die Freigabe der Mitgründerin der Zuordnung.
- **Frage** — die vorhandenen Karten unterscheiden nicht genau genug; erst eine Folgefrage ergänzen.
- **Code** — es gibt keinen passenden Leistungscode; erst einen anlegen.
- **Feld** — die Leistung lässt sich zuordnen, ein angefragtes Detail steht aber nicht im Anbieterprofil.
- **unsicher** — Code vorhanden, aber ob er die Antwort trifft, kann ich fachlich nicht beurteilen.

Alles ohne Freigabe erscheint als „Nicht einzeln geprüft". „Not sure" bekommt nirgends einen Code.

## Tax / VAT

Land je Leistung: T02. Alle Codes des Bereichs sind Umsatzsteuer-Leistungen und gelten nur, wenn T03 = VAT/GST.

| Karte und Antwort | Code | Fehlt |
|---|---|---|
| T01 Tax registration + T03 VAT/GST | `tax-vat.registrations` | nichts, bestätigt und aktiv |
| T01 Returns and ongoing support + T05 Upcoming / Overdue / Correcting past returns + T03 VAT/GST | `tax-vat.returns` | Freigabe |
| T01 Returns and ongoing support + T05 Not sure | keiner | bleibt ungeprüft |
| T01 Update or close + T08 Close a registration + T03 VAT/GST | `tax-vat.deregistration` | Freigabe |
| T01 Update or close + T08 Business details / Tax scheme or status | keiner | Code (Registrierung ändern) |
| T01 Review and advice + T07 Tax on sales or purchases + T03 VAT/GST | `tax-vat.transaction-review` | unsicher |
| T01 Review and advice + T07 Registration requirements / Existing setup / Business change / Tax planning | keiner | Code (Beratung) |
| T01 Notice or existing issue + T06 (alle fünf Fälle) | keiner | Code |
| T03 Sales tax / Business income tax / Payroll taxes, jede Leistung | keiner | Code je Steuerart |
| `tax-vat.oss-ioss`, `tax-vat.fiscal-representation`, `tax-vat.threshold-monitoring` | vorhanden | Frage: keine Karte führt dorthin |

T10 (Rechtsform bei Ertragsteuer) und T09 (Land der Beschäftigten) sind Details ohne Anbieterfeld.

## EPR & Packaging

Land je Leistung: E05. Welches Regelwerk gemeint ist (Verpackung, Elektrogeräte, Batterien), folgt aus den Produkt- und Verpackungsangaben E01–E03, nicht aus E06.

| Karte und Antwort | Code | Fehlt |
|---|---|---|
| E06 Register, update or close + E08 Start or complete a registration, Verpackung laut E01–E03 | `product-packaging.packaging` | Freigabe |
| dasselbe, Elektrogeräte laut E01–E03 | `environment.weee` | Freigabe |
| dasselbe, Batterien laut E01–E03 | `environment.batteries` | Freigabe |
| E08 Update a registration | keiner | Code |
| E08 Close a registration | keiner | Code |
| E06 Reporting and fees + E09 Upcoming / Overdue / Correct past reporting | `product-packaging.reporting` | Freigabe |
| E06 Reporting and fees + E09 Calculate quantities or fees | `product-packaging.eco-fees` oder `.reporting` | unsicher |
| E06 Take-back or recycling | `product-packaging.take-back` | Freigabe; Sammelantwort ohne Folgefrage |
| E06 Authorized representative | `product-packaging.authorized-rep` | Frage: prüfen, neu benennen und wechseln sind nicht getrennt |
| E06 Check requirements | keiner | Code |
| E06 Notice or existing issue + E10 (alle Fälle) | keiner | Code |

## Data & Privacy

Land je Leistung: D04. Personengruppe (D02), Tätigkeit (D05) und Rolle (D06) stehen nicht im Anbieterprofil.

| Karte und Antwort | Code | Fehlt |
|---|---|---|
| D01 Privacy review and advice + D12 Understand requirements / Review current practices | `data-privacy.assessments` | Freigabe |
| D12 Using data across countries | `data-privacy.transfers` | Freigabe |
| D12 New product or project | `data-privacy.dpia` | unsicher |
| D12 Sharing data with other organizations | keiner | unsicher, ob `data-privacy.dpa` passt |
| D01 Policies and agreements + D07 Website or app privacy notice | `data-privacy.notices` | Freigabe; Feld: Handlung aus D08 (erstellen, prüfen, aktualisieren) |
| D07 Staff or recruitment privacy notice | `data-privacy.notices` | Freigabe; Feld: Personengruppe und Handlung |
| D07 Client or supplier data agreements | `data-privacy.dpa` | Freigabe; Feld: Handlung |
| D07 Internal privacy policies | keiner | Code |
| D01 Ongoing privacy support + D09 (alle vier) | keiner | Code |
| D01 Request, complaint or authority notice + D10 Request from an individual | `data-privacy.rights-requests` | Freigabe |
| D10 Privacy complaint / Authority notice | keiner | Code |
| D01 Data breach + D11 Assess / Respond / Review a past incident | `data-privacy.breach-support` | Freigabe |
| `data-privacy.ropa` | vorhanden | Frage: keine Karte führt dorthin |

## Marketing

Land je Leistung: M03. Die Handlung aus M02 (prüfen, einrichten, laufend, Vorfall) steht nicht im Anbieterprofil.

| Karte und Antwort | Code | Fehlt |
|---|---|---|
| M01 Cookies and tracking (+ M04 Website / App) | `marketing-seo.cookies` | Freigabe; Feld: Handlung |
| M01 Email/SMS marketing (+ M05 Kanal) | `marketing-seo.email-sms` | Freigabe; Feld: Handlung |
| M01 Advertising and product claims + M06 Ads and social media / Claims about products | `marketing-seo.advertising-claims` | Freigabe |
| M06 Prices, discounts and offers | `marketing-seo.advertising-claims` | unsicher |
| M01 Influencers, affiliates and reviews + M07 Influencer promotions / Affiliate marketing | `marketing-seo.influencer-affiliate` | Freigabe |
| M07 Customer reviews or testimonials | keiner | Code |
| M01 Consent and opt-out + M08 Collecting consent / Recording or managing choices | `marketing-seo.consent` | Freigabe |
| M08 Unsubscribes or opt-outs | `marketing-seo.suppression` | Freigabe |
| M01 Search and AI visibility + M10 | keiner | Code |
| M01 Notice or existing issue + M09 | keiner | Code |

## Company Setup & Filings

Land je Leistung: C02 bei Gründung, C07 bei Registrierung an weiterem Ort. Für Änderung, laufende Aufgaben und Schließung fragt keine Karte ein Land.

| Karte und Antwort | Code | Fehlt |
|---|---|---|
| C01 New company formation | `corporate-structure.formation` | Freigabe |
| C01 Register an existing company in … | `corporate-structure.qualification` | Freigabe |
| C01 Close a company + C14 A company | `corporate-structure.closure` | Freigabe; Frage: Land |
| C14 A branch or local registration | keiner | unsicher, ob `.closure` passt; Frage: Land |
| C01 Filings and ongoing support + C10 Registered address or agent + C13 Registered agent | `corporate-structure.registered-agent` | Freigabe; Frage: Land |
| C13 Registered address | keiner | Code (Registrierungsadresse ist eine eigene Leistung); Frage: Land |
| C13 Both | `corporate-structure.registered-agent` und der neue Code | beide einzeln bestätigen; Frage: Land |
| C13 Not sure | keiner | bleibt ungeprüft |
| C10 Ongoing filings (+ C11, C12) | `corporate-structure.annual-filings` | unsicher: „laufende Meldungen" ist breiter als der Jahresabschluss; Frage: Land |
| C10 Company records or registers | `corporate-structure.ownership-filings` | unsicher; Frage: Land |
| C10 Company administration | keiner | Code |
| C01 Update details or structure + C09 Company type or structure | `corporate-structure.restructuring` | unsicher; Frage: Land |
| C09 Ownership or shares | `corporate-structure.ownership-filings` | unsicher; Frage: Land |
| C09 Name or address / Directors / Other details | keiner | Code |

## Product Compliance

Land je Leistung: R03. Produktgruppe (R02, R12–R16), Rolle (R04) und vorhandene Unterlagen (R05) stehen nicht im Anbieterprofil.

| Karte und Antwort | Code | Fehlt |
|---|---|---|
| R01 Testing, certification and approvals + R06 Arrange or carry out testing | `product-compliance.testing` | Freigabe; Feld: Produktgruppe |
| R06 Certification or approval applications | `product-compliance.ce-marking` | unsicher: nur wenn es um CE geht; Frage: welches Zeichen |
| R06 Identify required tests / Review existing reports | keiner | Code |
| R01 Registrations and compliance documents + R07 Create / Review or update documents | `product-compliance.documentation` | Freigabe; Feld: Produktgruppe |
| R07 New registrations / Update or renew / Change provider / Resolve an issue | keiner | Code |
| R01 Labels, warnings and instructions + R08 Create new / Review or update | `product-compliance.labeling` | Freigabe; Feld: Produktgruppe |
| R08 Translate or adapt for another market | `product-compliance.labeling` | unsicher |
| R01 Responsible person + R09 Appoint a new / Change an existing | `product-compliance.responsible-person` | Freigabe |
| R09 Check whether one is needed / Review current arrangements | keiner | Code (Beratung) |
| R01 Product issue, notice or recall + R10 Withdrawal or recall | `product-compliance.recalls` | Freigabe |
| R10 Safety concern / Authority notice / Marketplace request / Another issue | keiner | Code |
| R01 Review and advice + R11 | keiner | Code |
| `product-compliance.gpsr` | vorhanden | Frage: keine Karte führt dorthin |

## Logistics & Customs

Land je Leistung: G07 für Lagerung, sonst die eigene Länderfrage der Leistung. „3PL" bestätigt keine Einzelleistung.

| Karte und Antwort | Code | Land | Fehlt |
|---|---|---|---|
| G01 Warehousing/fulfillment + G06 Storage | `logistics-customs.warehousing` | G07 | Freigabe |
| G06 Order fulfillment | keiner | eigene Frage | Code (Fulfilment) |
| G06 Returns handling | keiner | eigene Frage | Code (Retouren) |
| G06 Marketplace preparation | keiner | eigene Frage | Code |
| G01 Customs clearance | `logistics-customs.declarations` oder `.broker` | eigene Frage | Frage: Anmeldung selbst oder Vertretung durch Zollagent |
| G01 Duties, classification or origin + G10 Customs product codes (HS codes) | `logistics-customs.classification` | eigene Frage | Freigabe |
| G10 Customs duties and import tax / Customs value / Origin or trade agreements / Duty relief or refunds | keiner | eigene Frage | Code je Thema |
| G01 Import/export review and advice + G11 Registrations, licenses or permits | `logistics-customs.customs-registration` | eigene Frage | unsicher: der Code meint die Zollregistrierung |
| G11 Requirements / Documents or processes / Review current arrangements | `logistics-customs.import-export` | eigene Frage | unsicher: Oberbegriff |
| G11 Local importer/exporter support | keiner | eigene Frage | Code |
| G01 Shipping/freight + G04 Parcel/courier | keiner | keine | Code (Paket); Frage: Herkunft und Ziel (G02 nicht gebaut); Feld: Strecke |
| G04 Freight (+ G05 Verkehrsträger) | keiner | keine | Code (Fracht); Frage: Herkunft und Ziel; Feld: Strecke, Verkehrsträger |
| G01 Shipment or customs issue + G12 | keiner | eigene Frage | Code |

G08 (besondere Handhabung) und G03 (einmalig oder laufend) sind Details ohne Anbieterfeld.

## Legal Support

Es gibt keinen einzigen Code. Land je Thema: J02. Thema und Handlung werden getrennt erfasst (J01 und J03 je Thema).

| Karte und Antwort | Code | Fehlt |
|---|---|---|
| J01 je Thema (Marken & IP, Verträge, Arbeitsrecht, Streitfälle, Transaktionen, Gewerbeimmobilien, Regulatorik) | keiner | Code je Thema (sieben) |
| J03 je Thema: Advice or review / Prepare or update documents / Applications or registrations / Dispute / Ongoing support / Take over | keiner | Feld: Handlungen je Thema im Anbieterprofil. Das Thema allein bestätigt die Handlung nicht. |
| J13 Notarize signatures or documents | keiner | Code |
| J13 Certify copies | keiner | Code |
| J13 Notarial deeds or transactions | keiner | Code |
| J13 Apostille or legalization support | keiner | Code |
| J15 In person / Online | keiner | Feld: Durchführungsart |
| Teilgebiete J04, J06, J07, J10, J11, J12 und Stand des Streits J08, J09 | keiner | Feld: Teilgebiet |

Offen für die Mitgründerin: J03 trennt „Advice or review" von „Prepare or update documents". Reicht das für „Vertragsprüfung statt Vertragserstellung", oder soll „update" von „prepare" getrennt werden?

## Environmental & Chemical

Land je Leistung: H02. Vorhanden sind nur `environment.weee`, `environment.batteries` und `environment.reach`. Keine Karte fragt, um welches Regelwerk es geht; H01 nennt nur die Art des Materials.

| Karte und Antwort | Code | Fehlt |
|---|---|---|
| H03 Registrations or notifications + H05 New filing | `environment.weee` / `.batteries` / `.reach` | Frage: welches Regelwerk |
| H05 Continue / Update or maintain / Take over / Resolve an issue | keiner | Code; Frage: Regelwerk |
| H03 Substance restrictions or product checks + H06 | nicht automatisch `environment.reach` | Frage: Regelwerk |
| H03 Safety data sheets / hazard labels + H07, H08 | keiner | Code je Dokument (Sicherheitsdatenblatt, Gefahrenkennzeichnung) |
| H03 Local representative + H09 | keiner | Code |
| H03 Ongoing reporting or updates + H10 | keiner | Code |
| H03 Authority notice or existing issue + H11 | keiner | Code |
| H03 Review and advice + H12 | keiner | Code |

H04 (Rolle in der Lieferkette) ist ein Detail ohne Anbieterfeld.

## Zusammenfassung

- **Nur Freigabe fehlt:** 29 Zuordnungen (Tax 2, EPR 5, Data 7, Marketing 6, Company 2, Product 5, Logistik 2: Lagerung und Tarifierung). Bei Data, Marketing und Product bleibt daneben ein Detail ungeprüft, solange das Anbieterfeld fehlt.
- **Erst eine Frage:** Zollabfertigung (Anmeldung oder Zollagent), Bevollmächtigter bei EPR, Regelwerk im Umweltbereich, Land bei Änderung, laufenden Aufgaben und Schließung einer Gesellschaft, Herkunft und Ziel bei Paket und Fracht, Zeichen bei Zertifizierung. Dazu fünf Codes, zu denen keine Karte führt: OSS/IOSS, Fiskalvertretung, Schwellenüberwachung, Verarbeitungsverzeichnis, GPSR.
- **Erst ein Code:** Fulfilment, Retouren, Paket, Fracht, Marktplatz-Vorbereitung; Legal je Thema und je Notarleistung; Beratung, Behördenfall und Änderung in fast jedem Bereich; alle Steuerarten außer Umsatzsteuer; Umwelt außer WEEE, Batterien, REACH.
- **Erst ein Anbieterfeld:** Strecke und Verkehrsträger, Handlung (Data, Marketing, Legal), Personengruppe, Produktgruppe, Teilgebiet, Durchführungsart, Sprache.

Die Zahl 29 ist von Hand aus den Tabellen gezählt.

## Abnahmefälle (Vorschlag)

1. **Eindeutiger Treffer:** Tax registration, VAT/GST, Deutschland → `tax-vat.registrations` (aktiv).
2. **Sammelantwort ohne Folgefrage:** G01 Customs clearance → bleibt „Nicht einzeln geprüft", bis die Folgefrage Anmeldung oder Zollagent trennt.
3. **Treffer mit fehlendem Anbieterfeld:** D07 Staff or recruitment privacy notice → Leistung `data-privacy.notices` im Land bestätigt, Personengruppe steht getrennt unter „Angaben, die wir nicht prüfen können". Braucht die Freigabe dieser einen Zuordnung.
4. **Logistik:** Lager im UK (G07), Fulfilment und Retouren in den USA (eigene Länderfragen). Solange Codes für Fulfilment und Retouren fehlen, stehen beide als „Nicht einzeln geprüft" mit Land.

## Vorbereitete Codes und Felder

Die Migration `20261212000000_prepared_service_codes_and_provider_fields.sql` legt die in der Spalte „Fehlt: Code" genannten Codes inaktiv an (`active = false`), dazu die Anbieterfelder `actions`, `people_groups`, `document_types`, `product_groups`, `subtopics`, `delivery_modes`, `transport_modes` und die Tabelle `provider_service_routes`. Nichts davon wird vom Matching gelesen, bis Code und Zuordnung freigegeben sind.
