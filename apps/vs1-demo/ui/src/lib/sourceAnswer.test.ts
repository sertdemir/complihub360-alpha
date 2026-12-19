import { describe, expect, it } from 'vitest';
import { readFreeText } from './freeTextIntent';
import { findCard, planSource, resolveSource, eyCountryCode, type EyFact } from './sourceAnswer';
import { SOURCE_CARDS } from './sourceCards';

const drafts = { includeDrafts: true };
const plan = (q: string) => planSource(readFreeText(q), drafts);

describe('Quelle fuer die erste Freitext-Antwort', () => {
  it('Tax & VAT: EY-Tabelle zuerst, fuer Anliegen und Land', () => {
    const p = plan('We need a VAT registration in Germany');
    expect(p.kind).toBe('ey');
    if (p.kind !== 'ey') return;
    expect(p.country).toBe('DE');
    expect(p.factKeys).toEqual(['registration_threshold_established', 'registration_threshold_nonestablished']);
  });

  it('UK heisst in der EY-Tabelle UK', () => {
    expect(eyCountryCode('GB')).toBe('UK');
    expect(eyCountryCode('DE')).toBe('DE');
  });

  it('EY-Zeilen in der Reihenfolge der Schluessel, mit Seite', () => {
    const p = plan('VAT returns in Spain');
    const rows: EyFact[] = [
      { fact_key: 'filing_deadline', value_text: 'by the 20th', source_page: 1868 },
      { fact_key: 'return_periods', value_text: 'Quarterly', source_page: 1868 },
    ];
    const o = resolveSource(p, rows);
    expect(o.kind).toBe('ey');
    if (o.kind !== 'ey') return;
    expect(o.facts.map((f) => f.fact_key)).toEqual(['return_periods', 'filing_deadline']);
    expect(o.page).toBe(1868);
    expect(o.steps).toEqual(['ey_match']);
  });

  it('T05: Abmeldung steht nicht im EY-Guide, also HMRC-Karte', () => {
    const p = plan('How do I cancel my VAT registration in the UK?');
    expect(p.kind).toBe('registry');
    if (p.kind !== 'registry') return;
    expect(p.hit.card.id).toBe('T05');
    expect(p.steps).toEqual(['ey_no_fact_for_service', 'registry_match']);
  });

  it('T05 auf Deutsch und Tuerkisch', () => {
    for (const q of ['Ich möchte meine Umsatzsteuer in Großbritannien abmelden', 'İngiltere’deki KDV kaydımı iptal etmek istiyorum']) {
      const p = plan(q);
      expect(p.kind, q).toBe('registry');
      if (p.kind === 'registry') expect(p.hit.card.id, q).toBe('T05');
    }
  });

  it('EY ohne passende Zeile: Rueckfall auf Karte oder Grenze', () => {
    const p = plan('VAT registration in the Netherlands');
    const o = resolveSource(p, []);
    expect(o.kind).toBe('none');
    expect(o.steps).toEqual(['ey_no_rows', 'registry_none']);
  });

  it('Tax & VAT ohne konkretes Anliegen: keine Zahl, Grenze', () => {
    const p = plan('VAT questions for Germany');
    if (p.kind === 'ey') throw new Error('kein EY ohne Leistung');
    expect(p.kind).toBe('none');
  });

  it('Andere Themen: direkt das Behoerdenverzeichnis, Land vor EU-Rueckfall', () => {
    const es = plan('We need to register batteries in Spain');
    expect(es.kind === 'registry' && es.hit.card.id).toBe('E03');
    const it_ = plan('We need to register batteries in Italy');
    expect(it_.kind === 'registry' && it_.hit.card.id).toBe('E03-EU');
    const de = plan('Is it allowed to use "eco-friendly" in our ads in Germany?');
    expect(de.kind === 'registry' && de.hit.card.id).toBe('M03-DE');
  });

  it('Mehrere Laender: die Karte des genau genannten Landes gewinnt', () => {
    const g04 = plan('We ship goods by truck from Germany to the UK and need customs clearance');
    expect(g04.kind === 'registry' && g04.hit.card.id).toBe('G04');
    const d04 = plan('We transfer customer data from Germany to the US');
    expect(d04.kind === 'registry' && d04.hit.card.id).toBe('D04');
  });

  it('Kein Land: keine Quelle', () => {
    expect(plan('We need to register batteries').kind).toBe('none');
  });

  it('Entwuerfe nur in der Testansicht', () => {
    const intent = readFreeText('We need to register batteries in Spain');
    expect(findCard(intent, { includeDrafts: false })).toBeNull();
    expect(planSource(intent, { includeDrafts: false }).kind).toBe('none');
  });

  it('Jede Karte: Status Entwurf, https-Quellen, DE und EN', () => {
    for (const c of SOURCE_CARDS) {
      expect(c.status, c.id).toBe('draft');
      expect(c.sources.length, c.id).toBeGreaterThan(0);
      for (const s of c.sources) expect(s.url.startsWith('https://'), c.id).toBe(true);
      for (const l of ['de', 'en'] as const) {
        expect(c.text[l].point.length, c.id).toBeGreaterThan(40);
        expect(c.text[l].missing.length, c.id).toBeGreaterThan(10);
      }
    }
  });
});
