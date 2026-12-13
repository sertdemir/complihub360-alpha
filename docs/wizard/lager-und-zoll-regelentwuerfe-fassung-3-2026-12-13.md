# Lager und Zoll — Regelentwürfe, dritte Fassung (13.12.2026)

> **Ersetzt** durch `lager-und-zoll-regelentwuerfe-fassung-4-2026-12-13.md` (13.12.2026).

Dritte Fassung der Entwürfe zum Beta-Feedback vom 11.12.2026, überarbeitet
nach der Rückmeldung der Fachprüfung vom 13.12.2026. Sie ersetzt
`lager-und-zoll-regelentwuerfe-2026-12-13.md`.

**Status: Entwurf.** Die Regeln stehen im Register
(`packages/compliance-engine/storage-rules.ts`), wirken aber weder auf der
Risk Map noch im Wizard, weder auf Staging noch auf Beta. Freigeben kann sie
nur die prüfende Person, mit Kennung und Datum. Wortlaut, Antwortoptionen und
Priorität stammen aus der Umsetzung und stehen mit zur Prüfung. Die Tabellen
unten sind aus den Regeln selbst erzeugt.

## Was sich gegenüber der zweiten Fassung ändert

1. **EORI: vier Rollen je Warenweg.** Wir melden selbst an; direkte
   Vertretung (in unserem Namen); indirekte Vertretung (im Namen des
   Vertreters, für unsere Rechnung); ein anderer importiert im eigenen Namen
   und auf eigene Rechnung. Nur im letzten Fall entfällt die Zeile. Bei
   indirekter Vertretung leitet die Regel weder „eigene EORI nötig" noch
   „keine nötig" ab: Die Zeile bleibt „Open" und fragt nach.
2. **Vorhandene EORI.** Neue Frage vor der Rolle. Wer eine für den Vorgang
   passende EORI hat, bekommt keine Zeile.
3. **Nordirland.** Alle UK-Zeilen (Umsatzsteuer direkt und Marktplatz, EORI,
   Warennummer, Ausfuhr und Transit) fragen zuerst Großbritannien oder
   Nordirland. Die Frage wird nur einmal gestellt. Für Nordirland steht „noch
   nicht geprüft"; die Logik für Großbritannien wird nicht übernommen.
4. **Warennummer „vorhanden"** heißt jetzt: für jedes Produkt, im Tarif
   dieses Marktes, für diese Anmeldung. Eine Nummer aus einem anderen Tarif
   zählt als „teilweise".
5. **Ausfuhr und Transit sind eigene Prüfungen.** Zwei neue Entwürfe, je
   einer für Großbritannien und für Deutschland. Es sind damit neun Entwürfe.
   „Keine Einfuhr" schließt nur die Einfuhr-Zeile.
6. **Intrastat.** Fundstelle ist § 32 Abs. 1 AHStatDV; Destatis bleibt
   Lesehilfe. Die Schwellen gelten je Richtung und Kalenderjahr. Die Antwort
   unterscheidet „im Vorjahr überschritten" und „im laufenden Jahr
   überschritten". Liegt eine Richtung über der Schwelle und ist die andere
   offen, steht die Zeile, und die offene Richtung erscheint als Hinweis.
   Der Wortlaut sagt, dass wir nicht bewerten, wer auskunftspflichtig ist.
7. **UK-Umsatzsteuer.** Der Antrag auf Befreiung bei ausschließlich
   nullbesteuerten Waren steht als Möglichkeit im Wortlaut, nicht als
   automatische Befreiung. Die Marktplatz-Zeile fragt bei Geschäftskunden, ob
   Kunden mit UK-USt-Nummer über den Marktplatz kaufen. Sie ordnet
   Einfuhrumsatzsteuer und Zoll nicht mehr zu.
8. **Geteilte Fragen.** Dieselbe Frage in mehreren Regeln (Landesteil,
   Warenweg) wird nur einmal gestellt.

## Was für alle neun gilt

