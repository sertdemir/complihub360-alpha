# Lager und Zoll — Regelentwürfe, zweite Fassung (13.12.2026)

> **Ersetzt** durch die dritte Fassung: `lager-und-zoll-regelentwuerfe-fassung-3-2026-12-13.md`.

Zweite Fassung der Entwürfe zum Beta-Feedback vom 11.12.2026, überarbeitet
nach der Rückmeldung der Fachprüfung vom 12.12.2026. Sie ersetzt
`lager-und-zoll-regelentwuerfe-2026-12-11.md`.

**Status: Entwurf.** Die Regeln stehen im Register
(`packages/compliance-engine/storage-rules.ts`), wirken aber weder auf der
Risk Map noch im Wizard, weder auf Staging noch auf Beta. Freigeben kann sie
nur die prüfende Person, mit Kennung und Datum. Wortlaut, Antwortoptionen und
Priorität stammen aus der Umsetzung und stehen mit zur Prüfung. Die Tabellen
unten sind aus den Regeln selbst erzeugt.

## Was sich gegenüber der ersten Fassung ändert

1. **UK-Umsatzsteuer: Direktverkauf und Marktplatz sind zwei Regeln.** Es sind
   jetzt sieben Entwürfe statt sechs. Wer beide Wege nutzt, bekommt beide
   Zeilen. Entscheidend ist in beiden, wo die Ware zum Zeitpunkt des Verkaufs
   liegt. Die Marktplatz-Zeile wird nie „Applies": Der Marktplatz rechnet die
   Umsatzsteuer ab, offen ist, ob der Verkäufer sich registrieren muss. Bei
   Geschäftskunden steht der Hinweis, dass der Verkäufer zuständig bleibt.
2. **EORI und Warennummer: Der Lagerort allein löst nichts aus.** Gefragt wird
   erst der Warenweg, dann die Rolle bei der Zollanmeldung. Übernimmt ein
   Dienstleister die Anmeldung und ist unklar, in wessen Namen, bleibt die
   Zeile „Open". Ohne Einfuhr entfällt nur diese Einfuhr-Zeile; der Text sagt,
   dass Ausfuhr und Transit damit nicht geprüft sind.
3. **GB oder Nordirland.** Die GB-EORI-Zeile fragt zuerst den Landesteil.
   Solange er offen ist, bleibt die Zeile „Open". Für Nordirland sagt die
   Zeile, dass wir das noch nicht geprüft haben.
4. **Warennummer vorhanden: keine Zeile.** Sind nach Angabe alle Nummern
   vorhanden, entsteht kein „Likely". Die Zeile entfällt, sie wird nicht als
   „Done" gezeigt.
5. **Intrastat: Richtung und Warenwert.** Die Schwellen stehen jetzt im
   Wortlaut: über 3 Mio. € für Eingänge, über 1 Mio. € für Versendungen, je
   im laufenden oder vorangegangenen Kalenderjahr. Gefragt wird je Richtung.
   Reine Inlandsbewegungen und reine Drittlandsimporte lösen nichts aus; die
   Frage nennt eigene Lagerverbringungen ausdrücklich.
6. **Folgefragen erscheinen erst nach der Antwort, von der sie abhängen.**
   Dafür darf eine Zusatzfrage jetzt an einer früheren Angabe derselben Regel
   hängen.
7. **Vertriebsweg „Nicht sicher" oder „Entscheide ich noch"** gilt als
   unbekannt: Die UK-Zeilen bleiben dann offen, statt zu entfallen.

## Was für alle sieben gilt

- **Lagerung allein begründet nie eine Pflicht.** Die Zoll- und
  Statistikzeilen und die Marktplatz-Zeile können höchstens „Likely" werden.
- **Ein Plan trägt keine Frist**, und keine Zeile führt einen Countdown.
- **„Open"** entsteht, wenn eine Zusatzfrage unbeantwortet ist oder mit „Not
  sure" beantwortet wurde. Die Zeile nennt dann genau diese Frage.
