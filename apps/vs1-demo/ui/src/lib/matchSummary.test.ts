import { describe, expect, it } from 'vitest';
import { matchSummary, isConfirmedProvider } from './matchSummary';

const base = { country: 'DE', country_covered: true, domains_requested: ['tax-vat'], domains_matched: ['tax-vat'], markets_requested: ['DE'], markets_covered: ['DE'] };
const svc = (markets: string[]) => ({ match_basis: { ...base, items: [{ kind: 'service' as const, area: 'tax-vat', card: 'T01', option: 'tax_registration', markets }], unverified: [] } });
const area = { match_basis: { ...base, items: [{ kind: 'area' as const, area: 'tax-vat', markets: ['DE'] }], unverified: [] } };
const unver = { match_basis: { ...base, items: [{ kind: 'area' as const, area: 'tax-vat', markets: ['DE'] }], unverified: [{ area: 'tax-vat', card: 'T01', option: 'review_and_advice' }] } };

describe('matchSummary', () => {
  it('zaehlt nur Anbieter mit bestaetigter Leistung als Treffer', () => {
    expect(matchSummary([svc(['DE']), svc([]), svc([])])).toEqual({ state: 'confirmed', confirmed: 1, full: 1, partial: 0, options: 2 });
  });
  it('ohne bestaetigte Leistung gibt es keinen Treffer, nur Optionen', () => {
    expect(matchSummary([svc([]), svc([])])).toEqual({ state: 'none', confirmed: 0, full: 0, partial: 0, options: 2 });
  });
  it('nur nicht einzeln pruefbare Leistungen: eigener Zustand, kein Treffer', () => {
    expect(matchSummary([unver, unver])).toEqual({ state: 'unchecked', confirmed: 0, full: 0, partial: 0, options: 2 });
  });
  it('keine Leistung genannt: zuerst den Bedarf klaeren', () => {
    expect(matchSummary([area, area])).toEqual({ state: 'open', confirmed: 0, full: 0, partial: 0, options: 2 });
  });
  it('aeltere Antworten ohne Aufschluesselung zaehlen wie bisher', () => {
    expect(matchSummary([{ match_basis: undefined }, { match_basis: undefined }])).toEqual({ state: 'legacy', confirmed: 2, full: 2, partial: 0, options: 0 });
  });
  it('Teiltreffer: in einem von zwei Laendern bestaetigt', () => {
    const two = (markets: string[]) => ({ match_basis: { ...base, markets_requested: ['DE', 'FR'], items: [{ kind: 'service' as const, area: 'tax-vat', card: 'T01', option: 'tax_registration', markets }], unverified: [] } });
    expect(matchSummary([two(['DE', 'FR']), two(['DE']), two(['FR']), two([])])).toEqual({ state: 'confirmed', confirmed: 3, full: 1, partial: 2, options: 1 });
    expect(matchSummary([two(['DE']), two([])])).toEqual({ state: 'confirmed', confirmed: 1, full: 0, partial: 1, options: 1 });
  });
  it('eine ungepruefte genannte Leistung macht aus dem Treffer keinen vollstaendigen', () => {
    const mixed = { match_basis: { ...base, items: [{ kind: 'service' as const, area: 'tax-vat', card: 'T01', option: 'tax_registration', markets: ['DE'] }], unverified: [{ area: 'tax-vat', card: 'T01', option: 'review_and_advice' }] } };
    expect(matchSummary([mixed])).toEqual({ state: 'confirmed', confirmed: 1, full: 0, partial: 1, options: 0 });
  });
  it('das Feld des Servers geht vor die eigene Ableitung', () => {
    expect(isConfirmedProvider({ ...svc(['DE']).match_basis, confirmed: false })).toBe(false);
  });
});
