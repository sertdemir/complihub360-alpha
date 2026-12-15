import { describe, expect, it } from 'vitest';
import { ANSWERED_NO, statusPartsOf } from './ObligationClusters';
import { riskMapRows } from '../../pages/ResultsRiskMap';

// t() gibt den Schluessel zurueck: geprueft wird, WELCHE Copy erscheint.
const t = (k: string) => k;
const row = (over: Record<string, unknown>) => ({ evidence: 'open', phase: 'current', decides: [], supports: [], ...over }) as Parameters<typeof statusPartsOf>[0];

// Befund der Fachpruefung (14.12.2026): ein ausdrueckliches "Nein" zur
// Verbrauchernutzung darf nicht wie eine fehlende Antwort aussehen.
describe('statusPartsOf · ausdrueckliches Nein', () => {
  it('ein Nein steht als Angabe an der Zeile, ohne offene Frage und ohne naechsten Schritt', () => {
    const p = statusPartsOf(row({ supports: ['physical_goods', 'consumer_use_no'] }), t);
    expect(p.answered).toEqual(['why.fact.consumer_use_no']);
    expect(p.open).toEqual([]);
    expect(p.next).toBeNull();
    expect(p.hints).toEqual([]);
  });
  it('"nicht sicher" nennt die Frage nach der Verbrauchernutzung', () => {
    const p = statusPartsOf(row({ decides: ['consumer_use'] }), t);
    expect(p.open).toEqual(['why.ask.consumer_use']);
    expect(p.answered).toEqual([]);
    expect(p.question).toBe(true);
  });
  it('ein Nein zaehlt nie als Hinweis darauf, dass die Pflicht greift', () => {
    const p = statusPartsOf(row({ evidence: 'likely', supports: ['physical_goods', 'consumer_use_no'] }), t);
    expect(p.answered).toEqual(['why.fact.consumer_use_no']);
    expect(p.hints).toEqual(['why.fact.physical_goods']);
    expect(ANSWERED_NO.has('consumer_use_no')).toBe(true);
  });
});

// ─── Geltungshinweis vor der Aussage (Befund der Fachpruefung, 14.12.2026) ───
describe('riskMapRows · Geltungshinweis einer Lagerzeile', () => {
  const t = ((k: string) => k) as never;
  const check = {
    rule_id: 'uk-commodity-code-stock', rule_version: 8, country: 'UK', phase: 'current', title: 'Commodity codes',
    state: 'likely', priority: 'medium', explanation: 'For Great Britain: check the commodity code.', open: [],
    source: { authority: 'HMRC', provision: 'Guidance', url: 'https://www.gov.uk/', kind: 'official_guidance' },
    notes: [
      { id: 'northern-ireland-too', text: 'Northern Ireland is not assessed yet. What follows covers Great Britain.' },
      { id: 'hs-basis', text: 'Only the first six digits are used worldwide.' },
    ],
    draft: true,
  };
  it('Nordirland steht vor der Aussage zu Grossbritannien, der zweite Hinweis bleibt danach', () => {
    const { clusterRows, storageText } = riskMapRows([], { storage: { locations: [{ country: 'UK', phase: 'current', checks: [check] }] } } as never, t);
    const r = clusterRows.find((x) => x.rowKey?.startsWith('storage:'))!;
    expect(r.storage?.scope).toEqual(['Northern Ireland is not assessed yet. What follows covers Great Britain.']);
    expect(r.storage?.notes).toEqual(['Only the first six digits are used worldwide.']);
    const text = storageText(r);
    expect(text.indexOf('Northern Ireland')).toBeLessThan(text.indexOf('check the commodity code'));
    expect(text.indexOf('check the commodity code')).toBeLessThan(text.indexOf('first six digits'));
  });
});
