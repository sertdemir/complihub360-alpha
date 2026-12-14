# Lager und Zoll — Regelentwürfe, siebte Fassung (14.12.2026)

> **Ersetzt** durch `lager-und-zoll-regelentwuerfe-fassung-8-2026-12-14.md`.

Siebte Fassung der Entwürfe zum Beta-Feedback vom 11.12.2026, überarbeitet
nach der Rückmeldung der Fachprüfung zur sechsten Fassung (13.12.2026). Sie
ersetzt `lager-und-zoll-regelentwuerfe-fassung-6-2026-12-13.md`.

**Status: Entwurf.** Die Regeln stehen im Register
(`packages/compliance-engine/storage-rules.ts`), wirken aber weder auf der
Risk Map noch im Wizard, weder auf Staging noch auf Beta. Freigeben kann sie
nur die prüfende Person, mit Kennung und Datum. Die Tabellen der unveränderten
Regeln sind aus der sechsten Fassung übernommen; die Zeilen zu `uk-eori-stock`
und `de-eori-stock` sind von Hand auf den Stand der Regeln gebracht.

## Was sich gegenüber der sechsten Fassung ändert

1. **Mehrere Hinweise an einer Zeile.** Jeder zutreffende Hinweis steht für
   sich; keiner verdrängt einen anderen. Bei Bestand in Großbritannien und
   Nordirland steht „Nordirland noch nicht geprüft" als Geltungshinweis, und
   daneben der Hinweis zur Warennummer bzw. zum Versandverfahren für
   Großbritannien, wenn er auf den Fall zutrifft. Das betrifft die Auswertung
   aller Regeln, nicht den Wortlaut einer einzelnen.
2. **DE/EU-EORI (Fassung 7): englischer Wortlaut der ersten Rückfrage.**
   „Has it been confirmed that, for this shipment route, your business can
   lodge the customs declaration itself or have a direct representative lodge
   it in your business’s name?" Die zweite Rückfrage bleibt: „Does your
   business need its own EU EORI number for this specific customs procedure?"
   Jeweils Yes / No / Not sure; die zweite nur nach Yes bei der ersten.
3. **GB-EORI (Fassung 5): „selbst" und „direkt" getrennt.** Die HMRC-Vorgabe
   zur indirekten Vertretung steht nur noch bei „direkt", weil sie die
   Beauftragung eines Vertreters betrifft. Bei „selbst" bittet die Zeile
   darum, die Berechtigung für das konkrete Verfahren zu klären.
4. **GB-EORI: Auffangfall offen.** Am Ende der Bedingungen steht jetzt
   ausdrücklich „Open" statt „Sonst: Likely". Die Zeile wird in keiner
   Kombination von Antworten „Likely".
5. **Tests zum EORI-Auffangfall.**
   - GB: alle Kombinationen aus Lagerteil, Warenweg, vorhandener Nummer und
     Rolle, jeweils auch unbeantwortet. Ergebnis ist immer „Open" oder keine
     Zeile.
   - DE/EU: alle Kombinationen der drei Antworten, jeweils auch
     unbeantwortet. „Likely" entsteht nur bei zweimal Yes und ausdrücklichem
     No zur gültigen EU-EORI. Unbeantwortet und „Not sure" sind getrennt
     geprüft; beide bleiben „Open". Ein No zur Anmeldeberechtigung führt zur
     Klärung, wer anmeldet.

## Wie die Tabellen zu lesen sind

- Die Bedingungen einer Regel werden von oben nach unten geprüft; die erste
  zutreffende bestimmt das Ergebnis. „Hinweis an der Zeile" ändert das
  Ergebnis nicht; **alle** zutreffenden Hinweise werden gezeigt, jeder für
  sich.
- **„Open"** entsteht auch, wenn eine Zusatzfrage unbeantwortet ist. Die
  Zeile nennt dann genau diese Frage.
- **Rein digitale Angebote und Dienstleistungen** lösen keine der Zeilen aus.
- Die Texte sind englisch, wie bei der freigegebenen deutschen Lagerregel.

## Offene Punkte für die Prüfung

1. **GB-EORI bei „selbst":** Die Zeile nennt als Quelle „Who should register
   for an EORI number". Passt das, oder soll dort eine andere HMRC-Seite
   stehen?
2. **Reihenfolge der Hinweise:** erst Nordirland, dann der Hinweis für
   Großbritannien. Passt das so?

## Was gelesen wurde und was nicht

**Von uns an der Quelle gelesen am 13.12.2026** (für die siebte Fassung kam
keine neue Quelle dazu):
- HMRC „Finding commodity codes for imports into or exports out of the
  UK" (Stand 22.08.2022).
- EU-Kommission: „Exportation", „Customs transit", „Harmonized System",
  EORI-Seite.
- HMRC: VAT bei Direktverkauf, VAT bei Marktplätzen, „Get an EORI number"
  samt der Seite zu Nordirland, „Who should register for an EORI number",
  die Seite zur Zollvertretung, Warennummern im Customs Declaration Service,
  „Making a full export declaration", „Preparing to move your goods out of
  Great Britain using transit".
- § 32 AHStatDV (Stand: Verordnung vom 06.03.2025).
- Zollkodex Art. 9, 18 und 57 (konsolidierte Fassung vom 12.12.2022).

**Von uns nicht abrufbar; von der Prüfung nach eigener Angabe am 13.12.2026
an der amtlichen Fassung geprüft:**
- § 14 und § 9 AHStatG.
- Zollkodex Art. 170, 226, 227, 233, 269, 270.
- Delegierte Verordnung (EU) 2015/2446, Art. 5 und Anhang B.

## Nicht in dieser Fassung

- **Nordirland selbst** ist nicht bewertet, nur abgegrenzt.
- **Spezifische Zeile ersetzt allgemeine** (nur bei gleicher Pflicht,
  gleichem Land und gleichem Warenweg): folgt mit der Freigabe.

## Die neun Entwürfe

### uk-vat-local-stock (Fassung 3)

