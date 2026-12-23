import { describe, it, expect } from 'vitest';
import { isUnderstood, profileFromFreeText, readFreeText, wizardPrefill, linkedAreas } from './freeTextIntent';

// Auftrag der Fachpruefung, 18.12.2026: nur sicher Erkanntes, nur in Felder,
// die es schon gibt; ein Land wird nie Sitz oder Absatzmarkt.
describe('Freitext lesen', () => {
  it('Beispiel der Fachpruefung: Niederlande, VAT returns, Anbieterwechsel', () => {
    const i = readFreeText('Our accountant stopped doing our Dutch VAT returns. Can someone take over?');
    expect(i).toMatchObject({ area: 'tax-vat', countries: ['NL'], context: ['changing_providers'] });
    expect(i.service?.key).toBe('vat_returns');
    expect(isUnderstood(i)).toBe(true);
  });

  it('Vorbelegung: Leistung und Land der Unterstuetzung, nie Markt oder Sitz', () => {
    const p = profileFromFreeText(readFreeText('Dutch VAT returns, please take over'));
    expect(p.markets).toEqual([]);
    expect(p.country).toBe('');
    expect(p.categories).toEqual(['tax-vat']);
    expect(p.details?.domainAnswers).toEqual({ T01: ['returns_and_ongoing_support'], T03: ['vat_gst'], T02: ['@NL'] });
    expect(p.details?.establishment).toBeUndefined();
  });

  it('Anbieterwechsel bleibt Kontext und wird nicht vorbelegt', () => {
    const pre = wizardPrefill(readFreeText('Can someone take over our VAT returns?'));
    expect(JSON.stringify(pre)).not.toContain('changing');
  });

  it('ohne Art der Hilfe wird nichts geraten: "sales tax" belegt keine Felder vor', () => {
    const i = readFreeText('US sales tax question');
    expect(i.service?.key).toBe('sales_tax');
    expect(i.countries).toEqual(['US']);
    expect(wizardPrefill(i).domainAnswers).toEqual({});
  });

  it('"us" als Woertchen ist kein Land, "UK" schon', () => {
    expect(readFreeText('Can you help us with VAT?').countries).toEqual([]);
    expect(readFreeText('VAT returns in the UK').countries).toEqual(['GB']);
  });

  it('unklare Eingabe: nichts erkannt, nichts vorbelegt', () => {
    const i = readFreeText('Wie fange ich an?');
    expect(isUnderstood(i)).toBe(false);
    expect(profileFromFreeText(i).details).toBeUndefined();
    expect(profileFromFreeText(i).categories).toEqual([]);
  });

  it('nur Bereich erkannt: Bereich vorgeschlagen, keine Leistung', () => {
    const i = readFreeText('Brauche ich eine Cookie-Einwilligung?');
    expect(i.area).toBe('data-privacy');
    expect(i.service).toBeNull();
    expect(wizardPrefill(i)).toEqual({ categories: ['data-privacy'], domainAnswers: {} });
  });

  // Fachpruefung 19.12.2026, Freitext-Tests T05, E03, M03, H01, H03, H02, G04/G05.
  // Die Saetze sind sinngemaess nachgebaut; massgeblich ist die Handlung.
  it('T05: Abmeldung der VAT-Nummer waehlt "Update or close" statt "Tax registration"', () => {
    const i = readFreeText('I’m closing my shop in the UK. How do I cancel my VAT number?');
    expect(i.service?.key).toBe('vat_close');
    expect(i.countries).toEqual(['GB']);
    const pre = wizardPrefill(i).domainAnswers;
    expect(pre.T01).toEqual(['update_or_close_a_registration']);
    expect(pre.T08).toEqual(['close_a_registration']);
    expect(pre.T02).toEqual(['@UK']);
    expect(JSON.stringify(pre)).not.toContain('tax_registration');
  });

  it('"closing my shop" ohne Steuerwort ist keine Abmeldung', () => {
    expect(readFreeText('I am closing my shop in the UK').service).toBeNull();
  });

  it('Zuordnung nach Handlung, nicht nach einzelnen Woertern', () => {
    expect(readFreeText('Do I need to register the batteries in our speakers in Spain?').area).toBe('product-packaging');
    expect(readFreeText('Can we call our packaging eco-friendly in a German ad?').area).toBe('marketing-seo');
    expect(readFreeText('We import cleaning products to Türkiye. Who prepares the safety data sheet?').area).toBe('environment');
    expect(readFreeText('Please check the REACH registration for a chemical we import into France').area).toBe('environment');
    // Gegenstand allein entscheidet nicht: Batterien ohne Registrierung bleiben bei der Stichwortliste.
    expect(readFreeText('battery recycling rules').topics).toEqual([]);
    // "reach" als Verb ist keine Verordnung.
    expect(readFreeText('How do we reach customers with our newsletter?').topics).toEqual([]);
  });

  it('H02: Thema und Land stehen in der Antwort, ohne Vorbelegung', () => {
    const i = readFreeText('Are there environmental restrictions on ingredients in our pet food supplement in Germany?');
    expect(i.area).toBe('environment');
    expect(i.topics).toEqual(['substance_restrictions']);
    expect(i.countries).toEqual(['DE']);
    expect(wizardPrefill(i).domainAnswers).toEqual({});
  });

  it('G04/G05: Fracht und Zoll, beide als Vorschlag nur bei klarer Leistung', () => {
    const i = readFreeText('We need freight and customs clearance for machines from Germany to the UK');
    expect(i.area).toBe('logistics-customs');
    expect(i.topics).toEqual(['freight', 'customs_clearance']);
    expect(wizardPrefill(i).domainAnswers).toEqual({ G01: ['shipping_freight', 'customs_clearance'], G04: ['freight'], G02_freight: ['@DE>UK'] });
    // Zoelle sind eine andere Leistung: Thema ja, Vorbelegung nein.
    const duties = readFreeText('How much customs duty do we pay in the UK?');
    expect(duties.topics).toEqual(['customs_clearance']);
    expect(wizardPrefill(duties).domainAnswers).toEqual({});
  });
});