- **Rein digitale Angebote und Dienstleistungen** lösen keine der Zeilen aus.
- Die Texte sind englisch, wie bei der freigegebenen deutschen Lagerregel.

## Offene Punkte für die Prüfung

- **Rolle bei der Zollanmeldung:** Die Antwort „Someone else imports in their
  own name and for their own account; we buy the goods after import" lässt die
  EORI-Zeile entfallen. Die Antworten „we lodge it ourselves" und „a provider
  lodges it in our name or on our behalf" führen zu „Likely". Diese Zuordnung
  ist ein Vorschlag der Umsetzung; die gelesenen Quellen sagen das nicht
  wörtlich.
- **Nicht an der Quelle gelesen:** § 14 AHStatG und § 32 AHStatDV
  (gesetze-im-internet.de war am 13.12.2026 nicht abrufbar) sowie die
  Delegierte Verordnung (EU) 2015/2446, Art. 5 und Anhang B. Für Intrastat
  steht deshalb die Seite des Statistischen Bundesamts als Fundstelle.
- **Nicht abgebildet:** Nordirland (XI-EORI), die Befreiung von der
  Registrierung bei ausschließlich nullbesteuerten Waren, Ausfuhr und Transit
  als eigene Prüfungen.
- **Noch nicht gebaut:** dass eine spezifische Zeile die allgemeine ersetzt,
  wenn Pflicht, Land und Warenweg übereinstimmen. Solange die Regeln Entwürfe
  sind, erzeugen sie keine Zeile, die etwas ersetzen könnte; das folgt mit
  der Freigabe.

## 1. UK · UK VAT registration for direct sales from stock in the UK

| | |
|---|---|
| Regel | `uk-vat-local-stock`, Version 2, Bereich tax-vat, Priorität medium |
| Auslöser | Lager in UK (heute oder geplant) · established_in_jurisdiction = no · offering enthält physical · sells_in_jurisdiction ∈ {current, planned} · channels ∈ {own-site, direct, stores} |
| Frage 1 | „When a customer in the UK orders directly from you, are the goods already in the UK?" — Yes, we already sell from stock there [already] / Not yet, but we plan to [planned] / No, and we don’t plan to [no] / Not sure [not_sure] |
| Wenn Antwort ships_from_local_stock = no | keine Zeile: „The goods you sell directly to customers in the UK are not in the UK at the point of sale." |
| Wenn Antwort ships_from_local_stock = not_sure | Open: „Confirm whether the goods you sell directly are in the UK at the point of sale." |
| Wenn channels enthält marketplaces | Hinweis an der Zeile: „This covers your direct sales. Your marketplace sales follow different rules and are assessed separately." |
| Obergrenze | Applies nur, wenn sells_in_jurisdiction = current und Antwort ships_from_local_stock = already; sonst Likely |
| Wortlaut allgemein | „Check your UK VAT registration when you sell goods directly to customers and the goods are already in the UK at the point of sale. For sellers without a UK establishment, no turnover threshold applies." |
| Wortlaut geplant | „You plan to hold stock in the UK. Before the first direct sale from that stock, check whether you need to register for UK VAT. For sellers without a UK establishment, no turnover threshold applies." |
| Wortlaut, Standort unbestätigt | „You named the UK as a storage location but have not confirmed it. If you sell directly from stock there, check your UK VAT registration requirements." |
| Fundstelle | HM Revenue & Customs, „VAT and overseas goods sold directly to customers in the UK", Section “Goods that are in the UK at the point of sale” — https://www.gov.uk/guidance/vat-and-overseas-goods-sold-directly-to-customers-in-the-uk (amtliche Erläuterung, Stand 2022-05-13, gelesen 2026-12-13) |
| Vermerk zur Quelle | An der Quelle gelesen am 11. und 13.12.2026 (Seitenstand 13.05.2022). Dazu VAT Notice 700/1, Abschnitt 9 (NETP, Stand 05.08.2026) und VAT Act 1994 Schedule 1A. |

## 2. UK · UK VAT for marketplace sales from stock in the UK

