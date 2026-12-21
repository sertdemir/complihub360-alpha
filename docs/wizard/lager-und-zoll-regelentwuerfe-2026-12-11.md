# Lager und Zoll — Regelentwürfe zur Prüfung (11.12.2026)

> Ersetzt durch die zweite Fassung: `lager-und-zoll-regelentwuerfe-2026-12-13.md`.

Sechs Entwürfe zum Beta-Feedback vom 11.12.2026: UK-Lagerprüfung, EORI,
Warentarifnummer (HS-Code) und Intrastat als eigene Zeilen je Land.

**Status: Entwurf.** Die Regeln stehen im Register
(`packages/compliance-engine/storage-rules.ts`), wirken aber weder auf der
Risk Map noch im Wizard, weder auf Staging noch auf Beta. Freigeben kann sie
nur die prüfende Person, mit Kennung und Datum. Wortlaut, Antwortoptionen und
Priorität stammen aus der Umsetzung und stehen mit zur Prüfung.

## Was für alle sechs gilt

- **Auslöser ist der Lagerort**, heute oder geplant, zusammen mit den
  genannten Bedingungen. Trifft eine Bedingung nicht zu, entsteht keine Zeile.
- **Lagerung allein begründet nie eine Pflicht.** Die fünf Zoll- und
  Statistikzeilen können höchstens „Likely" werden, nie „Applies".
- **Ein Plan trägt keine Frist.** Geplante Lagerung zeigt „once you start
  there" statt eines Datums.
- **„Likely" sagt drei Dinge:** warum die Zeile da ist (der Satz unter „Why is
  this here?"), was noch fehlt (die offene Frage) und was als Nächstes zu
  klären ist (derselbe Satz als Aufforderung).
- **„Open"** entsteht, wenn die Zusatzfrage unbeantwortet ist oder mit „Not
  sure" beantwortet wurde. Die Zeile nennt dann genau diese Frage.
- **Rein digitale Angebote und Dienstleistungen** lösen keine der Zeilen aus.
- **DE und UK sind getrennte Zeilen**; das Land steht an jeder Zeile.
- Die Texte sind englisch, wie bei der freigegebenen deutschen Lagerregel.
  Übersetzungen gibt es für Regeltexte bisher nicht.

## 1. UK · UK VAT registration when shipping from stock in the UK

| | |
|---|---|
| Regel | `uk-vat-local-stock`, Version 1, Bereich Tax & VAT, Priorität Medium |
| Auslöser | Lager im UK (heute oder geplant) · kein Sitz im UK · physische Produkte · Verkauf im UK heute oder geplant |
| Offene Frage | „Do you ship orders to customers in the UK from stock held in the UK?" — Yes, we already do / Not yet, but we plan to / No, and we don’t plan to / Not sure |
| Ergebnis | „No" → keine Zeile · „Not sure" oder keine Antwort → Open · geplant → Likely · Lager aktiv, Verkauf läuft und „already" → Applies |
| Wortlaut allgemein | „Check your UK VAT registration requirements when you sell goods that are already in the UK at the point of sale. For sellers without a UK establishment, no turnover threshold applies." |
| Wortlaut geplant | „You plan to hold stock in the UK. Before the first sale from that stock, check whether you need to register for UK VAT. For sellers without a UK establishment, no turnover threshold applies." |
| Wortlaut offen | „Confirm whether orders for customers in the UK will ship from stock in the UK." |
| Hinweis bei Marktplatz | „Different rules can apply to goods you import and then sell through an online marketplace. Check separately who accounts for VAT on those sales." |
| Fundstelle | HM Revenue & Customs, „VAT and overseas goods sold directly to customers in the UK", Abschnitt „Goods that are in the UK at the point of sale" — https://www.gov.uk/guidance/vat-and-overseas-goods-sold-directly-to-customers-in-the-uk (Seitenstand 13.05.2022, gelesen 11.12.2026) |
| Dazu gelesen | VAT Notice 700/1, Abschnitt 9 „Non-established taxable persons" (Stand 05.08.2026): die Registrierungsschwelle gilt für sie nicht. VAT Act 1994, Schedule 1A (legislation.gov.uk): keine Umsatzschwelle. |