// Nachtest der Fachpruefung auf 3cf6c68f in vier Sprachen (19.12.2026):
// gleiche Absicht, gleicher Einstieg. Saetze sinngemaess nachgebaut.
describe('Freitext in vier Sprachen', () => {
  const area = (q: string) => readFreeText(q).area;

  it('T05 DE: Abmeldung der britischen USt-ID, auch mit getrenntem "melde ... ab"', () => {
    const i = readFreeText('Ich schließe meinen Laden in Großbritannien. Wie melde ich meine britische Umsatzsteuer-Identifikationsnummer ab?');
    expect(i.service?.key).toBe('vat_close');
    expect(i.countries).toEqual(['GB']);
    expect(readFreeText('Wie melde ich meine Umsatzsteuer-ID ab?').service?.key).toBe('vat_close');
    expect(readFreeText('Ich melde mich für die Umsatzsteuer an und ab Januar verkaufe ich in Spanien.').service?.key).not.toBe('vat_close');
    expect(readFreeText('Schließlich brauche ich eine Umsatzsteuer-ID.').service?.key).toBe('vat_registration');
  });

  it('Tuerkisch: Laender mit "İ" werden erkannt (T03 Italien, T04 Spanien)', () => {
    expect(readFreeText("İtalya'da KDV beyannamesi için destek arıyoruz").countries).toContain('IT');
    expect(readFreeText("Almanya'dan İspanya'ya satış yapıyoruz, KDV kaydı gerekiyor mu?").countries).toEqual(expect.arrayContaining(['DE', 'ES']));
    expect(readFreeText("İngiltere'deki KDV numaramı nasıl iptal ederim?").countries).toEqual(['GB']);
  });

  it('H01: Sicherheitsunterlagen fuer Reinigungsmittel in Alltagssprache, alle Sprachen', () => {
    for (const q of [
      'Can someone prepare the documents that explain how to handle our cleaning products safely in Türkiye?',
      'Kann jemand die Unterlagen erstellen, in denen steht, wie man unsere Reinigungsmittel sicher handhabt?',
      '¿Alguien puede preparar los documentos sobre cómo manipular de forma segura nuestros productos de limpieza en Turquía?',
      "Türkiye'de temizlik ürünlerimizin güvenli kullanımını anlatan belgeleri kim hazırlayabilir?",
    ]) expect([q, area(q)]).toEqual([q, 'environment']);
  });

  it('D04: Kundendaten in die USA uebermitteln ist Datenschutz, auch mit Vertrag', () => {
    for (const q of [
      'We transfer customer data from Germany to the US. Can someone review the contract?',
      'Wir übermitteln Kundendaten von Deutschland in die USA. Kann jemand den Vertrag prüfen?',
      'Transferimos datos de clientes de Alemania a Estados Unidos. ¿Alguien puede revisar el contrato?',
      "Şirketimiz müşteri verilerini Almanya'dan ABD'ye aktarıyor. Sözleşmeyi biri inceleyebilir mi?",
    ]) expect([q, area(q)]).toEqual([q, 'data-privacy']);
  });

  it('E03/E04: Batterie- und Elektrogeraete-Registrierung auf Spanisch und Tuerkisch', () => {
    expect(readFreeText('Tenemos que registrar las baterías de nuestros altavoces en España').topics).toEqual(['battery_registration']);
    expect(readFreeText("İspanya'da hoparlörlerimizdeki pilleri kaydettirmemiz gerekiyor").topics).toEqual(['battery_registration']);
    expect(readFreeText('Necesitamos inscribirnos en el registro RAEE para aparatos electrónicos en Francia').topics).toEqual(['weee_registration']);
    expect(readFreeText('Wir müssen unsere Elektrogeräte in Deutschland anmelden').topics).toEqual(['weee_registration']);
    expect(readFreeText("Fransa'da elektronik ürünlerimiz için AEEE kaydı yaptırmamız gerekiyor").topics).toEqual(['weee_registration']);
  });

  it('G04/G05: Fracht und Zoll beide erkannt, beide als Vorschlag, kein "Customs duty"', () => {
    for (const q of [
      'We need to send two pallets by truck from Germany to the UK and need the import documents.',
      'Wir schicken zwei Paletten per Lkw von Deutschland nach Großbritannien und brauchen die Einfuhrpapiere.',
      'Enviamos dos palets en camión de Alemania al Reino Unido y necesitamos los documentos de importación.',
      "Almanya'dan İngiltere'ye kamyonla iki palet gönderiyoruz ve ithalat belgelerine ihtiyacımız var.",
    ]) {
      const i = readFreeText(q);
      expect([q, i.area, i.topics]).toEqual([q, 'logistics-customs', ['freight', 'customs_clearance']]);
      expect(i.topicAnswers?.G01).toEqual(['shipping_freight', 'customs_clearance']);
    }
    const g05 = readFreeText('Goods from the US go to our warehouse in France. We need customs clearance and delivery.');
    expect(g05.topics).toEqual(['freight', 'customs_clearance']);
    expect(readFreeText('VAT on deliveries to Spain').area).toBe('tax-vat');
  });

  it('"View area" widerspricht dem Hauptbutton nicht', () => {
    const e03 = 'We need to register the batteries in our speakers in Spain';
    expect(linkedAreas(e03, readFreeText(e03))).toEqual(['product-packaging']);
    const m03 = 'Can you check the environmental claim on recyclable packaging in our German ad?';
    expect(linkedAreas(m03, readFreeText(m03))).toEqual(['marketing-seo']);
    const h03 = 'Check REACH registration for a chemical we import into France';
    expect(linkedAreas(h03, readFreeText(h03))).toEqual(['environment']);
  });

  it('Product Compliance und Gruendung: gezielter Einstieg statt allgemein', () => {
    expect(area('Can you check the labels on our cosmetics for the US?')).toBe('product-compliance');
    expect(area('Wir brauchen eine Konformitätserklärung für unser Spielzeug.')).toBe('product-compliance');
    expect(area('Necesito revisar la etiqueta de un complemento alimenticio en Francia')).toBe('product-compliance');
    expect(area('We want to set up a company in the Netherlands')).toBe('corporate-structure');
    expect(area('Wir möchten in Spanien eine Firma gründen')).toBe('corporate-structure');
    expect(area('Queremos constituir una sociedad en Italia')).toBe('corporate-structure');
  });
});