| | |
|---|---|
| Regel | `uk-vat-marketplace-stock`, Version 1, Bereich tax-vat, Priorität medium |
| Auslöser | Lager in UK (heute oder geplant) · established_in_jurisdiction = no · offering enthält physical · sells_in_jurisdiction ∈ {current, planned} · channels enthält marketplaces |
| Frage 1 | „When a customer in the UK orders through a marketplace, are the goods already in the UK?" — Yes, they already are [already] / Not yet, but we plan to [planned] / No, and we don’t plan to [no] / Not sure [not_sure] |
| Wenn Antwort marketplace_stock = no | keine Zeile: „The goods you sell through a marketplace are not in the UK at the point of sale." |
| Wenn Antwort marketplace_stock = not_sure | Open: „Confirm whether the goods you sell through a marketplace are in the UK at the point of sale." |
| Wenn customers ∈ {businesses, both} | Hinweis an der Zeile: „For sales to UK VAT-registered business customers, the seller stays responsible for the VAT, not the marketplace." |
| Obergrenze | Likely — nie Applies |
| Wortlaut allgemein | „For goods in the UK at the point of sale, the marketplace accounts for the VAT on sales by a seller without a UK establishment. You remain responsible for import VAT and customs duty when the goods first enter the UK. Check whether you need to register for UK VAT or can apply for exemption from registration." |
| Wortlaut geplant | „You plan to sell through a marketplace from stock in the UK. The marketplace accounts for the VAT on those sales. Before you start, check who pays import VAT when the goods enter the UK and whether you need to register for UK VAT." |
| Wortlaut, Standort unbestätigt | „You named the UK as a storage location but have not confirmed it. If you sell through a marketplace from stock there, check who accounts for the VAT and whether you need to register." |
| Fundstelle | HM Revenue & Customs, „VAT and overseas goods sold to customers in the UK using online marketplaces", Section “Goods that are in the UK at the point of sale” — https://www.gov.uk/guidance/vat-and-overseas-goods-sold-to-customers-in-the-uk-using-online-marketplaces (amtliche Erläuterung, Stand 2022-05-13, gelesen 2026-12-13) |
| Vermerk zur Quelle | An der Quelle gelesen am 13.12.2026 (Seitenstand 13.05.2022). |

## 3. UK · GB EORI number for importing goods into Great Britain

| | |
|---|---|
| Regel | `uk-eori-stock`, Version 2, Bereich logistics-customs, Priorität medium |
| Auslöser | Lager in UK (heute oder geplant) · established_in_jurisdiction = no · offering enthält physical |
| Frage 1 | „Where in the UK is, or will be, your stock?" — Great Britain (England, Scotland or Wales) [gb] / Northern Ireland [ni] / Both [both] / Not sure [not_sure] |
| Frage 2 (nur wenn Antwort stock_part ∈ {gb, both}) | „How do the goods reach your stock in Great Britain?" — They are brought in from outside Great Britain [imported] / They are bought inside Great Britain; nothing crosses the border [domestic] / Both [both] / Not sure [not_sure] |
| Frage 3 (nur wenn Antwort stock_part ∈ {gb, both} und Antwort goods_route ∈ {imported, both}) | „Who lodges the customs declaration when the goods enter Great Britain?" — We lodge it ourselves, in our own name [own_name] / A provider lodges it in our name or on our behalf [in_our_name] / Someone else imports in their own name and for their own account; we buy the goods after import [other_importer] / A provider handles it; we don’t know in whose name [provider_unclear] / Not sure [not_sure] |
| Wenn Antwort stock_part = not_sure | Open: „Confirm whether your UK stock is in Great Britain or in Northern Ireland. Different EORI numbers apply." |
| Wenn Antwort stock_part = ni | Open: „Your stock is in Northern Ireland. Different rules apply there (an EORI number starting with XI, or one from an EU country). We have not assessed this yet." |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock are bought inside Great Britain; nothing is imported on this route. Exports or transit from that stock are not covered by this check." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Great Britain." |
| Wenn Antwort declarant = other_importer | keine Zeile: „Someone else imports the goods in their own name and for their own account; you buy them after import." |
| Wenn Antwort declarant ∈ {provider_unclear, not_sure} | Open: „A provider handles the customs declaration. Confirm with them whether they act in your name or in their own, and for whose account." |
| Wenn Antwort stock_part = both | Hinweis an der Zeile: „This covers Great Britain. Your stock in Northern Ireland follows different rules, which we have not assessed yet." |
| Obergrenze | Likely — nie Applies |
| Wortlaut allgemein | „Goods for your stock are brought into Great Britain, and the customs declaration is lodged by you or in your name. Whoever moves goods to or from Great Britain needs an EORI number that starts with GB." |
| Wortlaut geplant | „You plan to bring goods into Great Britain for your stock. If the customs declaration is lodged by you or in your name, you need an EORI number that starts with GB before the first shipment." |
| Fundstelle | HM Revenue & Customs, „Get an EORI number", Section “If you’re moving goods to or from Great Britain” — https://www.gov.uk/eori/Check-which-EORI-number-you-need (amtliche Erläuterung, Stand 2025-08-07, gelesen 2026-12-13) |
| Vermerk zur Quelle | An der Quelle gelesen am 11. und 13.12.2026 (Seitenstand 07.08.2025). Nordirland (XI-EORI) ist nicht abgebildet; die Seite nennt die Vertretungsfrage nicht — die Unterscheidung "in wessen Namen" ist ein Vorschlag der Umsetzung. |

