import type { FreeTextService, FreeTextTopic } from './freeTextIntent';

// ─── Behoerdenverzeichnis: feste Quellenkarten (Fachpruefung, 19.12.2026) ─────
//
// Je erkanntem Thema (oder Leistung) und Land eine amtliche Fundstelle mit zwei
// bis drei fest geschriebenen Saetzen. Keine KI, keine Websuche mit dem
// Freitext: Die Karte wird nur ueber das erkannte Thema und das Land gewaehlt.
//
// Die Saetze beschreiben, was die Quelle sagt, und nennen die Angabe, die fuer
// die Einordnung noch fehlt (`missing`). Sie bestaetigen keine Pflicht fuer den
// Einzelfall (DNA: "We do not create needs. We identify them.").
//
// STATUS: Alle Karten sind Entwurf (Quellenkarten-Entwurf v2,
// /mnt/project-files/fachpruefung/). Sie erscheinen nur in der Testansicht
// (Test-Build + ?rulepreview=1 + gekennzeichnetes Testkonto), bis die
// Fachpruefung jede Karte einzeln freigibt. Texte DE und EN; ES und TR folgen
// nach der Freigabe des Wortlauts (bis dahin zeigt die Ansicht EN).

export type CardStatus = 'draft' | 'approved';

export interface SourceLink {
  label: string;
  url: string;
}

export interface SourceCard {
  /** Fallnummer der Fachpruefung, z. B. 'E03' oder 'E03-EU'. */
  id: string;
  status: CardStatus;
  /** Trifft, wenn die Frage dieses Thema ... */
  topics?: FreeTextTopic[];
  /** ... oder diese Leistung erkannt hat. */
  services?: FreeTextService['key'][];
  /** Laendercodes wie in freeTextIntent ('GB', nicht 'UK') oder 'EU' als
   *  Rueckfall fuer jedes EU-Land ohne eigene Karte. */
  countries: string[] | 'EU';
  /** Die herausgebende Stelle, fuer die Testansicht. */
  authority: string;
  sources: SourceLink[];
  /** Zuletzt geprueft (Erreichbarkeit und Inhalt). */
  checked: string;
  text: { de: CardText; en: CardText };
}

export interface CardText {
  /** Was die Quelle sagt: ein bis zwei Saetze. */
  point: string;
  /** Welche Angabe fuer die Einordnung noch fehlt. */
  missing: string;
}

export const EU_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
]);