describe('Nachtest 20.12.2026: Routing', () => {
  it('R04: keine Laender aus der Sprache eines Dokuments', () => {
    for (const q of [
      'We sell cosmetics in Italy and the label is in English. What must be on it?',
      'Wir verkaufen Kosmetik in Italien, das Etikett ist auf Englisch. Was muss drauf?',
      'Vendemos cosméticos en Italia y la etiqueta está en inglés.',
      'İtalya’da kozmetik satıyoruz, etiket İngilizce.',
      'Do we need an English label for Italy?',
    ]) expect(readFreeText(q).countries, q).toEqual(['IT']);
    expect(readFreeText('We sell to England and Germany').countries.sort()).toEqual(['DE', 'GB']);
    expect(readFreeText('İngiltere’deki KDV kaydı').countries).toEqual(['GB']);
  });

  it('D04: Zweck vor Wörtern wie Vertrag oder Unternehmen', () => {
    for (const q of [
      'We want to share customer data from Germany with a US software company. What agreement do we need?',
      'Wir wollen Kundendaten aus Deutschland an ein US-Softwareunternehmen schicken. Welchen Vertrag brauchen wir?',
      'Queremos compartir datos de clientes de Alemania con una empresa de software de EE. UU. ¿Qué contrato necesitamos?',
      'Almanya’daki müşteri verilerini ABD’li bir yazılım şirketine iletmek istiyoruz. Hangi sözleşme gerekiyor?',
    ]) expect(readFreeText(q).area, q).toBe('data-privacy');
    expect(readFreeText('We send our packaging data to LUCID in Germany').area).not.toBe('data-privacy');
  });

  it('G04/G05: beide Leistungen als Vorschlag', () => {
    const both = (q: string) => expect(readFreeText(q).topicAnswers?.G01?.sort(), q).toEqual(['customs_clearance', 'shipping_freight']);
    both('Necesitamos transportar dos palets en camión de Alemania al Reino Unido y hacer los trámites aduaneros.');
    both('Wir brauchen die Verzollung der Ware aus den USA und den Transport ins Lager in Frankreich.');
    both('ABD’den gelen malların gümrük işlemlerini ve Fransa’daki depomuza teslimatını yapacak biri lazım.');
  });

  it('E04 auf Deutsch', () => {
    expect(readFreeText('Wir müssen unsere Elektrogeräte in Italien eintragen lassen.').topics).toContain('weee_registration');
  });

  it('Gründung und Product Compliance auf Englisch', () => {
    expect(readFreeText('We need a registered agent for our LLC in Delaware').area).toBe('corporate-structure');
    expect(readFreeText('Who can file the annual report for our company in the Netherlands?').area).toBe('corporate-structure');
    expect(readFreeText('We need a responsible person in the EU for our products').area).toBe('product-compliance');
  });

  describe('Fachpruefung 20.12.2026, Nachtest 521346fa', () => {
    it('USt-Registrierung in Beugung (DE/ES)', () => {
      expect(readFreeText('Mein Unternehmen ist nicht in Spanien ansässig. Wann muss ich mich in Spanien für die Umsatzsteuer registrieren?').service?.key).toBe('vat_registration');
      expect(readFreeText('Mi empresa no está establecida en España. ¿Cuándo debo registrarme a efectos del IVA en España?').service?.key).toBe('vat_registration');
      expect(readFreeText('When do I file VAT returns in Spain?').service?.key).toBe('vat_returns');
      expect(readFreeText('Wann muss ich die Umsatzsteuer in Spanien anmelden?').service?.key).not.toBe('vat_registration');
    });
    it('Sales Tax auf ES/TR, Bundesstaat setzt die USA', () => {
      const es = readFreeText('¿Cuál es el umbral del impuesto sobre las ventas en Florida?');
      expect(es.service?.key).toBe('sales_tax');
      expect(es.countries).toEqual(['US']);
      expect(readFreeText("ABD'de satış vergisi eşiği nedir?").service?.key).toBe('sales_tax');
      expect(readFreeText("Florida'da satış vergisi eşiği nedir?").countries).toEqual(['US']);
    });
    it('D04: customer details sind personenbezogen; Verpackungsdaten an LUCID nicht', () => {
      expect(readFreeText('We send customer details from Germany to a US software company. Can someone check the agreement?').area).toBe('data-privacy');
      const tr = readFreeText("Almanya'da ambalaj verilerini LUCID'e göndermem için biri yardımcı olabilir mi?");
      expect(tr.topics).not.toContain('data_transfer');
      expect(tr.area).toBe('product-packaging');
    });
    it('G04 DE: Einfuhrverzollung + ausgeschriebenes UK, kein Anbieterwechsel', () => {
      const i = readFreeText('Wer kann den Transport und die Einfuhrverzollung ins Vereinigte Königreich übernehmen?');
      expect(i.topics).toEqual(expect.arrayContaining(['freight', 'customs_clearance']));
      expect(i.countries).toContain('GB');
      expect(i.context).toEqual([]);
      expect(readFreeText('Unser bisheriger Dienstleister macht das nicht mehr, wer kann die Verzollung übernehmen?').context).toEqual(['changing_providers']);
    });
    it('G05 ES: EE. UU. ist die USA; T05 DE mit Vereinigtem Königreich', () => {
      expect(readFreeText('Importamos mercancía desde EE. UU. y necesitamos flete y trámites aduaneros.').countries).toContain('US');
      const t05 = readFreeText('Wie melde ich unsere Umsatzsteuer-Registrierung im Vereinigten Königreich ab?');
      expect(t05.service?.key).toBe('vat_close');
      expect(t05.countries).toEqual(['GB']);
    });
    it('E04/R04/C03/R03 DE und EN', () => {
      expect(readFreeText('Wir müssen in Italien Elektrogeräte anzumelden.').topics).toContain('weee_registration');
      expect(readFreeText('Wer prüft unser Lebensmitteletikett für Italien?').area).toBe('product-compliance');
      expect(readFreeText('Who can handle the yearly filing for our company in Germany?').area).toBe('corporate-structure');
      expect(readFreeText('We need help with the safety paperwork for our product in France.').area).toBe('product-compliance');
    });
  });
});