## 4. UK · Commodity codes for goods entering the UK

| | |
|---|---|
| Regel | `uk-commodity-code-stock`, Version 2, Bereich logistics-customs, Priorität low |
| Auslöser | Lager in UK (heute oder geplant) · established_in_jurisdiction = no · offering enthält physical |
| Frage 1 | „How do the goods reach your UK stock?" — They are brought in from outside the UK [imported] / They are bought inside the UK; nothing crosses the border [domestic] / Both [both] / Not sure [not_sure] |
| Frage 2 (nur wenn Antwort goods_route ∈ {imported, both}) | „Do you have commodity codes for the products you bring into the UK?" — Yes, for all of them [yes] / For some of them [partly] / Not yet [no] / Not sure [not_sure] |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your UK stock are bought inside the UK; no import declaration is made on this route. Exports or transit from that stock are not covered by this check." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your UK stock. A commodity code is needed where a customs declaration is made." |
| Wenn Antwort classified = yes | keine Zeile: „According to your answer, all products already have commodity codes." |
| Wenn Antwort classified = not_sure | Open: „Confirm whether the products you bring into the UK already have commodity codes." |
| Obergrenze | Likely — nie Applies |
| Wortlaut allgemein | „Goods for your stock are brought into the UK. The correct commodity code has to be identified before an import declaration can be completed; it decides the rate of customs duty." |
| Wortlaut geplant | „You plan to bring goods into the UK for your stock. Before the first import declaration, each product needs its commodity code." |
| Fundstelle | HM Revenue & Customs, „Using commodity codes and related additional codes in the Customs Declaration Service", Introductory text and section “Data element 6/14: combined nomenclature code” — https://www.gov.uk/guidance/using-commodity-codes-and-related-additional-codes-in-the-customs-declaration-service (amtliche Erläuterung, Stand 2025-02-10, gelesen 2026-12-13) |
| Vermerk zur Quelle | An der Quelle gelesen am 13.12.2026 (Seitenstand 10.02.2025). |

## 5. DE · EORI number for importing goods into the EU