export const SOURCE_CARDS: SourceCard[] = [
  {
    id: 'T05', status: 'draft', services: ['vat_close'], countries: ['GB'], authority: 'HMRC (GOV.UK)',
    checked: '2026-12-19',
    sources: [
      { label: 'GOV.UK, Register for VAT: Cancel your registration', url: 'https://www.gov.uk/register-for-vat/cancel-your-registration' },
      { label: 'HMRC, VAT Notice 700/11', url: 'https://www.gov.uk/government/publications/vat-notice-70011-cancelling-your-registration' },
    ],
    text: {
      de: {
        point: 'Laut HMRC können Sie die britische VAT-Registrierung abmelden, wenn Sie keine steuerpflichtigen Umsätze mehr tätigen oder unter der Abmeldegrenze bleiben. Die Abmeldung erfolgt online oder mit Formular VAT7; nach der Abmeldung kann noch eine letzte Erklärung fällig sein.',
        missing: 'ab welchem Datum Sie keine Umsätze mehr haben und ob noch Waren oder Anlagegüter vorhanden sind',
      },
      en: {
        point: 'According to HMRC, you can cancel a UK VAT registration if you stop making taxable supplies or stay below the deregistration threshold. You cancel online or with form VAT7; a final return may still be due afterwards.',
        missing: 'from which date you no longer make sales and whether you still hold stock or assets',
      },
    },
  },
  {
    id: 'E03', status: 'draft', topics: ['battery_registration'], countries: ['ES'], authority: 'Ministerio de Industria (ES)',
    checked: '2026-12-19',
    sources: [
      { label: 'Ministerio de Industria, Registro de Pilas y Acumuladores', url: 'https://industria.gob.es/registros-industriales/pilas/Paginas/Inicio.aspx' },
      { label: 'Regulation (EU) 2023/1542', url: 'https://eur-lex.europa.eu/eli/reg/2023/1542/oj/eng' },
    ],
    text: {
      de: {
        point: 'In Spanien führt das Industrieministerium ein Register für Hersteller von Batterien und Akkus (Registro Integrado Industrial, Abschnitt Pilas y Acumuladores). Auf EU-Ebene regelt die Batterieverordnung (EU) 2023/1542 die Herstellerverantwortung und das Herstellerregister.',
        missing: 'ob Sie die Batterien selbst in Spanien in Verkehr bringen und ob sie fest in einem Gerät verbaut sind',
      },
      en: {
        point: 'In Spain, the Ministry of Industry keeps a register for producers of batteries and accumulators (Registro Integrado Industrial, section Pilas y Acumuladores). At EU level, the Batteries Regulation (EU) 2023/1542 sets out producer responsibility and the producer register.',
        missing: 'whether you place the batteries on the Spanish market yourself and whether they are built into a device',
      },
    },
  },
  {
    id: 'E03-EU', status: 'draft', topics: ['battery_registration'], countries: 'EU', authority: 'EU (EUR-Lex, European Commission)',
    checked: '2026-12-19',
    sources: [
      { label: 'Regulation (EU) 2023/1542, Art. 55', url: 'https://eur-lex.europa.eu/eli/reg/2023/1542/oj/eng' },
      { label: 'European Commission, Batteries', url: 'https://environment.ec.europa.eu/topics/waste-and-recycling/batteries_en' },
    ],
    text: {
      de: {
        point: 'Die EU-Batterieverordnung (EU) 2023/1542 verpflichtet Hersteller, sich in jedem Mitgliedstaat, in dem sie Batterien erstmals bereitstellen, in einem Herstellerregister eintragen zu lassen. Das gilt auch für Batterien in Geräten.',
        missing: 'in welchem Land Sie die Ware erstmals anbieten und wer dort als Hersteller gilt',
      },
      en: {
        point: 'The EU Batteries Regulation (EU) 2023/1542 requires producers to register in a producer register in each Member State where they first make batteries available. This also covers batteries inside devices.',
        missing: 'in which country you first offer the goods and who counts as the producer there',
      },
    },
  },
  {
    id: 'E04', status: 'draft', topics: ['weee_registration'], countries: ['FR'], authority: 'ADEME (FR)',
    checked: '2026-12-19',
    sources: [
      { label: 'ADEME, Filière EEE', url: 'https://filieres-rep.ademe.fr/en/filieres-REP/filiere-EEE' },
      { label: 'Service-Public, SYDEREP', url: 'https://entreprendre.service-public.fr/vosdroits/R18454?lang=en' },
    ],
    text: {
      de: {
        point: 'In Frankreich gilt für Elektro- und Elektronikgeräte eine Herstellerverantwortung (filière REP EEE). Hersteller melden sich über die Plattform SYDEREP der ADEME an und erhalten eine eindeutige Kennnummer; die Rücknahme wird meist über ein zugelassenes System (éco-organisme) organisiert.',
        missing: 'ob Sie die Geräte selbst in Frankreich in Verkehr bringen und für welche Gerätekategorie',
      },
      en: {
        point: 'In France, electrical and electronic equipment falls under extended producer responsibility (filière REP EEE). Producers register on ADEME’s SYDEREP platform and receive a unique identification number; take-back is usually organized through an approved scheme (éco-organisme).',
        missing: 'whether you place the equipment on the French market yourself and for which equipment category',
      },
    },
  },
  {
    id: 'M03-DE', status: 'draft', topics: ['environmental_claim'], countries: ['DE'], authority: 'Bundesgesetzblatt (DE)',
    checked: '2026-12-19',
    sources: [
      { label: 'Bundesgesetzblatt 2026 I Nr. 43', url: 'https://www.recht.bund.de/bgbl/1/2026/43/regelungstext.pdf' },
    ],
    text: {
      de: {
        point: 'Deutschland hat die Richtlinie (EU) 2024/825 mit dem Dritten Gesetz zur Änderung des UWG umgesetzt (BGBl. 2026 I Nr. 43 vom 19.02.2026); die neuen Regeln zu Umweltaussagen gelten seit dem 27. September 2026. Allgemeine Aussagen wie „umweltfreundlich“ oder „klimaneutral“ sind danach nur noch unter engen Voraussetzungen zulässig.',
        missing: 'der genaue Wortlaut der Aussage in der Anzeige und welcher Nachweis dahintersteht',
      },
      en: {
        point: 'Germany transposed Directive (EU) 2024/825 with the Third Act amending the UWG (BGBl. 2026 I No. 43 of 19 February 2026); the new rules on environmental claims apply since 27 September 2026. Generic claims such as “environmentally friendly” or “climate neutral” are now only permitted under narrow conditions.',
        missing: 'the exact wording of the claim in the ad and what evidence supports it',
      },
    },
  },
  {
    id: 'M03', status: 'draft', topics: ['environmental_claim'], countries: 'EU', authority: 'EU (EUR-Lex)',
    checked: '2026-12-19',
    sources: [
      { label: 'Directive (EU) 2024/825', url: 'https://eur-lex.europa.eu/eli/dir/2024/825/oj/eng' },
      { label: 'European Parliament, Legislative Train', url: 'https://www.europarl.europa.eu/legislative-train/theme-a-european-green-deal/file-consumers-in-the-green-transition' },
    ],
    text: {
      de: {
        point: 'Die EU-Richtlinie (EU) 2024/825 verbietet allgemeine Umweltaussagen wie „umweltfreundlich“ ohne anerkannte hervorragende Umweltleistung und stellt Anforderungen an Aussagen zur Klimaneutralität. Die Mitgliedstaaten wenden die neuen Regeln ab dem 27. September 2026 an.',
        missing: 'der genaue Wortlaut der Aussage und welcher Nachweis dahintersteht',
      },
      en: {
        point: 'Directive (EU) 2024/825 prohibits generic environmental claims such as “environmentally friendly” without recognized excellent environmental performance and sets requirements for climate-neutrality claims. Member States apply the new rules from 27 September 2026.',
        missing: 'the exact wording of the claim and what evidence supports it',
      },
    },
  },
  {
    id: 'H01', status: 'draft', topics: ['safety_data_sheets'], countries: ['TR'], authority: 'ÇŞB / Resmî Gazete (TR)',
    checked: '2026-12-19',
    sources: [
      { label: 'Resmî Gazete, KKDİK, 23.06.2017', url: 'https://www.resmigazete.gov.tr/eskiler/2017/06/20170623M1-18.htm' },
      { label: 'ÇŞB, Güvenlik Bilgi Formları duyurusu', url: 'https://kimyasallar.csb.gov.tr/guvenlik-bilgi-formlari-hakkinda-duyuru/374' },
    ],
    text: {
      de: {
        point: 'In Türkiye stehen die Anforderungen an Sicherheitsdatenblätter (Güvenlik Bilgi Formu) heute in der Chemikalienverordnung KKDİK (Resmî Gazete vom 23.06.2017), Anhang II; das Umweltministerium (ÇŞB) hat dazu erklärt, welche Formulare weiter gelten. Sicherheitsdatenblätter werden von einer zertifizierten Person (GBF hazırlayıcı) erstellt.',
        missing: 'ob die Reinigungsmittel als gefährlich eingestuft sind und wer sie in Türkiye in Verkehr bringt',
      },
      en: {
        point: 'In Türkiye, the requirements for safety data sheets (Güvenlik Bilgi Formu) are set out in the chemicals regulation KKDİK (Official Gazette of 23 June 2017), Annex II; the Ministry of Environment (ÇŞB) has stated which forms remain valid. Safety data sheets are prepared by a certified person (GBF hazırlayıcı).',
        missing: 'whether the cleaning products are classified as hazardous and who places them on the market in Türkiye',
      },
    },
  },
  {
    id: 'H01-EU', status: 'draft', topics: ['safety_data_sheets'], countries: 'EU', authority: 'ECHA (EU)',
    checked: '2026-12-19',
    sources: [
      { label: 'ECHA, Guidance on the compilation of safety data sheets (in a nutshell)', url: 'https://echa.europa.eu/documents/10162/2324906/sds_nutshell_guidance_en.pdf' },
    ],
    text: {
      de: {
        point: 'Nach Art. 31 REACH muss für gefährliche Stoffe und Gemische ein Sicherheitsdatenblatt in der Amtssprache des Landes mitgeliefert werden; Aufbau und Inhalt regelt Anhang II. Die ECHA erklärt das in einem Leitfaden.',
        missing: 'die Einstufung des Produkts und in welchen Ländern es angeboten wird',
      },
      en: {
        point: 'Under Art. 31 REACH, hazardous substances and mixtures must come with a safety data sheet in the official language of the country; Annex II sets out its structure and content. ECHA explains this in a guidance document.',
        missing: 'how the product is classified and in which countries it is offered',
      },
    },
  },
  {
    id: 'H03', status: 'draft', topics: ['chemical_registration'], countries: 'EU', authority: 'Your Europe (EU)',
    checked: '2026-12-19',
    sources: [
      { label: 'Your Europe, Registering chemicals (REACH)', url: 'https://europa.eu/youreurope/business/product-requirements/chemicals/registering-chemicals-reach' },
    ],
    text: {
      de: {
        point: 'Nach REACH muss ein Stoff bei der ECHA registriert werden, wenn ein Hersteller oder Importeur in der EU ihn in Mengen ab einer Tonne pro Jahr herstellt oder einführt. Wer außerhalb der EU sitzt, kann einen Alleinvertreter in der EU benennen.',
        missing: 'die Jahresmenge und wer in der EU als Importeur auftritt',
      },
      en: {
        point: 'Under REACH, a substance must be registered with ECHA when an EU manufacturer or importer makes or imports it in quantities of one tonne or more per year. Companies outside the EU can appoint an only representative in the EU.',
        missing: 'the annual quantity and who acts as importer in the EU',
      },
    },
  },
  {
    id: 'G04', status: 'draft', topics: ['customs_clearance', 'freight'], countries: ['GB'], authority: 'HMRC (GOV.UK)',
    checked: '2026-12-19',
    sources: [
      { label: 'GOV.UK, Import goods into the UK: step by step', url: 'https://www.gov.uk/import-goods-into-uk' },
      { label: 'GOV.UK, Get UK customs clearance when importing goods', url: 'https://www.gov.uk/import-customs-declaration' },
    ],
    text: {
      de: {
        point: 'Für Waren aus der EU nach Großbritannien ist eine Einfuhranmeldung bei HMRC nötig; viele Unternehmen beauftragen dafür einen Zollvertreter oder die Spedition. GOV.UK führt Schritt für Schritt durch EORI-Nummer, Warennummer, Anmeldung und Zahlung von Zoll und Einfuhrumsatzsteuer.',
        missing: 'wer Einführer ist und welche Lieferbedingung (Incoterm) gilt',
      },
      en: {
        point: 'Goods moving from the EU to Great Britain need an import declaration with HMRC; many businesses use a customs agent or their freight forwarder for this. GOV.UK walks through the EORI number, commodity code, declaration and payment of duty and import VAT step by step.',
        missing: 'who the importer is and which delivery term (Incoterm) applies',
      },
    },
  },
  {
    id: 'G05', status: 'draft', topics: ['customs_clearance'], countries: 'EU', authority: 'European Commission (DG TAXUD)',
    checked: '2026-12-19',
    sources: [
      { label: 'European Commission, Importation', url: 'https://taxation-customs.ec.europa.eu/customs/customs-procedures-import-and-export/importation_en' },
      { label: 'European Commission, Customs declaration', url: 'https://taxation-customs.ec.europa.eu/customs/customs-procedures-import-and-export/customs-operations/customs-declaration_en' },
    ],
    text: {
      de: {
        point: 'Waren aus Drittländern brauchen bei der Einfuhr in die EU eine Zollanmeldung, mit der sie in den freien Verkehr überführt werden; dabei werden Zoll und Einfuhrumsatzsteuer erhoben. Die Europäische Kommission beschreibt den Ablauf nach dem Zollkodex der Union.',
        missing: 'wer im Zielland als Anmelder auftritt und ob die Ware vor der Abfertigung zwischengelagert wird',
      },
      en: {
        point: 'Goods from non-EU countries need a customs declaration to be released for free circulation in the EU; customs duty and import VAT are charged at that point. The European Commission describes the procedure under the Union Customs Code.',
        missing: 'who acts as declarant in the destination country and whether the goods are stored before clearance',
      },
    },
  },
  {
    id: 'D04', status: 'draft', topics: ['data_transfer'], countries: ['US'], authority: 'EDPB (EU)',
    checked: '2026-12-19',
    sources: [
      { label: 'EDPB, Standard contractual clauses', url: 'https://www.edpb.europa.eu/topics/international-transfers-and-international-cooperation/standard-contractual-clauses_en' },
    ],
    text: {
      de: {
        point: 'Personenbezogene Daten dürfen nach Kapitel V DSGVO nur unter bestimmten Garantien in Drittländer übermittelt werden. Für die USA kommt das EU-US Data Privacy Framework in Frage, wenn der Empfänger zertifiziert ist; sonst werden oft die Standardvertragsklauseln der EU genutzt.',
        missing: 'ob der Empfänger zertifiziert ist und welche Rolle er hat (Auftragsverarbeiter oder eigener Verantwortlicher)',
      },
      en: {
        point: 'Under Chapter V GDPR, personal data may only be transferred to third countries with specific safeguards. For the US, the EU-US Data Privacy Framework applies if the recipient is certified; otherwise the EU standard contractual clauses are often used.',
        missing: 'whether the recipient is certified and what role it has (processor or separate controller)',
      },
    },
  },
];