describe('Fachpruefung 21.12.2026, Nachtest 41dfc49a', () => {
  it('H02: Zutat im Produkt ist Product Compliance, in allen vier Sprachen', () => {
    for (const q of [
      'Can I use this ingredient in a pet supplement I sell in Germany?',
      'Are the ingredients in our pet supplements allowed?',
      'Darf ich diesen Inhaltsstoff in einem Nahrungsergänzungsmittel für Haustiere verwenden, das ich in Deutschland verkaufe?',
      '¿Puedo usar este ingrediente en un suplemento para mascotas que vendo en Alemania?',
      'Almanya’da sattığım evcil hayvan takviyesinde bu içeriği kullanabilir miyim?',
    ]) {
      const i = readFreeText(q);
      expect(i.area, q).toBe('product-compliance');
      expect(i.topics, q).toEqual(['product_ingredients']);
    }
    expect(readFreeText('Can I use this ingredient in a pet supplement I sell in Germany?').countries).toEqual(['DE']);
  });
  it('H02: ausdruecklich umweltbezogen bleibt Environmental', () => {
    expect(readFreeText('Are the ingredients in our pet supplements restricted under environmental law?').area).toBe('environment');
    expect(readFreeText('Is this substance restricted?').topics).toEqual(['substance_restrictions']);
  });
  it('H02: keine Leistung und keine Vorbelegung, nur der Bereich', () => {
    const i = readFreeText('Are the ingredients in our pet supplements allowed?');
    expect(i.service).toBeNull();
    expect(i.topicAnswers).toEqual({});
  });
  it('D04 ES: "datos de nuestros clientes" an eine Firma in den USA ist Datenschutz', () => {
    const i = readFreeText('¿Podemos enviar los datos de nuestros clientes a una empresa en Estados Unidos?');
    expect(i.area).toBe('data-privacy');
    expect(i.topics).toEqual(['data_transfer']);
    expect(i.countries).toEqual(['US']);
    expect(readFreeText('¿Podemos transferir datos personales de clientes a Estados Unidos?').area).toBe('data-privacy');
  });
  it('D04: Verpackungsdaten an LUCID bleiben EPR', () => {
    expect(readFreeText('¿Debo enviar los datos de envases a LUCID?').area).toBe('product-packaging');
    expect(readFreeText("ambalaj verilerini LUCID'e göndermem gerekiyor mu?").area).toBe('product-packaging');
  });
});

