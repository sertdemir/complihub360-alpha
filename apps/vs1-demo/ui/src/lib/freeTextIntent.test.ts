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
});