Die allgemeine UK-VAT-Zeile unter „Outside what you chose" bleibt daneben
bestehen; diese Zeile ist die konkrete Lagerprüfung.

## 2. UK · GB EORI number for moving goods into Great Britain

| | |
|---|---|
| Regel | `uk-eori-stock`, Version 1, Bereich Logistics & Customs, Priorität Medium |
| Auslöser | Lager im UK (heute oder geplant) · kein Sitz im UK · physische Produkte |
| Offene Frage | „Who brings the goods for your UK stock into Great Britain?" — We do, in our own name / Someone else does (supplier, carrier or fulfilment provider) / The goods are bought inside the country, nothing is imported / Not sure |
| Ergebnis | „bought inside the country" → keine Zeile · „Someone else" → Open mit eigenem Satz · „Not sure" oder keine Antwort → Open · „We do" → Likely |
| Wortlaut allgemein | „Your UK stock points to goods crossing the border. Whoever moves goods to or from Great Britain needs an EORI number that starts with GB. Check whether that is you." |
| Wortlaut geplant | „You plan to hold stock in the UK. If you bring the goods into Great Britain yourself, you need an EORI number that starts with GB before the first shipment." |
| Wortlaut „Someone else" | „Someone else brings the goods into Great Britain. Confirm with them who is named as importer on the customs declaration." |
| Fundstelle | HM Revenue & Customs, „Get an EORI number", Abschnitt „If you’re moving goods to or from Great Britain" — https://www.gov.uk/eori (Seitenstand 07.08.2025, gelesen 11.12.2026) |
| Nicht abgebildet | Nordirland (EORI mit XI) |

## 3. UK · Commodity codes for goods entering the UK

| | |
|---|---|
| Regel | `uk-commodity-code-stock`, Version 1, Bereich Logistics & Customs, Priorität Low |
| Auslöser | Lager im UK (heute oder geplant) · kein Sitz im UK · physische Produkte |
| Offene Frage | „Do you have commodity codes for the products you hold or plan to hold in the UK?" — Yes, for all of them / For some of them / Not yet / Not sure |
| Ergebnis | „Not sure" oder keine Antwort → Open · alle anderen → Likely; bei „Yes" mit dem Zusatz unten |
| Wortlaut allgemein | „Your UK stock points to goods crossing the border. A customs declaration needs a commodity code for each product, so the correct duty and tax are paid." |
| Wortlaut geplant | „You plan to hold stock in the UK. Before the first shipment, each product needs a commodity code for the customs declaration." |
| Zusatz bei „Yes" | „You told us the products are already classified. Keep the codes current when products change." |
| Fundstelle | HM Revenue & Customs, „Trade Tariff: look up commodity codes, duty and VAT rates", Einleitung — https://www.gov.uk/trade-tariff (Seitenstand 11.05.2017, gelesen 11.12.2026) |
| Schwäche | Die Seite ist die Startseite des Tarifdienstes, kein Gesetzestext. |

## 4. DE · EORI number for importing goods into the EU

| | |
|---|---|
| Regel | `de-eori-stock`, Version 1, Bereich Logistics & Customs, Priorität Medium |
| Auslöser | Lager in Deutschland (heute oder geplant) · kein Sitz in der EU · physische Produkte |
| Offene Frage | „Who brings the goods for your stock in Germany into the EU?" — dieselben vier Antworten wie in Regel 2 |
| Ergebnis | wie Regel 2 |
| Wortlaut allgemein | „Your stock in Germany points to goods entering the EU. A business not established in the EU registers for an EORI number with the customs authorities where it first lodges a declaration. Check whether you lodge it yourself." |
| Wortlaut geplant | „You plan to hold stock in Germany. If you bring the goods into the EU yourself, you need an EORI number before the first customs declaration." |
| Wortlaut „Someone else" | „Someone else brings the goods into the EU. Confirm with them who lodges the customs declaration." |
| Fundstelle | Verordnung (EU) Nr. 952/2013 (Unionszollkodex), Art. 9 Abs. 2 — https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32013R0952 (gelesen 11.12.2026) |
| Dazu gelesen | EORI-Seite der Europäischen Kommission (taxation-customs.ec.europa.eu) |
| Schwäche | Gelesen wurde die Fassung von 2013; die konsolidierte Fassung vom 12.12.2022 nicht. |