describe('Fachpruefung 21.12.2026, Nachtest 49f1b723', () => {
  it('D04 DE: personenbezogene Kundendaten in die USA uebermitteln ist Datenuebermittlung', () => {
    const i = readFreeText('Dürfen wir personenbezogene Kundendaten an ein Unternehmen in den USA übermitteln?');
    expect(i.area).toBe('data-privacy');
    expect(i.topics).toEqual(['data_transfer']);
    expect(i.countries).toEqual(['US']);
  });
  it('D04 TR: natuerliche Formulierung mit Kundeninformationen', () => {
    const i = readFreeText('Almanya’daki müşterilerimizin bilgilerini ABD’deki bir yazılım şirketine gönderiyoruz. Sözleşmeyi biri kontrol edebilir mi?');
    expect(i.area).toBe('data-privacy');
    expect(i.topics).toEqual(['data_transfer']);
    expect(i.countries).toEqual(expect.arrayContaining(['DE', 'US']));
  });
  it('R03: Sicherheitsunterlagen sind Product Compliance, ohne Logistik, in vier Sprachen', () => {
    for (const q of [
      'We need help with the safety paperwork for our chargers in France.',
      'Wir brauchen Hilfe mit den Sicherheitsunterlagen für unsere Ladegeräte in Frankreich.',
      'Importamos cargadores y necesitamos la documentación de seguridad para venderlos en Francia.',
      '¿Quién puede preparar los documentos de seguridad de nuestros cargadores para Francia?',
      'Fransa’da sattığımız şarj cihazları için güvenlik belgelerine yardım lazım.',
    ]) {
      const i = readFreeText(q);
      expect(i.area, q).toBe('product-compliance');
      expect(i.topics, q).toEqual(['product_safety_docs']);
      expect(linkedAreas(q, i), q).toEqual(['product-compliance']);
    }
  });
  it('R03: Sozialversicherung und Datensicherheit sind keine Produktunterlagen', () => {
    expect(readFreeText('Necesitamos los documentos de la seguridad social en España.').topics).not.toContain('product_safety_docs');
    expect(readFreeText('We need data security documentation for our app.').topics).not.toContain('product_safety_docs');
  });
  it('G05: Herkunft und Ziel getrennt, in vier Sprachen', () => {
    for (const q of [
      'Goods from the US go to our warehouse in France. We need customs clearance and delivery.',
      'Wir brauchen die Verzollung der Ware aus den USA und den Transport ins Lager in Frankreich.',
      'Importamos mercancía desde EE. UU. a Francia y necesitamos flete y trámites aduaneros.',
      'ABD’den gelen malların gümrük işlemlerini ve Fransa’daki depomuza teslimatını yapacak biri lazım.',
    ]) {
      expect(readFreeText(q).countryRoles, q).toEqual({ US: 'origin', FR: 'destination' });
    }
  });
  it('G05: ohne Marker keine Rolle, und nie zwei Herkunftslaender', () => {
    expect(readFreeText('We need help with the safety paperwork for our product in France.').countryRoles).toBeUndefined();
    expect(readFreeText('Goods from the US and from Germany need customs clearance.').countryRoles).toBeUndefined();
  });
});