| | |
|---|---|
| Regel | `de-eori-stock`, Version 2, Bereich logistics-customs, Priorität medium |
| Auslöser | Lager in DE (heute oder geplant) · established_in_eu = no · offering enthält physical |
| Frage 1 | „How do the goods reach your stock in Germany?" — They are brought in from outside the EU [imported] / They are bought inside the EU; nothing crosses the border [domestic] / Both [both] / Not sure [not_sure] |
| Frage 2 (nur wenn Antwort goods_route ∈ {imported, both}) | „Who lodges the customs declaration when the goods enter the EU?" — We lodge it ourselves, in our own name [own_name] / A provider lodges it in our name or on our behalf [in_our_name] / Someone else imports in their own name and for their own account; we buy the goods after import [other_importer] / A provider handles it; we don’t know in whose name [provider_unclear] / Not sure [not_sure] |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock in Germany are bought inside the EU; nothing is imported on this route. Exports or transit from that stock are not covered by this check." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Germany." |
| Wenn Antwort declarant = other_importer | keine Zeile: „Someone else imports the goods in their own name and for their own account; you buy them after import." |
| Wenn Antwort declarant ∈ {provider_unclear, not_sure} | Open: „A provider handles the customs declaration. Confirm with them whether they act in your name or in their own, and for whose account." (Article 18(1)) |
| Obergrenze | Likely — nie Applies |
| Wortlaut allgemein | „Goods for your stock in Germany are brought into the EU, and the customs declaration is lodged by you or in your name. A business not established in the EU registers for an EORI number with the customs authorities where it first lodges a declaration." |
| Wortlaut geplant | „You plan to bring goods into the EU for your stock in Germany. If the customs declaration is lodged by you or in your name, you need an EORI number before the first declaration." |
| Fundstelle | European Union, „Regulation (EU) No 952/2013 laying down the Union Customs Code (consolidated version of 12 December 2022)", Article 9(2); customs representation: Article 18(1) — https://eur-lex.europa.eu/eli/reg/2013/952/2022-12-12 (Gesetzestext, Stand 2022-12-12, gelesen 2026-12-13) |
| Vermerk zur Quelle | Konsolidierte Fassung vom 12.12.2022, gelesen am 13.12.2026. Delegierte Verordnung (EU) 2015/2446 Art. 5 und Anhang B nicht gelesen. Dass bei indirekter Vertretung keine eigene EORI noetig ist, steht dort nicht woertlich — offener Punkt fuer die Pruefung. |

## 6. DE · Customs tariff codes for goods entering the EU

| | |
|---|---|
| Regel | `de-customs-classification-stock`, Version 2, Bereich logistics-customs, Priorität low |
| Auslöser | Lager in DE (heute oder geplant) · established_in_eu = no · offering enthält physical |
| Frage 1 | „How do the goods reach your stock in Germany?" — They are brought in from outside the EU [imported] / They are bought inside the EU; nothing crosses the border [domestic] / Both [both] / Not sure [not_sure] |
| Frage 2 (nur wenn Antwort goods_route ∈ {imported, both}) | „Do you have customs tariff codes for the products you bring into the EU?" — Yes, for all of them [yes] / For some of them [partly] / Not yet [no] / Not sure [not_sure] |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock in Germany are bought inside the EU; no import declaration is made on this route. Exports or transit from that stock are not covered by this check." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Germany. A customs tariff code is needed where a customs declaration is made." |
| Wenn Antwort classified = yes | keine Zeile: „According to your answer, all products already have customs tariff codes." |
| Wenn Antwort classified = not_sure | Open: „Confirm whether the products you bring into the EU already have customs tariff codes." |
| Obergrenze | Likely — nie Applies |
| Wortlaut allgemein | „Goods for your stock in Germany are brought into the EU. Each product is classified under a subheading of the Combined Nomenclature; the code decides which duties and measures apply." |
| Wortlaut geplant | „You plan to bring goods into the EU for your stock in Germany. Before the first import declaration, each product needs its customs tariff code." |
| Fundstelle | European Union, „Regulation (EU) No 952/2013 laying down the Union Customs Code (consolidated version of 12 December 2022)", Article 57(1) and (3) — https://eur-lex.europa.eu/eli/reg/2013/952/2022-12-12 (Gesetzestext, Stand 2022-12-12, gelesen 2026-12-13) |
| Vermerk zur Quelle | Konsolidierte Fassung vom 12.12.2022, gelesen am 13.12.2026. Art. 57 definiert die Einreihung; die Pflicht zur Angabe in der Anmeldung (Delegierte Verordnung (EU) 2015/2446, Anhang B) ist nicht an der Quelle gelesen. |

