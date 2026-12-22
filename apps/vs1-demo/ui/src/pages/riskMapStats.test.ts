import { describe, expect, it } from 'vitest';
import { riskMapStats } from './ResultsRiskMap';

// Fachpruefung 22.12.2026: "Verified Providers ready" wirkte wie bestaetigte
// Verfuegbarkeit, obwohl nur Bereichsfreigaben mit 0/n Leistungen dastanden.
describe('riskMapStats, Anbieter-Kennzahl', () => {
  it('mit bestaetigten Treffern: "matched", kein eigener Schluessel', () => {
    const s = riskMapStats([], 3, 2, 'matched')[3];
    expect(s).toMatchObject({ value: '2', label: 'Verified Providers matched' });
    expect(s.key).toBeUndefined();
  });
  it('nur Bereichsfreigaben: eigener Schluessel stats.3area', () => {
    expect(riskMapStats([], 3, 4, 'area')[3]).toMatchObject({ value: '4', label: 'Verified Providers approved for the area', key: 'stats.3area' });
  });
  it('kein Wort "ready" mehr', () => {
    expect(JSON.stringify(riskMapStats([], 1, 1))).not.toMatch(/ready/i);
  });
});