| | |
|---|---|
| Titel der Zeile | „UK VAT registration for direct sales from stock in Great Britain" |
| Bereich · Priorität | tax-vat · medium |
| Auslöser (alle müssen zutreffen) | Lager in UK, aktuell oder geplant; established_in_jurisdiction = no und offering enthält physical und sells_in_jurisdiction ∈ {current, planned} und channels ∈ {own-site, direct, stores} |
| Frage 1 — geteilt, wird nur einmal gestellt | „Where in the UK is, or will be, your stock?" — Great Britain (England, Scotland or Wales) / Northern Ireland / Both / Not sure |
| Frage 2 (nur wenn Antwort stock_part ∈ {gb, both}) | „When a customer in the UK orders directly from you, are the goods already in Great Britain?" — Yes, we already sell from stock there / Not yet, but we plan to / No, and we don’t plan to / Not sure |
| Wenn Antwort stock_part = not_sure | Open: „Confirm whether your UK stock is in Great Britain or in Northern Ireland. Different rules apply." |
| Wenn Antwort stock_part = ni | Open: „Your stock is in Northern Ireland. Different rules apply there for VAT. We have not assessed this yet." |
| Wenn Antwort ships_from_local_stock = no | keine Zeile: „The goods you sell directly to customers in the UK are not in Great Britain at the point of sale." |
| Wenn Antwort ships_from_local_stock = not_sure | Open: „Confirm whether the goods you sell directly are in Great Britain at the point of sale." |
| Wenn Antwort stock_part = both | Hinweis an der Zeile: „This covers Great Britain. Your stock in Northern Ireland follows different rules for VAT, which we have not assessed yet." |
| Wenn channels enthält marketplaces | Hinweis an der Zeile: „This covers your direct sales. Your marketplace sales follow different rules and are assessed separately." (Quelle: HM Revenue & Customs, [VAT and overseas goods sold to customers in the UK using online marketplaces](https://www.gov.uk/guidance/vat-and-overseas-goods-sold-to-customers-in-the-uk-using-online-marketplaces), Stand 2022-05-13; Section “Goods that are in the UK at the point of sale”) |
| Sonst | Likely; „Applies" nur, wenn sells_in_jurisdiction = current und Antwort ships_from_local_stock = already und der Standort aktiv und bestätigt ist |
| Wortlaut | „Check your UK VAT registration when you sell goods directly to customers and the goods are already in Great Britain at the point of sale. For sellers without a UK establishment, no turnover threshold applies. If everything you sell is zero-rated, you can apply to HMRC for exemption from registration; that is an application, not an automatic exemption." |
| Wortlaut bei geplantem Lager | „You plan to hold stock in Great Britain. Before the first direct sale from that stock, check whether you need to register for UK VAT. For sellers without a UK establishment, no turnover threshold applies. If everything you sell is zero-rated, you can apply to HMRC for exemption from registration; that is an application, not an automatic exemption." |
| Wortlaut bei unbestätigtem Standort | „You named the UK as a storage location but have not confirmed it. If you sell directly from stock there, check your UK VAT registration requirements." |
| Quelle | HM Revenue & Customs: [VAT and overseas goods sold directly to customers in the UK](https://www.gov.uk/guidance/vat-and-overseas-goods-sold-directly-to-customers-in-the-uk) — Sections “Goods that are in the UK at the point of sale” and “Overseas sellers making supplies of zero-rated goods” · amtliche Erläuterung · Stand 2022-05-13 · zuletzt geprüft 2026-12-13 |
| Anmerkung zur Quelle | An der Quelle gelesen am 11. und 13.12.2026 (Seitenstand 13.05.2022). Dazu VAT Notice 700/1, Abschnitt 9 (NETP, Stand 05.08.2026) und VAT Act 1994 Schedule 1A. Nordirland nennt die Seite im selben Satz wie Grossbritannien; es ist auf Wunsch der Pruefung getrennt und noch nicht bewertet. |

### uk-vat-marketplace-stock (Fassung 2)

| | |
|---|---|
| Titel der Zeile | „UK VAT for marketplace sales from stock in Great Britain" |
| Bereich · Priorität | tax-vat · medium |
| Auslöser (alle müssen zutreffen) | Lager in UK, aktuell oder geplant; established_in_jurisdiction = no und offering enthält physical und sells_in_jurisdiction ∈ {current, planned} und channels enthält marketplaces |
| Frage 1 — geteilt, wird nur einmal gestellt | „Where in the UK is, or will be, your stock?" — Great Britain (England, Scotland or Wales) / Northern Ireland / Both / Not sure |
| Frage 2 (nur wenn Antwort stock_part ∈ {gb, both}) | „When a customer in the UK orders through a marketplace, are the goods already in Great Britain?" — Yes, they already are / Not yet, but we plan to / No, and we don’t plan to / Not sure |
| Frage 3 (nur wenn Antwort stock_part ∈ {gb, both} und Antwort marketplace_stock ∈ {already, planned} und customers ∈ {businesses, both}) | „Do business customers who give their UK VAT registration number buy from you through the marketplace?" — Yes / No / Not sure |
| Wenn Antwort stock_part = not_sure | Open: „Confirm whether your UK stock is in Great Britain or in Northern Ireland. Different rules apply." |
| Wenn Antwort stock_part = ni | Open: „Your stock is in Northern Ireland. Different rules apply there for VAT. We have not assessed this yet." |
| Wenn Antwort marketplace_stock = no | keine Zeile: „The goods you sell through a marketplace are not in Great Britain at the point of sale." |
| Wenn Antwort marketplace_stock = not_sure | Open: „Confirm whether the goods you sell through a marketplace are in Great Britain at the point of sale." |
| Wenn customers ∈ {businesses, both} und Antwort b2b_vat_number = not_sure | Open: „Confirm whether business customers who give their UK VAT registration number buy from you through the marketplace. For those sales the seller, not the marketplace, accounts for the VAT." |
| Wenn customers ∈ {businesses, both} und Antwort b2b_vat_number = yes | Hinweis an der Zeile: „For sales to business customers who give their UK VAT registration number, you account for the VAT, not the marketplace. HMRC guidance says the seller must register for VAT for these sales if not already registered." |
| Wenn Antwort stock_part = both | Hinweis an der Zeile: „This covers Great Britain. Your stock in Northern Ireland follows different rules for VAT, which we have not assessed yet." |
| Sonst | Likely |
| Wortlaut | „For goods in Great Britain at the point of sale, the marketplace accounts for the VAT on sales to consumers by a seller without a UK establishment. Check whether you need to register for UK VAT; a seller who only makes these zero-rated supplies to the marketplace can register or apply to HMRC for exemption from registration. Who owes import VAT and customs duty when the goods first enter Great Britain depends on who imports them and is assessed separately." |
| Wortlaut bei geplantem Lager | „You plan to sell through a marketplace from stock in Great Britain. The marketplace accounts for the VAT on those sales to consumers. Before you start, check whether you need to register for UK VAT. Who owes import VAT and customs duty depends on who imports the goods and is assessed separately." |
| Wortlaut bei unbestätigtem Standort | „You named the UK as a storage location but have not confirmed it. If you sell through a marketplace from stock there, check who accounts for the VAT and whether you need to register." |
| Quelle | HM Revenue & Customs: [VAT and overseas goods sold to customers in the UK using online marketplaces](https://www.gov.uk/guidance/vat-and-overseas-goods-sold-to-customers-in-the-uk-using-online-marketplaces) — Sections “Goods that are in the UK at the point of sale” and “Goods sold to UK VAT-registered businesses” · amtliche Erläuterung · Stand 2022-05-13 · zuletzt geprüft 2026-12-13 |
| Anmerkung zur Quelle | An der Quelle gelesen am 13.12.2026 (Seitenstand 13.05.2022). |

### uk-eori-stock (Fassung 5)

| | |
|---|---|
| Titel der Zeile | „GB EORI number for importing goods into Great Britain" |
| Bereich · Priorität | logistics-customs · medium |
| Auslöser (alle müssen zutreffen) | Lager in UK, aktuell oder geplant; established_in_jurisdiction = no und offering enthält physical |
| Frage 1 — geteilt, wird nur einmal gestellt | „Where in the UK is, or will be, your stock?" — Great Britain (England, Scotland or Wales) / Northern Ireland / Both / Not sure |
| Frage 2 — geteilt, wird nur einmal gestellt (nur wenn Antwort stock_part ∈ {gb, both}) | „How do the goods reach your stock in Great Britain?" — They are brought in from outside Great Britain / They are bought inside Great Britain; nothing crosses the border / Both / Not sure |
| Frage 3 (nur wenn Antwort stock_part ∈ {gb, both} und Antwort goods_route ∈ {imported, both}) | „Do you already have an EORI number that starts with GB?" — Yes / No / Not sure |
| Frage 4 (nur wenn Antwort stock_part ∈ {gb, both} und Antwort goods_route ∈ {imported, both} und Antwort has_eori ∈ {yes, no, not_sure}) | „Who lodges the customs declaration when the goods enter Great Britain?" — We lodge it ourselves / A representative lodges it in our name and on our behalf (direct representation) / A representative lodges it in their own name, but on our behalf (indirect representation) / Someone else imports in their own name and for their own account; we buy the goods after import / A provider handles it; we don’t know in whose name / Not sure |
| Wenn Antwort stock_part = not_sure | Open: „Confirm whether your UK stock is in Great Britain or in Northern Ireland. Different rules apply." |
| Wenn Antwort stock_part = ni | Open: „Your stock is in Northern Ireland. Different rules apply there for EORI numbers (an EORI number starting with XI, or one from an EU country). We have not assessed this yet." |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock are bought inside Great Britain; nothing is imported on this route. Exports and transit are assessed separately." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Great Britain." |
| Wenn Antwort has_eori = yes und Antwort declarant ∈ {own_name, direct, indirect, provider_unclear, not_sure} | Open: „According to your answer, you already have an EORI number that starts with GB, so a new registration is not in question. What stays open is who may lodge the declaration: where a business that is not established in the UK appoints a representative for imports into Great Britain, HMRC guidance provides only for indirect representation. Confirm with your customs provider who lodges the declaration, in whose name and under which procedure." (Quelle: HM Revenue & Customs, [Check what you need to consider before getting someone to deal with customs for you](https://www.gov.uk/guidance/check-what-you-need-to-consider-before-getting-someone-to-deal-with-customs-for-you), Stand 2024-08-21; Sections “Get someone to act directly” and “Get someone to act indirectly”) |
| Wenn Antwort declarant = other_importer | keine Zeile: „Someone else imports the goods in their own name and for their own account; you buy them after import. This import check does not apply to this goods route. Other goods routes, exports and transit are assessed separately." |
| Wenn Antwort declarant = own_name | Open: „You said you lodge the declaration yourself. Whether a business that is not established in the UK may do that depends on the customs procedure. Confirm for this specific procedure that you are entitled to lodge the declaration and whether you can register for an EORI number that starts with GB." (Quelle: HM Revenue & Customs, [Who should register for an EORI number](https://www.gov.uk/guidance/economic-operators-registration-and-identification-eori/who-should-register-for-an-eori-number)) |
| Wenn Antwort declarant = direct | Open: „You said a representative lodges the declaration in your name. That does not match HMRC guidance on appointing a representative: a business that is not established in the UK and imports goods into Great Britain can only ask someone to act indirectly on its behalf. Confirm with your customs provider how they actually act and under which procedure." (Quelle: HM Revenue & Customs, [Check what you need to consider before getting someone to deal with customs for you](https://www.gov.uk/guidance/check-what-you-need-to-consider-before-getting-someone-to-deal-with-customs-for-you)) |
| Wenn Antwort declarant = indirect | Open: „A representative declares in their own name on your behalf. That alone neither requires nor rules out an EORI number of your own: HMRC guidance says a business that cannot register can keep moving goods through an indirect representative who has their own number. Confirm with your representative which customs procedure is used and whether it calls for your own number." (Quelle: HM Revenue & Customs, [Who should register for an EORI number](https://www.gov.uk/guidance/economic-operators-registration-and-identification-eori/who-should-register-for-an-eori-number), Stand ohne Datum; Whole page; closing paragraphs on businesses not eligible to register) |
| Wenn Antwort declarant ∈ {provider_unclear, not_sure} | Open: „A provider handles the customs declaration. Confirm with them whether they act in your name or in their own, and for whose account." (Quelle: HM Revenue & Customs, [Check what you need to consider before getting someone to deal with customs for you](https://www.gov.uk/guidance/check-what-you-need-to-consider-before-getting-someone-to-deal-with-customs-for-you), Stand 2024-08-21; Sections “Get someone to act directly” and “Get someone to act indirectly”) |
| Wenn Antwort stock_part = both | Hinweis an der Zeile: „This covers Great Britain. Your stock in Northern Ireland follows different rules for EORI numbers, which we have not assessed yet." |
| Sonst (Auffangfall) | Open: „Who lodges the declaration, in whose name and under which procedure is not settled yet. Until it is, we do not say whether you need an EORI number that starts with GB." (Quelle: HM Revenue & Customs, [Check what you need to consider before getting someone to deal with customs for you](https://www.gov.uk/guidance/check-what-you-need-to-consider-before-getting-someone-to-deal-with-customs-for-you)) — die Zeile wird nie „Likely" |
| Wortlaut | „Goods for your stock are brought into Great Britain. Whether you need your own EORI number that starts with GB depends on the customs procedure, on who lodges the declaration and in whose name." |
| Wortlaut bei geplantem Lager | „You plan to bring goods into Great Britain for your stock. Before the first shipment, clarify who lodges the customs declaration and whether you need your own EORI number that starts with GB." |
| Quelle | HM Revenue & Customs: [Get an EORI number](https://www.gov.uk/eori/Check-which-EORI-number-you-need) — Section “If you’re moving goods to or from Great Britain” · amtliche Erläuterung · Stand 2025-08-07 · zuletzt geprüft 2026-12-13 |
| Anmerkung zur Quelle | An der Quelle gelesen am 11. und 13.12.2026 (Seitenstand 07.08.2025). Dazu am 13.12.2026 gelesen: "Who should register for an EORI number" und die Seite zur Zollvertretung. Nordirland (XI-EORI, Seite "If you move goods to or from Northern Ireland") gelesen, aber nicht abgebildet. |

### uk-commodity-code-stock (Fassung 6)

| | |
|---|---|
| Titel der Zeile | „Commodity codes for goods entering Great Britain" |
| Bereich · Priorität | logistics-customs · low |
| Auslöser (alle müssen zutreffen) | Lager in UK, aktuell oder geplant; established_in_jurisdiction = no und offering enthält physical |
| Frage 1 — geteilt, wird nur einmal gestellt | „Where in the UK is, or will be, your stock?" — Great Britain (England, Scotland or Wales) / Northern Ireland / Both / Not sure |
| Frage 2 — geteilt, wird nur einmal gestellt (nur wenn Antwort stock_part ∈ {gb, both}) | „How do the goods reach your stock in Great Britain?" — They are brought in from outside Great Britain / They are bought inside Great Britain; nothing crosses the border / Both / Not sure |
| Frage 3 (nur wenn Antwort stock_part ∈ {gb, both} und Antwort goods_route ∈ {imported, both}) | „Do you have the commodity code that is required for these goods in this customs declaration? A general HS code can be too short for it." — Yes, for every product, in the UK tariff / For some of them, only a general HS code, or only from another market’s tariff / Not yet / Not sure |
| Wenn Antwort stock_part = not_sure | Open: „Confirm whether your UK stock is in Great Britain or in Northern Ireland. Different rules apply." |
| Wenn Antwort stock_part = ni | Open: „Your stock is in Northern Ireland. Different rules apply there for customs declarations. We have not assessed this yet." |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock are bought inside Great Britain; no import declaration is made on this route. Exports and transit are assessed separately." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Great Britain. A commodity code is needed where a customs declaration is made." |
| Wenn Antwort classified = yes | keine Zeile: „According to your answer, every product already has the full commodity code this declaration requires, in the UK tariff." |
| Wenn Antwort classified = not_sure | Open: „Confirm whether each product you bring into Great Britain has the commodity code this declaration requires, in the UK tariff. A general HS code is not the same thing." |
| Wenn Antwort stock_part = both | Hinweis an der Zeile: „This covers Great Britain. Your stock in Northern Ireland follows different rules for customs declarations, which we have not assessed yet." |
| Wenn Antwort classified ∈ {partly, no} | Hinweis an der Zeile: „Only the first six digits of a commodity code are used worldwide; beyond that, classification is particular to each country. What counts is the commodity code for this declaration in Great Britain." (Quelle: HM Revenue & Customs, [Finding commodity codes for imports into or exports out of the UK](https://www.gov.uk/guidance/finding-commodity-codes-for-imports-or-exports), Stand 2022-08-22; Section “Commodity code in other countries”) |
| Sonst | Likely |
| Wortlaut | „Goods for your stock are brought into Great Britain. The correct commodity code has to be identified before an import declaration can be completed; it decides the rate of customs duty. A general HS code, or a code from another market’s tariff, does not replace the code this declaration requires." |
| Wortlaut bei geplantem Lager | „You plan to bring goods into Great Britain for your stock. Before the first import declaration, each product needs its commodity code in the UK tariff." |
| Quelle | HM Revenue & Customs: [Using commodity codes and related additional codes in the Customs Declaration Service](https://www.gov.uk/guidance/using-commodity-codes-and-related-additional-codes-in-the-customs-declaration-service) — Introductory text and section “Data element 6/14: combined nomenclature code” · amtliche Erläuterung · Stand 2025-02-10 · zuletzt geprüft 2026-12-13 |
| Anmerkung zur Quelle | An der Quelle gelesen am 13.12.2026 (Seitenstand 10.02.2025). |

### uk-export-transit-stock (Fassung 2)

| | |
|---|---|
| Titel der Zeile | „Export and transit declarations for goods leaving Great Britain" |
| Bereich · Priorität | logistics-customs · low |
| Auslöser (alle müssen zutreffen) | Lager in UK, aktuell oder geplant; established_in_jurisdiction = no und offering enthält physical |
| Frage 1 — geteilt, wird nur einmal gestellt | „Where in the UK is, or will be, your stock?" — Great Britain (England, Scotland or Wales) / Northern Ireland / Both / Not sure |
| Frage 2 (nur wenn Antwort stock_part ∈ {gb, both}) | „Do goods leave your stock in Great Britain for destinations outside the UK, or pass through under a transit procedure?" — Yes, goods are exported from there / Yes, goods pass through under a transit procedure / Both / No / Not sure |
| Wenn Antwort stock_part = not_sure | Open: „Confirm whether your UK stock is in Great Britain or in Northern Ireland. Different rules apply." |
| Wenn Antwort stock_part = ni | Open: „Your stock is in Northern Ireland. Different rules apply there for exports and transit. We have not assessed this yet." |
| Wenn Antwort outbound = none | keine Zeile: „No goods leave your stock in Great Britain for destinations outside the UK, and none pass through under transit." |
| Wenn Antwort outbound = not_sure | Open: „Confirm whether goods leave your stock in Great Britain for destinations outside the UK, or pass through under a transit procedure." |
| Wenn Antwort stock_part = both | Hinweis an der Zeile: „This covers Great Britain. Your stock in Northern Ireland follows different rules for exports and transit, which we have not assessed yet." |
| Wenn Antwort outbound ∈ {transit, both} | Hinweis an der Zeile: „For transit: in most cases an export declaration comes before the transit declaration, and the transit declaration names the EORI number of whoever lodges it." (Quelle: HM Revenue & Customs, [Preparing to move your goods out of Great Britain using transit](https://www.gov.uk/guidance/preparing-to-move-your-goods-out-of-great-britain-using-transit), Stand 2023-04-17; Sections “Making an export declaration” and “Submitting your transit declaration”) |
| Sonst | Likely |
| Wortlaut | „Goods leave your stock in Great Britain for destinations outside the UK, or pass through under transit. Such movements are covered by export or transit declarations, lodged by the exporter or a representative. This is a point to check; it does not say that you have to lodge a declaration yourself or apply for an EORI number of your own. First clarify who lodges the declaration, in whose name and under which procedure." |
| Wortlaut bei geplantem Lager | „You plan to move goods out of Great Britain, or through it under transit. Before the first movement, clarify who lodges the export or transit declaration, in whose name and under which procedure. This does not say that you have to lodge it yourself." |
| Quelle | HM Revenue & Customs: [Making a full export declaration](https://www.gov.uk/guidance/making-a-full-export-declaration) — Section “When to submit” · amtliche Erläuterung · Stand 2025-05-13 · zuletzt geprüft 2026-12-13 |
| Anmerkung zur Quelle | An der Quelle gelesen am 13.12.2026 (Seitenstand 13.05.2025). Dort: "You or your representative must submit an export declaration and get clearance from customs before the goods are allowed to leave the UK." |

### de-eori-stock (Fassung 7)

| | |
|---|---|
| Titel der Zeile | „EORI number for importing goods into the EU" |
| Bereich · Priorität | logistics-customs · medium |
| Auslöser (alle müssen zutreffen) | Lager in DE, aktuell oder geplant; established_in_eu = no und offering enthält physical |
| Frage 1 — geteilt, wird nur einmal gestellt | „How do the goods reach your stock in Germany?" — They are brought in from outside the EU / They are bought inside the EU; nothing crosses the border / Both / Not sure |
| Frage 2 (nur wenn Antwort goods_route ∈ {imported, both}) | „Do you already have a valid EORI number issued by an EU country?" — Yes / No / Not sure |
| Frage 3 (nur wenn Antwort goods_route ∈ {imported, both} und Antwort has_eori ∈ {yes, no, not_sure}) | „Who lodges the customs declaration when the goods enter the EU?" — We lodge it ourselves / A representative lodges it in our name and on our behalf (direct representation) / A representative lodges it in their own name, but on our behalf (indirect representation) / Someone else imports in their own name and for their own account; we buy the goods after import / A provider handles it; we don’t know in whose name / Not sure |
| Frage 4 (nur wenn Antwort goods_route ∈ {imported, both} und Antwort declarant ∈ {own_name, direct}) | „Has it been confirmed that, for this shipment route, your business can lodge the customs declaration itself or have a direct representative lodge it in your business’s name?" — Yes / No / Not sure |
| Frage 5 (nur wenn Antwort goods_route ∈ {imported, both} und Antwort declarant ∈ {own_name, direct} und Antwort may_declare = yes) | „Does your business need its own EU EORI number for this specific customs procedure?" — Yes / No / Not sure |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock in Germany are bought inside the EU; nothing is imported on this route. Exports and transit are assessed separately." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Germany." |
| Wenn Antwort has_eori = yes und Antwort declarant ∈ {indirect, provider_unclear, not_sure} | Open: „According to your answer, you already have an EORI number issued by an EU country, so a new registration is not in question. That number does not confirm who may lodge the declaration. Confirm with your customs provider who lodges it, in whose name and under which procedure." (Fundstelle: Article 18(1); Article 170(2) and (3) (checked by the reviewer in the official version; not retrievable by us)) |
| Wenn Antwort declarant = other_importer | keine Zeile: „Someone else imports the goods in their own name and for their own account; you buy them after import. This import check does not apply to this goods route. Other goods routes, exports and transit are assessed separately." |
| Wenn Antwort declarant = indirect | Open: „A representative declares in their own name on your behalf. That alone neither requires nor rules out an EORI number of your own; it depends on the customs procedure and on who is named in the declaration. Confirm this with your representative." (Fundstelle: Article 18(1)) |
| Wenn Antwort declarant ∈ {provider_unclear, not_sure} | Open: „A provider handles the customs declaration. Confirm with them whether they act in your name or in their own, and for whose account." (Fundstelle: Article 18(1)) |
| Wenn Antwort declarant ∈ {own_name, direct} und Antwort may_declare = not_sure | Open: „You said the declaration is lodged by you or in your name. As a rule, the declarant has to be established in the customs territory of the Union; there are exceptions. Whether your business may be the declarant in this procedure is not established yet, and an EORI number alone does not settle it. Confirm this with your customs provider before you register." (Fundstelle: Article 170(2) and (3) (checked by the reviewer in the official version; not retrievable by us)) |
| Wenn Antwort declarant ∈ {own_name, direct} und Antwort may_declare = no | Open: „According to your answer, your business may not lodge this declaration itself or have it lodged in its name. Clarify with your customs provider who lodges it instead and in whose name. Whether you need an EORI number of your own depends on that." (Fundstelle: Article 170(2) and (3) (checked by the reviewer in the official version; not retrievable by us)) |
| Wenn Antwort may_declare = yes und Antwort procedure_needs_eori = not_sure | Open: „Confirm with your customs provider whether this customs procedure requires an EORI number from your business." |
| Wenn Antwort may_declare = yes und Antwort procedure_needs_eori = no | keine Zeile: „According to your answer, this customs procedure does not require an EORI number from your business." |
| Wenn Antwort may_declare = yes und Antwort procedure_needs_eori = yes und Antwort has_eori = yes | keine Zeile: „According to your answers, you already have an EORI number issued by an EU country, so no new registration is needed. A business can hold only one." |
| Wenn Antwort may_declare = yes und Antwort procedure_needs_eori = yes und Antwort has_eori = not_sure | Open: „Confirm whether you already have an EORI number issued by an EU country. A business can hold only one." |
| Sonst (erreichbar nur bei may_declare = yes, procedure_needs_eori = yes und has_eori = no) | Likely |
| Wortlaut | „Goods for your stock in Germany are brought into the EU. According to your answers, your business may lodge the customs declaration itself or have it lodged in its name, the procedure requires an EORI number, and you do not have one issued by an EU country. A business not established in the EU registers with the customs authorities of the EU country where it first lodges a declaration." |
| Wortlaut bei geplantem Lager | „You plan to bring goods into the EU for your stock in Germany. According to your answers, your business may lodge the customs declaration itself or have it lodged in its name, and the procedure requires an EORI number. Register for one before the first declaration." |
| Quelle | European Union: [Regulation (EU) No 952/2013 laying down the Union Customs Code (consolidated version of 12 December 2022)](https://eur-lex.europa.eu/eli/reg/2013/952/2022-12-12) — Registration: Article 9(2), and for businesses not established in the EU Delegated Regulation (EU) 2015/2446, Article 5 (https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A02015R2446-20261101; checked by the reviewer in the official version; not retrievable by us). Customs representation: Article 18(1). Who may be the declarant: Article 170(2) and (3) (checked by the reviewer in the official version; not retrievable by us) · Rechtsvorschrift · Stand 2022-12-12 · zuletzt geprüft 2026-12-13 |
| Anmerkung zur Quelle | Konsolidierte Fassung vom 12.12.2022, gelesen am 13.12.2026 (Art. 9, 18). Art. 170 und Delegierte Verordnung (EU) 2015/2446 Art. 5 am 13.12.2026 nicht abrufbar und nicht gelesen; die Zuordnung (Art. 170 Abs. 2–3: Niederlassung und Ausnahmen; Art. 5: Registrierung) stammt aus der Rueckmeldung der Pruefung vom 13.12.2026. Ergaenzend gelesen: EORI-Seite der Kommission. Von der Pruefung nach eigener Angabe am 13.12.2026 an der amtlichen Fassung geprueft; von uns weiter nicht abrufbar. |

### de-customs-classification-stock (Fassung 6)

| | |
|---|---|
| Titel der Zeile | „Customs tariff codes for goods entering the EU" |
| Bereich · Priorität | logistics-customs · low |
| Auslöser (alle müssen zutreffen) | Lager in DE, aktuell oder geplant; established_in_eu = no und offering enthält physical |
| Frage 1 — geteilt, wird nur einmal gestellt | „How do the goods reach your stock in Germany?" — They are brought in from outside the EU / They are bought inside the EU; nothing crosses the border / Both / Not sure |
| Frage 2 (nur wenn Antwort goods_route ∈ {imported, both}) | „Do you have the customs tariff code that is required for these goods in this customs declaration? A general HS code can be too short for it." — Yes, for every product, in the EU tariff (Combined Nomenclature) / For some of them, only a general HS code, or only from another market’s tariff / Not yet / Not sure |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock in Germany are bought inside the EU; no import declaration is made on this route. Exports and transit are assessed separately." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Germany. A customs tariff code is needed where a customs declaration is made." |
| Wenn Antwort classified = yes | keine Zeile: „According to your answer, every product already has the full customs tariff code this declaration requires, in the EU tariff." |
| Wenn Antwort classified = not_sure | Open: „Confirm whether each product you bring into the EU has the customs tariff code this declaration requires, in the EU tariff. A general HS code is not the same thing." |
| Wenn Antwort classified ∈ {partly, no} | Hinweis an der Zeile: „The EU’s Combined Nomenclature is based on the six-digit Harmonized System and adds further subdivisions for the EU." (Quelle: European Commission, Directorate-General for Taxation and Customs Union, [Harmonized System](https://taxation-customs.ec.europa.eu/customs/common-customs-tariff-cct/tariff-classification-goods/harmonized-system_en), Stand 2026-03-04; Introductory text and section “Application of HS”) |
| Sonst | Likely |
| Wortlaut | „Goods for your stock in Germany are brought into the EU. Each product is classified under a subheading of the Combined Nomenclature; the code decides which duties and measures apply. The Combined Nomenclature is based on the six-digit Harmonized System and adds further subdivisions, so a general HS code can be too short. Which code a declaration has to carry is a separate question, set by the data requirements for that declaration. A code from another market’s tariff does not replace it." |
| Wortlaut bei geplantem Lager | „You plan to bring goods into the EU for your stock in Germany. Before the first import declaration, each product needs its customs tariff code in the EU tariff." |
| Quelle | European Union: [Regulation (EU) No 952/2013 laying down the Union Customs Code (consolidated version of 12 December 2022)](https://eur-lex.europa.eu/eli/reg/2013/952/2022-12-12) — Classification: Article 57(1) and (3). Data required in the declaration: Delegated Regulation (EU) 2015/2446, Annex B (https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A02015R2446-20261101; checked by the reviewer in the official version; not retrievable by us) · Rechtsvorschrift · Stand 2022-12-12 · zuletzt geprüft 2026-12-13 |
| Anmerkung zur Quelle | Konsolidierte Fassung vom 12.12.2022, gelesen am 13.12.2026 (Art. 57). Anhang B der Delegierten Verordnung (EU) 2015/2446 am 13.12.2026 nicht abrufbar und nicht gelesen. Von der Pruefung nach eigener Angabe am 13.12.2026 an der amtlichen Fassung geprueft; von uns weiter nicht abrufbar. |

### de-export-transit-stock (Fassung 4)

| | |
|---|---|
| Titel der Zeile | „Export and transit declarations for goods leaving the EU" |
| Bereich · Priorität | logistics-customs · low |
| Auslöser (alle müssen zutreffen) | Lager in DE, aktuell oder geplant; established_in_eu = no und offering enthält physical |
| Frage 1 | „Do goods leave your stock in Germany for destinations outside the EU, or pass through under a transit procedure?" — Yes, goods are exported from there / Yes, goods pass through under a transit procedure / Both / No / Not sure |
| Wenn Antwort outbound = none | keine Zeile: „No goods leave your stock in Germany for destinations outside the EU, and none pass through under transit." |
| Wenn Antwort outbound ∈ {transit, both} | Hinweis an der Zeile: „For transit: Union transit is a customs procedure of its own, with its own declaration. The holder of the procedure is responsible for it. The goods route alone does not say that this is you; clarify who the holder of the procedure is." (Quelle: European Commission, Directorate-General for Taxation and Customs Union, [Customs transit](https://taxation-customs.ec.europa.eu/customs/customs-procedure-imports-and-exports/customs-transit_en), Stand 2026-10-13; Section “Union and common transit”. Legal basis on the reviewer’s indication: Union transit, Articles 226 and 227 UCC; duties of the holder of the procedure, Article 233(1) UCC (checked by the reviewer in the official version; not retrievable by us)) |
| Wenn Antwort outbound = not_sure | Open: „Confirm whether goods leave your stock in Germany for destinations outside the EU, or pass through under a transit procedure." |
| Sonst | Likely |
| Wortlaut | „Goods leave your stock in Germany for destinations outside the EU, or pass through under transit. The export procedure applies to EU goods leaving the EU customs territory; for non-EU goods that leave again, it is a re-export. Each is covered by its own declaration. This is a point to check; it does not say that you have to lodge a declaration yourself or apply for an EORI number of your own. The goods route alone decides neither. First clarify who lodges the declaration, in whose name and under which procedure." |
| Wortlaut bei geplantem Lager | „You plan to move goods out of the EU from your stock in Germany, or through the EU under transit. Before the first movement, clarify who lodges the export or transit declaration, in whose name and under which procedure. This does not say that you have to lodge it yourself." |
| Quelle | European Commission, Directorate-General for Taxation and Customs Union: [Exportation](https://taxation-customs.ec.europa.eu/customs/customs-procedure-imports-and-exports/exportation_en) — Sections “Export procedure” and “Export declaration”. Legal basis: export of Union goods, Article 269 UCC (named on the page); re-export of non-Union goods, where relevant, Article 270 UCC (on the reviewer’s indication; checked by the reviewer in the official version; not retrievable by us) · amtliche Erläuterung · Stand 2026-06-04 · zuletzt geprüft 2026-12-13 |
| Anmerkung zur Quelle | An der Quelle gelesen am 13.12.2026 (Seitenstand 04.06.2026). Dort: "The export procedure (Article 269 UCC) is obligatory for EU goods leaving the EU customs territory, with very few exceptions"; "the exporter/declarant presents the goods and submits an export declaration"; fuer Nicht-Unionswaren heisst der Vorgang "re-export". Art. 269 und 270 des Zollkodex selbst am 13.12.2026 nicht abrufbar; Art. 270 steht auf Angabe der Pruefung. Von der Pruefung nach eigener Angabe am 13.12.2026 an der amtlichen Fassung geprueft; von uns weiter nicht abrufbar. |

### de-intrastat-stock (Fassung 6)

| | |
|---|---|
| Titel der Zeile | „Intrastat declarations for goods moving between Germany and other EU countries" |
| Bereich · Priorität | logistics-customs · low |
| Auslöser (alle müssen zutreffen) | Lager in DE, aktuell oder geplant; offering enthält physical |
| Frage 1 | „Do goods move between Germany and other EU countries? Transfers of your own stock count, even without a sale." — Yes, into Germany from other EU countries / Yes, from Germany to other EU countries / Yes, in both directions / No, only within Germany or directly from outside the EU / Not sure |
| Frage 2 (nur wenn Antwort eu_movements ∈ {arrivals, both}) | „Is the value of goods arriving in Germany from other EU countries above €3 million in a calendar year?" — Yes, above €3 million in the previous calendar year / Yes, it passed €3 million during this calendar year / No, in neither year / Not sure |
| Frage 3 (nur wenn Antwort eu_movements ∈ {dispatches, both}) | „Is the value of goods dispatched from Germany to other EU countries above €1 million in a calendar year?" — Yes, above €1 million in the previous calendar year / Yes, it passed €1 million during this calendar year / No, in neither year / Not sure |
| Wenn Antwort eu_movements = none | keine Zeile: „No goods move between Germany and other EU countries. Movements inside Germany and imports directly from outside the EU do not count here." |
| Wenn Antwort eu_movements = not_sure | Open: „Confirm whether goods move between Germany and other EU countries, and in which direction." |
| Wenn Antwort eu_movements = arrivals und Antwort arrivals_value = below | keine Zeile: „According to your answer, arrivals from other EU countries stay at or below €3 million in both calendar years." |
| Wenn Antwort eu_movements = dispatches und Antwort dispatches_value = below | keine Zeile: „According to your answer, dispatches to other EU countries stay at or below €1 million in both calendar years." |
| Wenn Antwort eu_movements = arrivals und Antwort arrivals_value = not_sure | Open: „Confirm whether the value of goods arriving from other EU countries is above €3 million in the previous or in this calendar year. Each year counts on its own." |
| Wenn Antwort eu_movements = dispatches und Antwort dispatches_value = not_sure | Open: „Confirm whether the value of goods dispatched to other EU countries is above €1 million in the previous or in this calendar year. Each year counts on its own." |
| Wenn Antwort eu_movements = both und Antwort arrivals_value = below und Antwort dispatches_value = below | keine Zeile: „According to your answers, arrivals stay at or below €3 million and dispatches at or below €1 million in both calendar years." |
| Wenn Antwort eu_movements = both und Antwort arrivals_value = not_sure und Antwort dispatches_value = not_sure | Open: „Two points are open. Confirm whether the value of goods arriving from other EU countries is above €3 million, and whether the value of goods dispatched to other EU countries is above €1 million, each in the previous or in this calendar year. Each direction and each year counts on its own." |
| Wenn Antwort eu_movements = both und Antwort arrivals_value = not_sure und Antwort dispatches_value ∈ {below, not_sure} | Open: „Confirm whether the value of goods arriving from other EU countries is above €3 million in the previous or in this calendar year. Each year counts on its own." |
| Wenn Antwort eu_movements = both und Antwort dispatches_value = not_sure und Antwort arrivals_value ∈ {below, not_sure} | Open: „Confirm whether the value of goods dispatched to other EU countries is above €1 million in the previous or in this calendar year. Each year counts on its own." |
| Wenn Antwort eu_movements = both und Antwort arrivals_value ∈ {above_previous, above_current} und Antwort dispatches_value = not_sure | Hinweis an der Zeile: „According to your answers, arrivals are above the threshold. Dispatches are still open: confirm whether their value is above €1 million in a calendar year." |
| Wenn Antwort eu_movements = both und Antwort dispatches_value ∈ {above_previous, above_current} und Antwort arrivals_value = not_sure | Hinweis an der Zeile: „According to your answers, dispatches are above the threshold. Arrivals are still open: confirm whether their value is above €3 million in a calendar year." |
| Wenn Antwort eu_movements = both und Antwort arrivals_value ∈ {above_previous, above_current} und Antwort dispatches_value = below | Hinweis an der Zeile: „According to your answers, this concerns arrivals only. Dispatches stay at or below €1 million." |
| Wenn Antwort eu_movements = both und Antwort dispatches_value ∈ {above_previous, above_current} und Antwort arrivals_value = below | Hinweis an der Zeile: „According to your answers, this concerns dispatches only. Arrivals stay at or below €3 million." |
| Sonst | Likely |
| Wortlaut | „Goods move between Germany and other EU countries. Statistical (Intrastat) declarations are required per direction once the value passes the threshold in a calendar year: above €3 million for arrivals, above €1 million for dispatches. Each calendar year counts on its own. If the threshold is passed during the current year, declarations start with the month in which it is passed. Whether your business is the party that has to report is not assessed here." |
| Wortlaut bei geplantem Lager | „You plan to move goods between Germany and other EU countries. Intrastat declarations are required per direction once the value passes the threshold in a calendar year: above €3 million for arrivals, above €1 million for dispatches. Check which direction applies before you start." |
| Quelle | Bundesrepublik Deutschland: [Außenhandelsstatistik-Durchführungsverordnung (AHStatDV)](https://www.gesetze-im-internet.de/ahstatdv_2022/BJNR258000021.html) — Amounts: § 32 Abs. 1 AHStatDV (above €3 million arrivals, above €1 million dispatches). Basis for the thresholds: § 14 Abs. 2 und 3 AHStatG (https://www.gesetze-im-internet.de/ahstatg/__14.html); current and previous calendar year and start in the month the threshold is passed, per direction: § 14 Abs. 4 und 5; who has to report: § 9 AHStatG (https://www.gesetze-im-internet.de/ahstatg/__9.html). § 14 and § 9 checked by the reviewer in the official version; not retrievable by us · Rechtsvorschrift · Stand 2025-03-06 · zuletzt geprüft 2026-12-13 |
| Anmerkung zur Quelle | § 32 Abs. 1 AHStatDV gelesen am 13.12.2026 (geaendert durch Verordnung vom 06.03.2025). § 14 und § 9 AHStatG am 13.12.2026 nicht abrufbar. § 32 Abs. 1 verweist auf § 14 Abs. 3 (Eingang) und Abs. 2 (Versendung). Geklaert durch die Pruefung am 13.12.2026: Abs. 2 und 3 sind die Grundlage der Schwellen, Abs. 4 die getrennte Pruefung je Richtung und Kalenderjahr, Abs. 5 der Beginn im Monat der Ueberschreitung. "Je Kalenderjahr" und "ab dem Monat der Ueberschreitung" stammen aus der Rueckmeldung der Pruefung, nicht aus einer von uns gelesenen Quelle. Lesehilfe: Destatis, https://www.destatis.de/DE/Themen/Wirtschaft/Aussenhandel/anmeldeschwellen-2025.html (gelesen am 13.12.2026). Von der Pruefung nach eigener Angabe am 13.12.2026 an der amtlichen Fassung geprueft; von uns weiter nicht abrufbar. |