## 7. DE · Intrastat declarations for goods moving between Germany and other EU countries

| | |
|---|---|
| Regel | `de-intrastat-stock`, Version 2, Bereich logistics-customs, Priorität low |
| Auslöser | Lager in DE (heute oder geplant) · offering enthält physical |
| Frage 1 | „Do goods move between Germany and other EU countries? Transfers of your own stock count, even without a sale." — Yes, into Germany from other EU countries [arrivals] / Yes, from Germany to other EU countries [dispatches] / Yes, in both directions [both] / No, only within Germany or directly from outside the EU [none] / Not sure [not_sure] |
| Frage 2 (nur wenn Antwort eu_movements ∈ {arrivals, both}) | „Is the value of goods arriving in Germany from other EU countries above €3 million in this or the previous calendar year?" — Yes [above] / No [below] / Not sure [not_sure] |
| Frage 3 (nur wenn Antwort eu_movements ∈ {dispatches, both}) | „Is the value of goods dispatched from Germany to other EU countries above €1 million in this or the previous calendar year?" — Yes [above] / No [below] / Not sure [not_sure] |
| Wenn Antwort eu_movements = none | keine Zeile: „No goods move between Germany and other EU countries. Movements inside Germany and imports directly from outside the EU do not count here." |
| Wenn Antwort eu_movements = not_sure | Open: „Confirm whether goods move between Germany and other EU countries, and in which direction." |
| Wenn Antwort eu_movements = arrivals und Antwort arrivals_value = below | keine Zeile: „According to your answer, arrivals from other EU countries stay at or below €3 million." |
| Wenn Antwort eu_movements = dispatches und Antwort dispatches_value = below | keine Zeile: „According to your answer, dispatches to other EU countries stay at or below €1 million." |
| Wenn Antwort eu_movements = both und Antwort arrivals_value = below und Antwort dispatches_value = below | keine Zeile: „According to your answers, arrivals stay at or below €3 million and dispatches at or below €1 million." |
| Wenn Antwort eu_movements ∈ {arrivals, both} und Antwort arrivals_value = not_sure | Open: „Confirm whether the value of goods arriving from other EU countries is above €3 million in this or the previous calendar year." |
| Wenn Antwort eu_movements ∈ {dispatches, both} und Antwort dispatches_value = not_sure | Open: „Confirm whether the value of goods dispatched to other EU countries is above €1 million in this or the previous calendar year." |
| Obergrenze | Likely — nie Applies |
| Wortlaut allgemein | „Goods move between Germany and other EU countries. Statistical (Intrastat) declarations are required per direction once the value passes the threshold in this or the previous calendar year: above €3 million for arrivals, above €1 million for dispatches." |
| Wortlaut geplant | „You plan to move goods between Germany and other EU countries. Intrastat declarations are required per direction once the value passes the threshold: above €3 million for arrivals, above €1 million for dispatches. Check which direction applies before you start." |
| Fundstelle | Statistisches Bundesamt (Destatis), „Bürokratiekostenentlastung in der Außenhandelsstatistik: Anhebung der Anmeldeschwellen ab Januar 2025", Anmeldeschwellen ab Berichtsmonat Januar 2025; dort genannt: § 14 AHStatG, AHStatDV — https://www.destatis.de/DE/Themen/Wirtschaft/Aussenhandel/anmeldeschwellen-2025.html (amtliche Erläuterung, Stand 2025-03-06, gelesen 2026-12-13) |
| Vermerk zur Quelle | Amtliche Erlaeuterung, gelesen am 13.12.2026. Stand = Datum der dort genannten Aenderungsverordnung (06.03.2025). § 14 AHStatG und § 32 AHStatDV (Fundstellen der Mitgruenderin) waren am 13.12.2026 nicht abrufbar und sind nicht an der Quelle gelesen. |