## 5. DE · Customs tariff codes (HS codes) for goods entering the EU

| | |
|---|---|
| Regel | `de-customs-classification-stock`, Version 1, Bereich Logistics & Customs, Priorität Low |
| Auslöser | Lager in Deutschland (heute oder geplant) · kein Sitz in der EU · physische Produkte |
| Offene Frage | „Do you have customs tariff codes (HS codes) for the products you hold or plan to hold in Germany?" — dieselben vier Antworten wie in Regel 3 |
| Ergebnis | wie Regel 3 |
| Wortlaut allgemein | „Your stock in Germany points to goods entering the EU. Each product is classified under a subheading of the Combined Nomenclature; the code decides which duties and measures apply." |
| Wortlaut geplant | „You plan to hold stock in Germany. Before the first import, each product needs its customs tariff code." |
| Fundstelle | Verordnung (EU) Nr. 952/2013 (Unionszollkodex), Art. 57 Abs. 1 — derselbe Link (gelesen 11.12.2026) |
| Schwäche | Art. 57 Abs. 1 beschreibt die Einreihung. Dass die Zollanmeldung die Nummer verlangt, steht dort nicht wörtlich. |

## 6. DE · Intrastat reporting for goods moving between Germany and other EU countries

| | |
|---|---|
| Regel | `de-intrastat-stock`, Version 1, Bereich Logistics & Customs, Priorität Low |
| Auslöser | Lager in Deutschland (heute oder geplant) · physische Produkte. Der Sitz spielt keine Rolle. |
| Offene Frage | „Will goods move between your stock in Germany and other EU countries?" — Yes / No, only within Germany or from outside the EU / Not sure |
| Ergebnis | „No" → keine Zeile · „Not sure" oder keine Antwort → Open · „Yes" → Likely |
| Wortlaut allgemein | „Goods moving between your stock in Germany and other EU countries can require statistical (Intrastat) declarations once the value passes the national reporting threshold. Check the current threshold and whether your volumes reach it." |
| Wortlaut geplant | „You plan to hold stock in Germany. If goods will move between Germany and other EU countries, check the current Intrastat reporting threshold before you start." |
| Fundstelle | Verordnung (EU) 2019/2152 (europäische Unternehmensstatistiken), Warenverkehr innerhalb der Union |
| **Nicht belegt** | Die Verordnung war am 11.12.2026 auf EUR-Lex nicht abrufbar, die Seite des Statistischen Bundesamts zu den Anmeldeschwellen nicht auffindbar. Titel, Link und Prüfdatum sind im Entwurf deshalb leer, und der Wortlaut nennt keine Schwelle. So lässt sich die Regel nicht freigeben. |

## Offen für die Prüfung

1. **Wer nicht selbst einführt (Regeln 2 und 4):** Die Zeile bleibt „Open"
   mit dem Satz, das mit der anderen Partei zu klären. Soll sie in dem Fall
   stattdessen entfallen?
2. **„Yes, for all of them" bei der Tarifnummer (Regeln 3 und 5):** Die Zeile
   bleibt als „Likely" mit dem Hinweis, die Nummern aktuell zu halten. Soll
   sie entfallen?
3. **Intrastat (Regel 6):** Es fehlen die amtliche Fundstelle für die deutsche
   Anmeldeschwelle und die Bestätigung, welche Warenbewegungen zählen.
4. **Doppelte Zeilen:** Die Risk Map führt daneben weiter die allgemeinen
   Zeilen „EORI Registration", „Customs Classification (HS Codes)" und
   „Intrastat Declarations". Nach einer Freigabe stünden beide nebeneinander.
   Vorschlag: Wo eine Lagerregel für das Land greift, entfällt die allgemeine
   Zeile für dieses Land.
5. **Die Zusatzfragen** erscheinen nach der Freigabe im Lagerschritt des
   Wizards, je Lagerland.