- **Lagerung allein begründet nie eine Pflicht.** Die Zoll- und
  Statistikzeilen und die Marktplatz-Zeile können höchstens „Likely" werden.
- **Ein Plan trägt keine Frist**, und keine Zeile führt einen Countdown.
- **„Open"** entsteht, wenn eine Zusatzfrage unbeantwortet ist oder mit „Not
  sure" beantwortet wurde. Die Zeile nennt dann genau diese Frage.
- **Rein digitale Angebote und Dienstleistungen** lösen keine der Zeilen aus.
- Die Texte sind englisch, wie bei der freigegebenen deutschen Lagerregel.

## Offene Punkte für die Prüfung

1. **GB-EORI wird für Verkäufer ohne Sitz im UK nie „Likely".** HMRC schreibt
   („Check what you need to consider before getting someone to deal with
   customs for you", Stand 21.08.2024): „If you're not established in the UK
   and import goods into Great Britain you can only ask someone to act
   indirectly on your behalf." Und („Who should register for an EORI
   number"): Ein nicht niedergelassenes Unternehmen kann sich nur für
   bestimmte Zwecke registrieren, sonst „you can continue to move goods
   providing you use an indirect representative". Die Regel gilt nur für
   Unternehmen ohne Sitz im UK. Deshalb bleibt jede Rolle außer dem
   Eigenimport eines anderen „Open". Die Seite „Get an EORI number" liest
   sich anders („you need an EORI number that starts with GB to move goods to
   or from Great Britain"). Welche Aussage soll die Zeile tragen?
2. **§ 14 AHStatG: Absatz 2–3 oder 4–5?** § 32 Abs. 1 AHStatDV verweist für
   den Eingang auf § 14 Abs. 3 und für die Versendung auf § 14 Abs. 2 AHStatG.
   Die Rückmeldung nennt § 14 Abs. 4–5. Das AHStatG selbst war am 13.12.2026
   nicht abrufbar.
3. **„Je Kalenderjahr" und „ab dem Monat der Überschreitung"** stehen im
   Wortlaut, stammen aber aus der Rückmeldung, nicht aus einer von uns
   gelesenen Quelle.
4. **Wer darf Anmelder sein (EU)?** Art. 170 Zollkodex war nicht abrufbar. Die
   deutsche EORI-Zeile trägt deshalb nur den Hinweis, das mit dem
   Zolldienstleister zu klären, und bleibt bei „selbst" und „direkte
   Vertretung" auf „Likely". Soll sie dort stattdessen „Open" sein?
5. **Ausfuhr und Transit** sind bewusst schlicht: eine Frage, dann „Likely"
   mit der Aufforderung, Anmelder und EORI zu klären. Für Großbritannien
   stützt sich die Zeile auf die Liste der Zwecke, für die sich ein nicht
   niedergelassenes Unternehmen registrieren kann.

## Was gelesen wurde und was nicht

**Gelesen am 13.12.2026:**
- HMRC: VAT bei Direktverkauf, VAT bei Marktplätzen, „Get an EORI number"
  samt der Seite zu Nordirland, „Who should register for an EORI number",
  die Seite zur Zollvertretung, Warennummern im Customs Declaration Service.
- § 32 AHStatDV (Stand: Verordnung vom 06.03.2025).
- EU-Kommission: EORI-Seite.
- Zollkodex Art. 9, 18 und 57 (konsolidierte Fassung vom 12.12.2022).

**Nicht abrufbar und nicht gelesen:**
- § 14 und § 9 AHStatG.
- Zollkodex Art. 170.
- Delegierte Verordnung (EU) 2015/2446, Art. 5 und Anhang B.

## Nicht in dieser Fassung

- **Nordirland selbst** ist nicht bewertet, nur abgegrenzt.
- **Spezifische Zeile ersetzt allgemeine** (nur bei gleicher Pflicht,
  gleichem Land und gleichem Warenweg): folgt mit der Freigabe. Solange die
  Regeln Entwürfe sind, erzeugen sie keine Zeile, die etwas ersetzen könnte.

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
| Wenn channels enthält marketplaces | Hinweis an der Zeile: „This covers your direct sales. Your marketplace sales follow different rules and are assessed separately." (Quelle: HM Revenue & Customs, VAT and overseas goods sold to customers in the UK using online marketplaces) |
| Sonst | Likely; „Applies" nur, wenn sells_in_jurisdiction = current und Antwort ships_from_local_stock = already und der Standort aktiv und bestätigt ist |
| Wortlaut | „Check your UK VAT registration when you sell goods directly to customers and the goods are already in Great Britain at the point of sale. For sellers without a UK establishment, no turnover threshold applies. If everything you sell is zero-rated, you can apply to HMRC for exemption from registration; that is an application, not an automatic exemption." |
| Wortlaut bei geplantem Lager | „You plan to hold stock in Great Britain. Before the first direct sale from that stock, check whether you need to register for UK VAT. For sellers without a UK establishment, no turnover threshold applies. If everything you sell is zero-rated, you can apply to HMRC for exemption from registration; that is an application, not an automatic exemption." |
| Wortlaut bei unbestätigtem Standort | „You named the UK as a storage location but have not confirmed it. If you sell directly from stock there, check your UK VAT registration requirements." |
| Quelle | HM Revenue & Customs: [VAT and overseas goods sold directly to customers in the UK](https://www.gov.uk/guidance/vat-and-overseas-goods-sold-directly-to-customers-in-the-uk) — Sections “Goods that are in the UK at the point of sale” and “Overseas sellers making supplies of zero-rated goods”. Art: amtliche Erläuterung. Stand: 2022-05-13. Zuletzt geprüft: 2026-12-13. |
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
| Sonst | Likely (Obergrenze) |
| Wortlaut | „For goods in Great Britain at the point of sale, the marketplace accounts for the VAT on sales to consumers by a seller without a UK establishment. Check whether you need to register for UK VAT; a seller who only makes these zero-rated supplies to the marketplace can register or apply to HMRC for exemption from registration. Who owes import VAT and customs duty when the goods first enter Great Britain depends on who imports them and is assessed separately." |
| Wortlaut bei geplantem Lager | „You plan to sell through a marketplace from stock in Great Britain. The marketplace accounts for the VAT on those sales to consumers. Before you start, check whether you need to register for UK VAT. Who owes import VAT and customs duty depends on who imports the goods and is assessed separately." |
| Wortlaut bei unbestätigtem Standort | „You named the UK as a storage location but have not confirmed it. If you sell through a marketplace from stock there, check who accounts for the VAT and whether you need to register." |
| Quelle | HM Revenue & Customs: [VAT and overseas goods sold to customers in the UK using online marketplaces](https://www.gov.uk/guidance/vat-and-overseas-goods-sold-to-customers-in-the-uk-using-online-marketplaces) — Sections “Goods that are in the UK at the point of sale” and “Goods sold to UK VAT-registered businesses”. Art: amtliche Erläuterung. Stand: 2022-05-13. Zuletzt geprüft: 2026-12-13. |
| Anmerkung zur Quelle | An der Quelle gelesen am 13.12.2026 (Seitenstand 13.05.2022). |

### uk-eori-stock (Fassung 3)

| | |
|---|---|
| Titel der Zeile | „GB EORI number for importing goods into Great Britain" |
| Bereich · Priorität | logistics-customs · medium |
| Auslöser (alle müssen zutreffen) | Lager in UK, aktuell oder geplant; established_in_jurisdiction = no und offering enthält physical |
| Frage 1 — geteilt, wird nur einmal gestellt | „Where in the UK is, or will be, your stock?" — Great Britain (England, Scotland or Wales) / Northern Ireland / Both / Not sure |
| Frage 2 (nur wenn Antwort stock_part ∈ {gb, both}) — geteilt, wird nur einmal gestellt | „How do the goods reach your stock in Great Britain?" — They are brought in from outside Great Britain / They are bought inside Great Britain; nothing crosses the border / Both / Not sure |
| Frage 3 (nur wenn Antwort stock_part ∈ {gb, both} und Antwort goods_route ∈ {imported, both}) | „Do you already have an EORI number that starts with GB?" — Yes / No / Not sure |
| Frage 4 (nur wenn Antwort stock_part ∈ {gb, both} und Antwort goods_route ∈ {imported, both} und Antwort has_eori ∈ {no, not_sure}) | „Who lodges the customs declaration when the goods enter Great Britain?" — We lodge it ourselves / A representative lodges it in our name and on our behalf (direct representation) / A representative lodges it in their own name, but on our behalf (indirect representation) / Someone else imports in their own name and for their own account; we buy the goods after import / A provider handles it; we don’t know in whose name / Not sure |
| Wenn Antwort stock_part = not_sure | Open: „Confirm whether your UK stock is in Great Britain or in Northern Ireland. Different rules apply." |
| Wenn Antwort stock_part = ni | Open: „Your stock is in Northern Ireland. Different rules apply there for EORI numbers (an EORI number starting with XI, or one from an EU country). We have not assessed this yet." |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock are bought inside Great Britain; nothing is imported on this route. Exports and transit are assessed separately." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Great Britain." |
| Wenn Antwort has_eori = yes | keine Zeile: „According to your answer, you already have an EORI number that starts with GB." |
| Wenn Antwort declarant = other_importer | keine Zeile: „Someone else imports the goods in their own name and for their own account; you buy them after import." |
| Wenn Antwort declarant ∈ {own_name, direct} | Open: „You said the declaration is lodged by you or in your name. HMRC guidance says a business that is not established in the UK and imports goods into Great Britain can only ask someone to act indirectly. Confirm with your customs provider how the declaration is made and whether you can register for an EORI number that starts with GB." (Quelle: HM Revenue & Customs, Check what you need to consider before getting someone to deal with customs for you) |
| Wenn Antwort declarant = indirect | Open: „A representative declares in their own name on your behalf. HMRC guidance says a business that cannot register for an EORI number can keep moving goods through an indirect representative who has their own. Whether you need your own number depends on the customs procedure. Confirm this with your representative." (Quelle: HM Revenue & Customs, Who should register for an EORI number) |
| Wenn Antwort declarant ∈ {provider_unclear, not_sure} | Open: „A provider handles the customs declaration. Confirm with them whether they act in your name or in their own, and for whose account." (Quelle: HM Revenue & Customs, Check what you need to consider before getting someone to deal with customs for you) |
| Wenn Antwort stock_part = both | Hinweis an der Zeile: „This covers Great Britain. Your stock in Northern Ireland follows different rules for EORI numbers, which we have not assessed yet." |
| Sonst | Likely (Obergrenze) |
| Wortlaut | „Goods for your stock are brought into Great Britain. Whether you need your own EORI number that starts with GB depends on who lodges the customs declaration and in whose name." |
| Wortlaut bei geplantem Lager | „You plan to bring goods into Great Britain for your stock. Before the first shipment, clarify who lodges the customs declaration and whether you need your own EORI number that starts with GB." |
| Quelle | HM Revenue & Customs: [Get an EORI number](https://www.gov.uk/eori/Check-which-EORI-number-you-need) — Section “If you’re moving goods to or from Great Britain”. Art: amtliche Erläuterung. Stand: 2025-08-07. Zuletzt geprüft: 2026-12-13. |
| Anmerkung zur Quelle | An der Quelle gelesen am 11. und 13.12.2026 (Seitenstand 07.08.2025). Dazu am 13.12.2026 gelesen: "Who should register for an EORI number" und die Seite zur Zollvertretung. Nordirland (XI-EORI, Seite "If you move goods to or from Northern Ireland") gelesen, aber nicht abgebildet. |

### uk-commodity-code-stock (Fassung 3)

| | |
|---|---|
| Titel der Zeile | „Commodity codes for goods entering Great Britain" |
| Bereich · Priorität | logistics-customs · low |
| Auslöser (alle müssen zutreffen) | Lager in UK, aktuell oder geplant; established_in_jurisdiction = no und offering enthält physical |
| Frage 1 — geteilt, wird nur einmal gestellt | „Where in the UK is, or will be, your stock?" — Great Britain (England, Scotland or Wales) / Northern Ireland / Both / Not sure |
| Frage 2 (nur wenn Antwort stock_part ∈ {gb, both}) — geteilt, wird nur einmal gestellt | „How do the goods reach your stock in Great Britain?" — They are brought in from outside Great Britain / They are bought inside Great Britain; nothing crosses the border / Both / Not sure |
| Frage 3 (nur wenn Antwort stock_part ∈ {gb, both} und Antwort goods_route ∈ {imported, both}) | „Do you have the commodity codes needed for the import declaration in Great Britain?" — Yes, for every product, in the UK tariff / For some of them, or only from another market’s tariff / Not yet / Not sure |
| Wenn Antwort stock_part = not_sure | Open: „Confirm whether your UK stock is in Great Britain or in Northern Ireland. Different rules apply." |
| Wenn Antwort stock_part = ni | Open: „Your stock is in Northern Ireland. Different rules apply there for customs declarations. We have not assessed this yet." |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock are bought inside Great Britain; no import declaration is made on this route. Exports and transit are assessed separately." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Great Britain. A commodity code is needed where a customs declaration is made." |
| Wenn Antwort classified = yes | keine Zeile: „According to your answer, every product already has its commodity code in the UK tariff for this declaration." |
| Wenn Antwort classified = not_sure | Open: „Confirm whether each product you bring into Great Britain has its commodity code in the UK tariff." |
| Wenn Antwort stock_part = both | Hinweis an der Zeile: „This covers Great Britain. Your stock in Northern Ireland follows different rules for customs declarations, which we have not assessed yet." |
| Sonst | Likely (Obergrenze) |
| Wortlaut | „Goods for your stock are brought into Great Britain. The correct commodity code has to be identified before an import declaration can be completed; it decides the rate of customs duty. A code from another market’s tariff does not replace it." |
| Wortlaut bei geplantem Lager | „You plan to bring goods into Great Britain for your stock. Before the first import declaration, each product needs its commodity code in the UK tariff." |
| Quelle | HM Revenue & Customs: [Using commodity codes and related additional codes in the Customs Declaration Service](https://www.gov.uk/guidance/using-commodity-codes-and-related-additional-codes-in-the-customs-declaration-service) — Introductory text and section “Data element 6/14: combined nomenclature code”. Art: amtliche Erläuterung. Stand: 2025-02-10. Zuletzt geprüft: 2026-12-13. |
| Anmerkung zur Quelle | An der Quelle gelesen am 13.12.2026 (Seitenstand 10.02.2025). |

### uk-export-transit-stock (Fassung 1)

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
| Sonst | Likely (Obergrenze) |
| Wortlaut | „Goods leave your stock in Great Britain for destinations outside the UK, or pass through under transit. These movements need their own customs declarations. Clarify who lodges them and whether you need an EORI number that starts with GB for them." |
| Wortlaut bei geplantem Lager | „You plan to move goods out of Great Britain, or through it under transit. Before the first movement, clarify who lodges the export or transit declaration and whether you need an EORI number that starts with GB." |
| Quelle | HM Revenue & Customs: [Who should register for an EORI number](https://www.gov.uk/guidance/economic-operators-registration-and-identification-eori/who-should-register-for-an-eori-number) — List of purposes for which a business not established in the UK can register (transit, exit summary declaration and others). Art: amtliche Erläuterung. Stand: auf der Seite nicht genannt. Zuletzt geprüft: 2026-12-13. |
| Anmerkung zur Quelle | An der Quelle gelesen am 13.12.2026; die Seite nennt kein Datum, der Stand ist deshalb leer. Dort: Wer nicht im UK niedergelassen ist, kann sich nur fuer bestimmte Zwecke registrieren (u. a. Transit, voruebergehende Verwendung); sonst "you can continue to move goods providing you use an indirect representative". Das steht in Spannung zur Seite "Get an EORI number" — offener Punkt fuer die Pruefung. |

### de-eori-stock (Fassung 3)

| | |
|---|---|
| Titel der Zeile | „EORI number for importing goods into the EU" |
| Bereich · Priorität | logistics-customs · medium |
| Auslöser (alle müssen zutreffen) | Lager in DE, aktuell oder geplant; established_in_eu = no und offering enthält physical |
| Frage 1 — geteilt, wird nur einmal gestellt | „How do the goods reach your stock in Germany?" — They are brought in from outside the EU / They are bought inside the EU; nothing crosses the border / Both / Not sure |
| Frage 2 (nur wenn Antwort goods_route ∈ {imported, both}) | „Do you already have an EORI number issued by an EU country?" — Yes / No / Not sure |
| Frage 3 (nur wenn Antwort goods_route ∈ {imported, both} und Antwort has_eori ∈ {no, not_sure}) | „Who lodges the customs declaration when the goods enter the EU?" — We lodge it ourselves / A representative lodges it in our name and on our behalf (direct representation) / A representative lodges it in their own name, but on our behalf (indirect representation) / Someone else imports in their own name and for their own account; we buy the goods after import / A provider handles it; we don’t know in whose name / Not sure |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock in Germany are bought inside the EU; nothing is imported on this route. Exports and transit are assessed separately." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Germany." |
| Wenn Antwort has_eori = yes | keine Zeile: „According to your answer, you already have an EORI number issued by an EU country. A business can hold only one." |
| Wenn Antwort declarant = other_importer | keine Zeile: „Someone else imports the goods in their own name and for their own account; you buy them after import." |
| Wenn Antwort declarant = indirect | Open: „A representative declares in their own name on your behalf. Whether you need your own EORI number then depends on the customs procedure and on who is named in the declaration. Confirm this with your representative." (Fundstelle: Article 18(1)) |
| Wenn Antwort declarant ∈ {provider_unclear, not_sure} | Open: „A provider handles the customs declaration. Confirm with them whether they act in your name or in their own, and for whose account." (Fundstelle: Article 18(1)) |
| Wenn Antwort declarant ∈ {own_name, direct} | Hinweis an der Zeile: „As a rule, the declarant has to be established in the EU customs territory. Confirm with your customs provider whether your business can be the declarant in this procedure." (Fundstelle: Article 170 (not read at the source)) |
| Sonst | Likely (Obergrenze) |
| Wortlaut | „Goods for your stock in Germany are brought into the EU, and the customs declaration is lodged by you or in your name. A business not established in the EU registers for an EORI number with the customs authorities of the EU country where it first lodges a declaration." |
| Wortlaut bei geplantem Lager | „You plan to bring goods into the EU for your stock in Germany. If the customs declaration is lodged by you or in your name, you need an EORI number before the first declaration." |
| Quelle | European Union: [Regulation (EU) No 952/2013 laying down the Union Customs Code (consolidated version of 12 December 2022)](https://eur-lex.europa.eu/eli/reg/2013/952/2022-12-12) — Article 9(2); customs representation: Article 18(1). Art: Gesetzestext. Stand: 2022-12-12. Zuletzt geprüft: 2026-12-13. |
| Anmerkung zur Quelle | Konsolidierte Fassung vom 12.12.2022, gelesen am 13.12.2026 (Art. 9, 18). Art. 170 und Delegierte Verordnung (EU) 2015/2446 Art. 5 am 13.12.2026 nicht abrufbar und nicht gelesen. Ergaenzend gelesen: EORI-Seite der Kommission. |

### de-customs-classification-stock (Fassung 3)

| | |
|---|---|
| Titel der Zeile | „Customs tariff codes for goods entering the EU" |
| Bereich · Priorität | logistics-customs · low |
| Auslöser (alle müssen zutreffen) | Lager in DE, aktuell oder geplant; established_in_eu = no und offering enthält physical |
| Frage 1 — geteilt, wird nur einmal gestellt | „How do the goods reach your stock in Germany?" — They are brought in from outside the EU / They are bought inside the EU; nothing crosses the border / Both / Not sure |
| Frage 2 (nur wenn Antwort goods_route ∈ {imported, both}) | „Do you have the customs tariff codes needed for the import declaration in the EU?" — Yes, for every product, in the EU tariff (Combined Nomenclature) / For some of them, or only from another market’s tariff / Not yet / Not sure |
| Wenn Antwort goods_route = domestic | keine Zeile: „The goods for your stock in Germany are bought inside the EU; no import declaration is made on this route. Exports and transit are assessed separately." |
| Wenn Antwort goods_route = not_sure | Open: „Confirm how the goods reach your stock in Germany. A customs tariff code is needed where a customs declaration is made." |
| Wenn Antwort classified = yes | keine Zeile: „According to your answer, every product already has its customs tariff code in the EU tariff for this declaration." |
| Wenn Antwort classified = not_sure | Open: „Confirm whether each product you bring into the EU has its customs tariff code in the EU tariff." |
| Sonst | Likely (Obergrenze) |
| Wortlaut | „Goods for your stock in Germany are brought into the EU. Each product is classified under a subheading of the Combined Nomenclature; the code decides which duties and measures apply. A code from another market’s tariff does not replace it." |
| Wortlaut bei geplantem Lager | „You plan to bring goods into the EU for your stock in Germany. Before the first import declaration, each product needs its customs tariff code in the EU tariff." |
| Quelle | European Union: [Regulation (EU) No 952/2013 laying down the Union Customs Code (consolidated version of 12 December 2022)](https://eur-lex.europa.eu/eli/reg/2013/952/2022-12-12) — Classification: Article 57(1) and (3). Data required in the declaration: Delegated Regulation (EU) 2015/2446, Annex B (not read at the source). Art: Gesetzestext. Stand: 2022-12-12. Zuletzt geprüft: 2026-12-13. |
| Anmerkung zur Quelle | Konsolidierte Fassung vom 12.12.2022, gelesen am 13.12.2026 (Art. 57). Anhang B der Delegierten Verordnung (EU) 2015/2446 am 13.12.2026 nicht abrufbar und nicht gelesen. |

### de-export-transit-stock (Fassung 1)

| | |
|---|---|
| Titel der Zeile | „Export and transit declarations for goods leaving the EU" |
| Bereich · Priorität | logistics-customs · low |
| Auslöser (alle müssen zutreffen) | Lager in DE, aktuell oder geplant; established_in_eu = no und offering enthält physical |
| Frage 1 | „Do goods leave your stock in Germany for destinations outside the EU, or pass through under a transit procedure?" — Yes, goods are exported from there / Yes, goods pass through under a transit procedure / Both / No / Not sure |
| Wenn Antwort outbound = none | keine Zeile: „No goods leave your stock in Germany for destinations outside the EU, and none pass through under transit." |
| Wenn Antwort outbound = not_sure | Open: „Confirm whether goods leave your stock in Germany for destinations outside the EU, or pass through under a transit procedure." |
| Sonst | Likely (Obergrenze) |
| Wortlaut | „Goods leave your stock in Germany for destinations outside the EU, or pass through under transit. An EORI number is mandatory for these customs operations too. Clarify who lodges the export or transit declaration and in whose name." |
| Wortlaut bei geplantem Lager | „You plan to move goods out of the EU from your stock in Germany, or through the EU under transit. Before the first movement, clarify who lodges the export or transit declaration and whether you need an EORI number." |
| Quelle | European Commission, Directorate-General for Taxation and Customs Union: [Economic operators registration and identification (EORI) number](https://taxation-customs.ec.europa.eu/customs/customs-procedure-imports-and-exports/customs-operations/economic-operators-registration-and-identification-number-eori_en) — Sections “Who needs an EORI number?” and “Request an EORI”. Art: amtliche Erläuterung. Stand: auf der Seite nicht genannt. Zuletzt geprüft: 2026-12-13. |
| Anmerkung zur Quelle | An der Quelle gelesen am 13.12.2026; die Seite nennt kein Aenderungsdatum, der Stand ist deshalb leer. Dort: EORI "mandatory for the clearance of all types of customs operations … such as import, export and transit"; nicht in der EU niedergelassene Unternehmen brauchen sie, wenn sie Zollanmeldungen abgeben. |

### de-intrastat-stock (Fassung 3)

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
| Wenn Antwort eu_movements = both und Antwort arrivals_value = not_sure und Antwort dispatches_value ∈ {below, not_sure} | Open: „Confirm whether the value of goods arriving from other EU countries is above €3 million in the previous or in this calendar year. Each year counts on its own." |
| Wenn Antwort eu_movements = both und Antwort dispatches_value = not_sure und Antwort arrivals_value ∈ {below, not_sure} | Open: „Confirm whether the value of goods dispatched to other EU countries is above €1 million in the previous or in this calendar year. Each year counts on its own." |
| Wenn Antwort eu_movements = both und Antwort arrivals_value ∈ {above_previous, above_current} und Antwort dispatches_value = not_sure | Hinweis an der Zeile: „According to your answers, arrivals are above the threshold. Dispatches are still open: confirm whether their value is above €1 million in a calendar year." |
| Wenn Antwort eu_movements = both und Antwort dispatches_value ∈ {above_previous, above_current} und Antwort arrivals_value = not_sure | Hinweis an der Zeile: „According to your answers, dispatches are above the threshold. Arrivals are still open: confirm whether their value is above €3 million in a calendar year." |
| Wenn Antwort eu_movements = both und Antwort arrivals_value ∈ {above_previous, above_current} und Antwort dispatches_value = below | Hinweis an der Zeile: „According to your answers, this concerns arrivals only. Dispatches stay at or below €1 million." |
| Wenn Antwort eu_movements = both und Antwort dispatches_value ∈ {above_previous, above_current} und Antwort arrivals_value = below | Hinweis an der Zeile: „According to your answers, this concerns dispatches only. Arrivals stay at or below €3 million." |
| Sonst | Likely (Obergrenze) |
| Wortlaut | „Goods move between Germany and other EU countries. Statistical (Intrastat) declarations are required per direction once the value passes the threshold in a calendar year: above €3 million for arrivals, above €1 million for dispatches. Each calendar year counts on its own. If the threshold is passed during the current year, declarations start with the month in which it is passed. Whether your business is the party that has to report is not assessed here." |
| Wortlaut bei geplantem Lager | „You plan to move goods between Germany and other EU countries. Intrastat declarations are required per direction once the value passes the threshold in a calendar year: above €3 million for arrivals, above €1 million for dispatches. Check which direction applies before you start." |
| Quelle | Bundesrepublik Deutschland: [Außenhandelsstatistik-Durchführungsverordnung (AHStatDV)](https://www.gesetze-im-internet.de/ahstatdv_2022/BJNR258000021.html) — § 32 Abs. 1 AHStatDV (Anmeldeschwellen); § 14 AHStatG (not read at the source); liable party: § 9 AHStatG (not read at the source). Art: Gesetzestext. Stand: 2025-03-06. Zuletzt geprüft: 2026-12-13. |
| Anmerkung zur Quelle | § 32 Abs. 1 AHStatDV gelesen am 13.12.2026 (geaendert durch Verordnung vom 06.03.2025). § 14 und § 9 AHStatG am 13.12.2026 nicht abrufbar. § 32 Abs. 1 verweist auf § 14 Abs. 3 (Eingang) und Abs. 2 (Versendung); die Pruefung nennt Abs. 4–5 — zu klaeren. "Je Kalenderjahr" und "ab dem Monat der Ueberschreitung" stammen aus der Rueckmeldung der Pruefung, nicht aus einer von uns gelesenen Quelle. Lesehilfe: Destatis, https://www.destatis.de/DE/Themen/Wirtschaft/Aussenhandel/anmeldeschwellen-2025.html (gelesen am 13.12.2026). |
