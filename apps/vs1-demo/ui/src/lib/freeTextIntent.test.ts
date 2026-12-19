import { describe, it, expect } from 'vitest';
import { isUnderstood, profileFromFreeText, readFreeText, wizardPrefill } from './freeTextIntent';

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
    expect(pre.T02).toEqual(['@GB']);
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
    expect(wizardPrefill(i).domainAnswers).toEqual({ G01: ['shipping_freight', 'customs_clearance'] });
    // Zoelle sind eine andere Leistung: Thema ja, Vorbelegung nein.
    const duties = readFreeText('How much customs duty do we pay in the UK?');
    expect(duties.topics).toEqual(['customs_clearance']);
    expect(wizardPrefill(duties).domainAnswers).toEqual({});
  });
});