// Nachtest der Fachpruefung auf 78a20dc3 (22.12.2026).
describe('Fachpruefung 22.12.2026, Nachtest 78a20dc3', () => {
  it('G05 DE: Zollabfertigung als Wort wird wie in EN/ES/TR vorbelegt', () => {
    for (const q of [
      'Wir brauchen Fracht und Zollabfertigung für Ware aus den USA nach Frankreich.',
      'Wir brauchen Fracht und Zollabwicklung für Ware aus den USA nach Frankreich.',
    ]) {
      expect(readFreeText(q).topicAnswers?.G01?.sort(), q).toEqual(['customs_clearance', 'shipping_freight']);
    }
  });

  it('G05: Strecke aus Abgang und Ziel, in allen vier Sprachen, als UK-Code des Wizards', () => {
    for (const q of [
      'We need freight from the US to France and customs clearance.',
      'Wir brauchen Fracht aus den USA nach Frankreich und die Zollabfertigung.',
      'Necesitamos flete desde EE. UU. a Francia y despacho de aduanas.',
      "ABD'den Fransa'ya navlun ve gümrükleme hizmeti lazım.",
    ]) {
      const a = readFreeText(q).topicAnswers ?? {};
      expect([q, a.G04, a.G02_freight]).toEqual([q, ['freight'], ['@US>FR']]);
    }
    const uk = readFreeText('We need freight from Germany to the UK and customs clearance.').topicAnswers ?? {};
    expect(uk.G02_freight).toEqual(['@DE>UK']);
  });

  it('G05: ohne ausdrueckliche Fracht kein G04, die Strecke steht fuer Paket und Fracht bereit', () => {
    const a = readFreeText('Goods from the US go to our warehouse in France. We need customs clearance and delivery.').topicAnswers ?? {};
    expect(a.G04).toBeUndefined();
    expect(a.G02_freight).toEqual(['@US>FR']);
    expect(a.G02_parcel).toEqual(['@US>FR']);
  });

  it('G05: Land der Zollvertretung nur aus der Vertretung selbst, nie aus dem Ziel abgeleitet', () => {
    for (const q of [
      'Freight from the US to France, and we need a customs representative in France.',
      'Fracht aus den USA nach Frankreich und eine Zollvertretung in Frankreich.',
      'Flete desde EE. UU. a Francia y un representante aduanero en Francia.',
      "ABD'den Fransa'ya navlun ve Fransa'da gümrük temsilcisi lazım.",
    ]) {
      const a = readFreeText(q).topicAnswers ?? {};
      expect([q, a.GX_clearance, a.GL_customs_representation]).toEqual([q, ['customs_representation'], ['@FR']]);
    }
    // Nur Abfertigung, keine Vertretung genannt: kein Land fuer die Vertretung.
    const only = readFreeText('Freight from the US to France and customs clearance.').topicAnswers ?? {};
    expect(only.GX_clearance).toBeUndefined();
    expect(only.GL_customs_representation).toBeUndefined();
  });

  it('G05 ES: "EE. UU." als Herkunft in Alltagssprache', () => {
    for (const q of [
      'La mercancía viene de EE. UU. y va a nuestro almacén en Francia.',
      'Importamos de EE. UU. a Francia y necesitamos flete.',
      'Traemos productos de EE. UU. a Francia, necesitamos flete y aduanas.',
    ]) {
      const r = readFreeText(q).countryRoles ?? {};
      expect([q, r.US, r.FR]).toEqual([q, 'origin', 'destination']);
    }
    // "de" allein ohne Ziel ist keine Herkunft.
    expect(readFreeText('¿Cuál es el IVA de Francia?').countryRoles).toBeUndefined();
  });

  it('D04 DE: Kundendaten in den USA speichern oder darauf zugreifen ist Datenuebermittlung', () => {
    for (const q of [
      'Unsere Kundendaten sollen auf Servern in den USA gespeichert werden.',
      'Darf unser Dienstleister in den USA auf unsere Kundendaten zugreifen?',
      'Wir wollen Kundendaten an einen Partner in den USA geben.',
    ]) {
      const i = readFreeText(q);
      expect([q, i.area, i.topics]).toEqual([q, 'data-privacy', ['data_transfer']]);
    }
    // Ohne Land keine Uebermittlung.
    expect(readFreeText('Wo speichern wir unsere Kundendaten am besten?').topics).not.toContain('data_transfer');
  });
});

describe('Fachpruefung 22.12.2026, Nachtest c3f06f26', () => {
  it('G05 ES/TR: eindeutige Frachtwendungen belegen die Frachtart vor', () => {
    for (const q of [
      'Necesito transporte de mercancías y despacho de aduanas desde Estados Unidos hasta Francia. Necesito un agente de aduanas en Francia.',
      'ABD’den Fransa’ya yük taşımacılığı ve gümrükleme için yardıma ihtiyacım var. Fransa’da bir gümrük müşaviri arıyorum.',
      'Necesitamos transporte de carga de EE. UU. a Francia, despacho de aduanas y un representante aduanero en Francia.',
    ]) {
      const r = readFreeText(q);
      expect(r.topicAnswers?.G04, q).toEqual(['freight']);
      expect(r.topicAnswers?.G02_freight, q).toEqual(['@US>FR']);
      expect(r.topicAnswers?.G02_parcel, q).toBeUndefined();
      expect(r.topicAnswers?.GL_customs_representation, q).toEqual(['@FR']);
    }
  });

  it('R03: Sicherheitsunterlagen plus ausdrueckliche Einfuhrzollanmeldung ergeben beide Bereiche', () => {
    for (const q of [
      'I’m bringing phone chargers into Germany. Who can check the safety paperwork before we sell them? I also need help filing the import customs declaration in Germany.',
      'Ich importiere Handy-Ladegeräte nach Deutschland. Wer kann die Sicherheitsunterlagen vor dem Verkauf prüfen? Ich brauche auch Hilfe bei der Einfuhrzollanmeldung in Deutschland.',
      'Voy a importar cargadores de teléfono a Alemania. ¿Quién puede revisar la documentación de seguridad del producto antes de que los vendamos? También necesito ayuda para presentar la declaración aduanera de importación en Alemania.',
      'Almanya’ya telefon şarj aletleri ithal ediyoruz. Satmadan önce ürün güvenliği belgelerini kim kontrol edebilir? Almanya’da ithalat gümrük beyannamesi vermek için de yardıma ihtiyacım var.',
    ]) {
      const r = readFreeText(q);
      expect(r.area, q).toBe('product-compliance');
      expect(r.extraAreas, q).toEqual(['logistics-customs']);
      expect(r.topics, q).toEqual(['product_safety_docs', 'customs_clearance']);
      expect(wizardPrefill(r).categories, q).toEqual(['product-compliance', 'logistics-customs']);
      expect(wizardPrefill(r).domainAnswers.G01, q).toEqual(['customs_clearance']);
    }
  });

  it('R03: die blosse Einfuhr loest keinen Zollbedarf aus', () => {
    for (const q of [
      'I’m bringing phone chargers into Germany. Who can check the safety paperwork before we sell them?',
      'Ich importiere Handy-Ladegeräte nach Deutschland. Wer kann die Sicherheitsunterlagen vor dem Verkauf prüfen?',
      'Voy a importar cargadores de teléfono a Alemania. ¿Quién puede revisar la documentación de seguridad del producto antes de que los vendamos?',
      'Almanya’ya telefon şarj aletleri ithal ediyoruz. Satmadan önce ürün güvenliği belgelerini kim kontrol edebilir?',
    ]) {
      const r = readFreeText(q);
      expect(r.area, q).toBe('product-compliance');
      expect(r.extraAreas, q).toBeUndefined();
      expect(r.topics, q).toEqual(['product_safety_docs']);
      expect(wizardPrefill(r).categories, q).toEqual(['product-compliance']);
    }
  });
});

describe('DAT04: Zielland der Uebermittlung (Fachpruefung 22.12.2026)', () => {
  it.each([
    'Wir möchten Kundendaten in den USA speichern. Wer kann uns dabei helfen?',
    'We want to store customer data in the US. Who can help us?',
  ])('"%s" belegt nur das Zielland vor, nie das Land der Unterstuetzung', (q) => {
    const i = readFreeText(q);
    expect(i.area).toBe('data-privacy');
    expect(i.topicAnswers?.DX_transfer).toEqual(['@US']);
    expect(i.topicAnswers?.D04).toBeUndefined();
  });
});
