import { describe, it, expect } from 'vitest';
import { DE_VAT_LOCAL_STOCK, STORAGE_RULES, validateStorageRule, evaluateStorageRule, storageInputId, type StorageRule, type StorageRuleAnswers } from '../storage-rules';
import { assessmentOf, storageQuestionsFor } from '../evidence';

// ─── Lagerregeln (Folgeauftrag Lagerung v1.3) ────────────────────────────────
// Die Regel unten ist ERFUNDEN und steht nur in diesem Test. Sie prueft die
// Mechanik, keine Rechtslage: Titel, Bedingungen und Quelle sind Platzhalter.
const TEST_RULE: StorageRule = {
  id: 'test-storage-check',
  version: 1,
  jurisdiction: 'DE',
  applies_to: { phases: ['current', 'planned'], conditions: [{ fact: 'offering', includes: 'physical' }] },
  required_inputs: [{
    key: 'storage_type',
    question_en: 'TEST: who operates the storage location?',
    options: [{ value: 'own', label_en: 'TEST own' }, { value: 'third-party', label_en: 'TEST third party' }],
  }],
  exceptions: [
    { id: 'established', when: [{ fact: 'established_in_jurisdiction', is: 'yes' }], effect: 'no_check', text_en: 'TEST: not for businesses established here.' },
  ],
  applies_when: [{ fact: 'customers', in: ['consumers', 'both'] }],
  result: { area: 'tax-vat', title_en: 'TEST storage check', explanation_en: 'TEST explanation.', priority: 'high' },
  source: { authority: 'TEST authority', title: 'TEST source', url: 'https://example.invalid/test', provision: 'TEST provision', kind: 'statute', legal_status_as_of: '2026-01-01', last_checked: '2026-11-22' },
  review: { status: 'released', reviewer: 'TEST reviewer', reviewed_on: '2026-11-22' },
};

const answers = (over: Partial<StorageRuleAnswers> = {}): StorageRuleAnswers => ({
  offering: ['physical'], customers: 'consumers', channels: ['marketplaces'], products: [], packaging: [],
  establishment: ['US'], currentMarkets: ['US'], plannedMarkets: ['FR'], inputs: {}, ...over,
});
const at = (phase: 'current' | 'planned', confirmation: 'confirmed' | 'unconfirmed' | 'unstated' = 'confirmed') => ({ country: 'DE', phase, confirmation });

describe('storage rules · register', () => {
  it('every rule on file is formally valid — and a released one names its reviewer', () => {
    expect(STORAGE_RULES.flatMap((r) => validateStorageRule(r).map((e) => `${r.id}: ${e}`))).toEqual([]);
  });
  it('holds one released rule — the German one, with reviewer ID and date — and every rule is formally valid', () => {
    expect(STORAGE_RULES.filter((r) => r.review.status === 'released').map((r) => [r.id, r.review.reviewer, r.review.reviewed_on])).toEqual([['de-vat-local-stock-consumers', 'REV-001', '2026-11-28']]);
    expect(STORAGE_RULES.map((r) => r.id)).toEqual([
      'de-vat-local-stock-consumers',
      'uk-vat-local-stock', 'uk-vat-marketplace-stock', 'uk-eori-stock', 'uk-commodity-code-stock', 'uk-export-transit-stock',
      'de-eori-stock', 'de-customs-classification-stock', 'de-export-transit-stock', 'de-intrastat-stock',
    ]);
    // Alles ausser der ersten deutschen Regel ist Entwurf.
    expect(STORAGE_RULES.filter((r) => r.review.status !== 'released').every((r) => r.review.status === 'draft')).toBe(true);
    for (const r of STORAGE_RULES) expect(validateStorageRule(r), r.id).toEqual([]);
  });
  it('rejects a released rule without reviewer, an unofficial link form and a condition on an undeclared input', () => {
    expect(validateStorageRule(TEST_RULE)).toEqual([]);
    const bad: StorageRule = {
      ...TEST_RULE,
      source: { ...TEST_RULE.source, url: 'http://example.invalid', provision: ' ' },
      applies_when: [{ fact: 'input:unknown', is: 'x' }],
      review: { status: 'released' },
    };
    const errors = validateStorageRule(bad).join(' | ');
    expect(errors).toContain('source.url');
    expect(errors).toContain('source.provision');
    expect(errors).toContain('input:unknown');
    expect(errors).toContain('review');
  });
});

describe('storage rules · what a released rule yields', () => {
  it('a draft or merely reviewed rule never influences the result', () => {
    for (const status of ['draft', 'reviewed'] as const) {
      expect(evaluateStorageRule({ ...TEST_RULE, review: { ...TEST_RULE.review, status } }, at('current'), answers())).toBeNull();
    }
  });
  it('another country or a phase the rule does not cover yields nothing', () => {
    expect(evaluateStorageRule(TEST_RULE, { ...at('current'), country: 'NL' }, answers())).toBeNull();
    expect(evaluateStorageRule({ ...TEST_RULE, applies_to: { ...TEST_RULE.applies_to, phases: ['current'] } }, at('planned'), answers())).toBeNull();
  });
  it('the trigger does not hold: no check', () => {
    expect(evaluateStorageRule(TEST_RULE, at('current'), answers({ offering: ['digital'] }))).toBeNull();
  });
  it('a decisive answer is missing: open, and it names what is missing', () => {
    const c = evaluateStorageRule(TEST_RULE, at('current'), answers({ offering: [] }));
    expect(c?.state).toBe('open');
    expect(c?.open).toEqual([{ kind: 'answer', key: 'offering' }]);
  });
  it('a named but unconfirmed location: likely, with the open confirmation first — never applies', () => {
    for (const confirmation of ['unconfirmed', 'unstated'] as const) {
      const c = evaluateStorageRule(TEST_RULE, at('current', confirmation), answers());
      expect(c?.state).toBe('likely');
      expect(c?.open[0]).toEqual({ kind: 'location', key: 'location' });
    }
  });
  it('active and confirmed, rule and answers carry it: applies', () => {
    expect(evaluateStorageRule(TEST_RULE, at('current'), answers())?.state).toBe('confirmed');
    // Die Angaben tragen es nicht: likely.
    expect(evaluateStorageRule(TEST_RULE, at('current'), answers({ customers: 'businesses' }))?.state).toBe('likely');
    // Die entscheidende Angabe fehlt: open.
    const open = evaluateStorageRule(TEST_RULE, at('current'), answers({ customers: '' }));
    expect([open?.state, open?.open]).toEqual(['open', [{ kind: 'answer', key: 'customers' }]]);
  });
  it('a confirmed location alone never makes a duty: without applies_when the ceiling is likely', () => {
    const { applies_when: _drop, ...rule } = TEST_RULE;
    expect(evaluateStorageRule(rule, at('current'), answers())?.state).toBe('likely');
  });
  it('a confirmed plan stays a plan: likely, never applies', () => {
    const c = evaluateStorageRule(TEST_RULE, at('planned'), answers());
    expect([c?.state, c?.phase, c?.open]).toEqual(['likely', 'planned', []]);
  });
});

describe('storage rules · exceptions change the result', () => {
  it('no_check: the rule yields nothing', () => {
    expect(evaluateStorageRule(TEST_RULE, at('current'), answers({ establishment: ['DE'] }))).toBeNull();
  });
  it('an exception whose condition is unknown keeps the result open', () => {
    const c = evaluateStorageRule(TEST_RULE, at('current'), answers({ establishment: null }));
    expect([c?.state, c?.open]).toEqual(['open', [{ kind: 'answer', key: 'established_in_jurisdiction' }]]);
  });
  it('likely: caps an otherwise applying check and carries its text', () => {
    const rule: StorageRule = { ...TEST_RULE, exceptions: [{ id: 'cap', when: [{ fact: 'channels', includes: 'marketplaces' }], effect: 'likely', text_en: 'TEST cap', provision: 'TEST § x' }] };
    const c = evaluateStorageRule(rule, at('current'), answers());
    expect(c?.state).toBe('likely');
    expect(c?.exception).toEqual({ id: 'cap', text: 'TEST cap', provision: 'TEST § x' });
  });
  it('an exception that needs an input the wizard does not ask: open with that question — asked only in this case', () => {
    const rule: StorageRule = { ...TEST_RULE, exceptions: [{ id: 'third', when: [{ fact: 'input:storage_type', is: 'third-party' }], effect: 'open', text_en: 'TEST third party' }] };
    const asked = evaluateStorageRule(rule, at('current'), answers());
    expect(asked?.state).toBe('open');
    expect(asked?.open).toEqual([{ kind: 'input', key: 'input:storage_type', text: 'TEST: who operates the storage location?', options: TEST_RULE.required_inputs![0].options }]);
    // Beantwortet: die Ausnahme greift oder eben nicht.
    expect(evaluateStorageRule(rule, at('current'), answers({ inputs: { 'test-storage-check.storage_type': 'own' } }))?.state).toBe('confirmed');
    const hit = evaluateStorageRule(rule, at('current'), answers({ inputs: { 'test-storage-check.storage_type': 'third-party' } }));
    expect([hit?.state, hit?.exception?.id]).toEqual(['open', 'third']);
  });
});

describe('storage rules · "established outside the EU"', () => {
  // Die erste deutsche Regel soll fuer Haendler mit Sitz ausserhalb der EU gelten.
  const rule: StorageRule = { ...TEST_RULE, exceptions: [], applies_to: { phases: ['current', 'planned'], conditions: [{ fact: 'established_in_eu', is: 'no' }] } };
  it('a seat outside the EU triggers, a seat inside does not', () => {
    expect(evaluateStorageRule(rule, at('current'), answers({ establishment: ['US'] }))?.state).toBe('confirmed');
    expect(evaluateStorageRule(rule, at('current'), answers({ establishment: ['TR', 'UK'] }))?.state).toBe('confirmed');
    expect(evaluateStorageRule(rule, at('current'), answers({ establishment: ['FR'] }))).toBeNull();
    // Ein Sitz in der EU und einer ausserhalb: in der EU ansaessig.
    expect(evaluateStorageRule(rule, at('current'), answers({ establishment: ['US', 'NL'] }))).toBeNull();
  });
  it('no seat country known — "not sure", not asked or "not yet" — keeps the result open and names it', () => {
    for (const establishment of [null, []]) {
      const c = evaluateStorageRule(rule, at('current'), answers({ establishment }));
      expect([c?.state, c?.open]).toEqual(['open', [{ kind: 'answer', key: 'established_in_eu' }]]);
    }
  });
  it('reads the seat the wizard already asks for — no extra question', () => {
    const run = (establishment: string[]) => assessmentOf({ country: 'US', markets: ['US'], details: { offering: ['physical'], customers: 'consumers', establishment, stock: ['DE'], stockStatus: { DE: 'confirmed' } } }, [rule])
      .storage.locations[0].checks.map((c) => c.state);
    expect(run(['US'])).toEqual(['confirmed']);
    expect(run(['DE'])).toEqual([]);
    expect(run(['not-yet'])).toEqual(['open']);
    expect(run(['not-sure'])).toEqual(['open']);
  });
});

// STO-A04: US-Unternehmen, Verkaeufe und Bestand USA, geplante Verkaeufe nur
// Frankreich; Deutschland ausschliesslich Lagerland, bestaetigt. Nur die Phase
// des deutschen Lagerorts wechselt.
describe('storage rules · STO-A04 mechanics (with the invented test rule)', () => {
  const base = { offering: ['physical'], customers: 'consumers', channels: ['marketplaces'], establishment: ['US'], plannedMarkets: ['FR'] };
  const run = (phase: 'current' | 'planned') => assessmentOf({
    country: 'US', markets: ['US'],
    details: phase === 'current'
      ? { ...base, stock: ['US', 'DE'], stockStatus: { US: 'confirmed', DE: 'confirmed' }, plannedStock: ['no-other'] }
      : { ...base, stock: ['US'], stockStatus: { US: 'confirmed' }, plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' } },
  }, [TEST_RULE]);

  it('the result reacts to German storage and its phase — Germany is never a sales market', () => {
    const [a, b] = [run('current'), run('planned')];
    for (const r of [a, b]) expect(r.assessed).toEqual({ current: ['US'], planned: ['FR'], seat: [] });
    const de = (r: typeof a) => r.storage.locations.find((l) => l.country === 'DE')!;
    expect([de(a).phase, de(a).also_market, de(a).assessed, de(a).checks.map((c) => c.state)]).toEqual(['current', false, true, ['confirmed']]);
    expect([de(b).phase, de(b).also_market, de(b).assessed, de(b).checks.map((c) => c.state)]).toEqual(['planned', false, true, ['likely']]);
    // US-Bestand: in beiden Laeufen gleich, und ohne Regel fuer die USA unbewertet.
    const us = (r: typeof a) => r.storage.locations.find((l) => l.country === 'US')!;
    expect([us(a), us(b)].map((l) => [l.phase, l.confirmation, l.assessed, l.reason])).toEqual([['current', 'confirmed', false, 'no_rule'], ['current', 'confirmed', false, 'no_rule']]);
    expect(a.storage.open_countries).toEqual({ current: ['US'], planned: [] });
  });

  it('with the real register STO-A04 stays uncovered: German stock, sales only to France — the gap is stated, no check is invented', () => {
    const real = assessmentOf({ country: 'US', markets: ['US'], details: { ...base, stock: ['US', 'DE'], stockStatus: { DE: 'confirmed' } } });
    // Fuer Deutschland gibt es eine Regel, aber sie deckt diesen Fall nicht.
    expect(real.storage.locations.map((l) => [l.country, l.assessed, l.covered, l.reason, l.checks])).toEqual([['US', false, false, 'no_rule', []], ['DE', true, false, 'not_covered', []]]);
  });
});

// ─── Erste deutsche Regel (Fassung 3, freigegeben am 28.11.2026) ──────────────
// Die Regel ist fuer Beta freigegeben (Prueferkennung REV-001). Die Tests
// pruefen den Wortlaut je Fall, die eine Frage und die fuenf Beta-Faelle.
describe('first German rule · released', () => {
  const RULE: StorageRule = DE_VAT_LOCAL_STOCK;
  const KEY = (k: string) => `${RULE.id}.${k}`;
  // Derselbe US-Haendler in allen Faellen: physische Waren, Privatkunden,
  // eigener Shop, verkauft heute in den USA, plant Deutschland.
  const seller = (details: Record<string, unknown> = {}, markets: string[] = ['US']) => ({
    markets,
    details: { establishment: ['US'], offering: ['physical'], customers: 'consumers', channels: ['own-site'], plannedMarkets: ['DE'], stock: ['US'], stockStatus: { US: 'confirmed' }, ...details },
  });
  const germany = (a: ReturnType<typeof seller>) => assessmentOf(a, [RULE]).storage.locations.filter((l) => l.country === 'DE');

  it('is released in the register with reviewer ID and date, and acts there', () => {
    expect(DE_VAT_LOCAL_STOCK.review).toEqual({ status: 'released', reviewer: 'REV-001', reviewed_on: '2026-11-28' });
    expect(DE_VAT_LOCAL_STOCK.required_inputs!.map((i) => i.key)).toEqual(['ships_from_local_stock']);
    const a = seller({ plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'planned' } });
    expect(assessmentOf(a).storage.locations.find((l) => l.country === 'DE')).toMatchObject({ assessed: true, covered: true, reason: 'rule' });
    expect(storageQuestionsFor(a).map((q) => q.id)).toEqual([KEY('ships_from_local_stock')]);
  });

  it('the sources are complete, and without reviewer ID and date the rule could not be released', () => {
    expect(validateStorageRule(DE_VAT_LOCAL_STOCK)).toEqual([]);
    expect(DE_VAT_LOCAL_STOCK.source).toMatchObject({ url: 'https://service.berlin.de/dienstleistung/328260/', last_checked: '2026-11-28' });
    // Das Handbuch wird nach Ausgabe zitiert: die Ausgabe ersetzt den Tagesstand.
    expect(DE_VAT_LOCAL_STOCK.exceptions!.find((e) => e.id === 'marketplace')!.source).toMatchObject({ edition: '2024', legal_status_as_of: '', last_checked: '2026-11-28' });
    expect(validateStorageRule({ ...DE_VAT_LOCAL_STOCK, review: { status: 'released' } })).toEqual(['review: a reviewed or released rule names its reviewer and the review date']);
  });

  it('case A — ships straight from the US, no German stock: no storage note from this rule', () => {
    const a = seller();
    expect(germany(a)).toEqual([]);
    expect(assessmentOf(a, [RULE]).storage.locations.flatMap((l) => l.checks)).toEqual([]);
  });

  it('case B — ships from planned German stock: likely, marked planned, without a deadline', () => {
    const a = seller({ plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'already' } });
    const [loc] = germany(a);
    expect(loc).toMatchObject({ phase: 'planned', covered: true, reason: 'rule' });
    expect(loc.checks).toHaveLength(1);
    expect(loc.checks[0]).toMatchObject({
      state: 'likely', phase: 'planned', explanation: 'Check your German VAT registration requirements when shipping from stock in Germany to customers in Germany.',
    });
    // Ein Check kennt gar keine Frist: ein Plan kann keine laufende tragen.
    expect(Object.keys(loc.checks[0]).filter((k) => /due|deadline/i.test(k))).toEqual([]);
  });

  it('a named location that is not confirmed: likely, confirmation first', () => {
    const a = seller({ plannedStock: ['DE'], plannedStockStatus: { DE: 'unconfirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'already' } });
    const [c] = germany(a)[0].checks;
    expect(c.state).toBe('likely');
    expect(c.explanation).toBe('Check your German VAT registration requirements when shipping from stock in Germany to customers in Germany.');
    expect(c.open[0]).toEqual({ kind: 'location', key: 'location' });
  });

  it('shipping route unknown or "not sure": open, with the sentence that says what to confirm', () => {
    const open = 'Confirm whether orders for customers in Germany will ship from stock in Germany.';
    const missing = germany(seller({ plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' } }))[0].checks[0];
    expect(missing).toMatchObject({ state: 'open', explanation: open });
    expect(missing.open[0]).toMatchObject({ kind: 'input', key: 'input:ships_from_local_stock' });
    const unsure = germany(seller({ plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'not_sure' } }))[0].checks[0];
    expect(unsure).toMatchObject({ state: 'open', explanation: open });
  });

  it('a clear "no" to shipping from German stock: this rule yields nothing — and the case is stated as not assessed, never as clear', () => {
    const [loc] = germany(seller({ plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'no' } }));
    expect(loc).toMatchObject({ checks: [], assessed: true, covered: false, reason: 'not_covered' });
  });

  it('a marketplace neither suppresses the storage check nor sets it to open: same state, plus a note with the ministry source', () => {
    const NOTE = 'For marketplace orders, check separately who is responsible for VAT on the sale.';
    const cases: Array<[Record<string, unknown>, string[], string]> = [
      [{ stock: ['US', 'DE'], stockStatus: { US: 'confirmed', DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'already' } }, ['US', 'DE'], 'confirmed'],
      [{ plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'already' } }, ['US'], 'likely'],
      [{ plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'not_sure' } }, ['US'], 'open'],
      [{ plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' } }, ['US'], 'open'],
    ];
    for (const [details, markets, state] of cases) {
      const own = germany(seller(details, markets))[0].checks[0];
      const viaMarketplace = germany(seller({ ...details, channels: ['marketplaces'] }, markets))[0].checks[0];
      // Gleiche Angaben, gleiches Lagerergebnis — FBA wie jedes andere deutsche Lager.
      expect(own.state, state).toBe(state);
      expect(own.note).toBeUndefined();
      expect(viaMarketplace).toMatchObject({ state, explanation: own.explanation, source: own.source });
      expect(viaMarketplace.note).toMatchObject({ id: 'marketplace', text: NOTE, source: { authority: 'Bundesministerium der Finanzen', provision: 'Abschnitt 3.18 Abs. 2, Beispiel 2' } });
    }
    // Ein klares Nein bleibt auch mit Marktplatz ohne Check.
    expect(germany(seller({ channels: ['marketplaces'], plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'no' } }))[0].checks).toEqual([]);
  });

  it('applies only with active, confirmed stock and running direct sales to consumers in Germany', () => {
    const active = { stock: ['US', 'DE'], stockStatus: { US: 'confirmed', DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'already' } };
    const [c] = germany(seller(active, ['US', 'DE']))[0].checks;
    expect(c).toMatchObject({ state: 'confirmed', explanation: 'Check your German VAT registration requirements when shipping from stock in Germany to customers in Germany.' });
    // Verkaeufe nach Deutschland erst geplant: aktives Lager allein traegt kein "applies".
    expect(germany(seller(active))[0].checks[0].state).toBe('likely');
    // Standort nicht bestaetigt: hoechstens likely.
    expect(germany(seller({ ...active, stockStatus: { US: 'confirmed', DE: 'unconfirmed' } }, ['US', 'DE']))[0].checks[0].state).toBe('likely');
  });

  // Die fuenf Beta-Faelle der Mitgruenderin (29.11.2026), bis zur ersten Risk Map.
  describe('the five beta cases', () => {
    const active = { stock: ['US', 'DE'], stockStatus: { US: 'confirmed', DE: 'confirmed' } };
    const planned = { plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' } };
    const answer = (v: string) => ({ ruleInputs: { [KEY('ships_from_local_stock')]: v } });
    const fba = { channels: ['marketplaces'] };

    it('1 — ships straight from the US, no German stock: no German storage check', () => {
      expect(germany(seller({ ...answer('no') }, ['US', 'DE']))).toEqual([]);
    });
    it('2 — planned shipping from an own or other German warehouse: likely, no deadline, no marketplace note', () => {
      const [c] = germany(seller({ ...planned, ...answer('planned') }))[0].checks;
      expect(c).toMatchObject({ state: 'likely' });
      expect(c.note).toBeUndefined();
      expect(Object.keys(c).filter((k) => /due|deadline/i.test(k))).toEqual([]);
    });
    it('3 — the same plan via FBA with German stock: likely, plus the marketplace note', () => {
      const [c] = germany(seller({ ...planned, ...fba, ...answer('planned') }))[0].checks;
      expect(c).toMatchObject({ state: 'likely', note: { id: 'marketplace' } });
    });
    it('4 — running FBA shipping from active, confirmed German stock: applies, plus the marketplace note', () => {
      const [c] = germany(seller({ ...active, ...fba, ...answer('already') }, ['US', 'DE']))[0].checks;
      expect(c).toMatchObject({ state: 'confirmed', note: { id: 'marketplace' } });
    });
    it('5 — stock active and confirmed, German consumers already served, but still from the US: likely', () => {
      const [c] = germany(seller({ ...active, ...answer('planned') }, ['US', 'DE']))[0].checks;
      expect(c).toMatchObject({ state: 'likely', open: [] });
    });
    it('"no, and we don’t plan to": nothing from this rule — "not sure" or no answer: open', () => {
      expect(germany(seller({ ...active, ...answer('no') }, ['US', 'DE']))[0].checks).toEqual([]);
      expect(germany(seller({ ...active, ...answer('not_sure') }, ['US', 'DE']))[0].checks[0].state).toBe('open');
      expect(germany(seller({ ...active }, ['US', 'DE']))[0].checks[0].state).toBe('open');
    });
    it('contradicting answers never yield "applies": "already" with sales to Germany only planned is likely and names the answer', () => {
      const [c] = germany(seller({ ...active, ...answer('already') }))[0].checks;
      expect(c.state).toBe('likely');
      expect(c.open).toContainEqual({ kind: 'answer', key: 'sells_in_jurisdiction' });
      // "already" mit einem erst geplanten Lager: likely, als Plan markiert.
      expect(germany(seller({ ...planned, ...answer('already') }, ['US', 'DE']))[0].checks[0]).toMatchObject({ state: 'likely', phase: 'planned' });
    });
  });

  it('no check from this rule: a seat inside the EU, business customers only, or no delivery to customers in Germany', () => {
    const base = { plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'already' } };
    for (const over of [{ establishment: ['FR'] }, { customers: 'businesses' }, { offering: ['digital'] }]) {
      expect(germany(seller({ ...base, ...over }))[0], JSON.stringify(over)).toMatchObject({ checks: [], covered: false, reason: 'not_covered' });
    }
    // STO-A04: deutsches Lager, Verkaeufe nur nach Frankreich. Bleibt ungedeckt.
    expect(germany(seller({ ...base, plannedMarkets: ['FR'] }))[0]).toMatchObject({ checks: [], covered: false, reason: 'not_covered' });
  });

  it('the one question is asked in the storage step only where it can decide something', () => {
    const withStock = { plannedStock: ['DE'], plannedStockStatus: { DE: 'unconfirmed' } };
    const ask = (details: Record<string, unknown>) => storageQuestionsFor(seller(details), [RULE]).map((q) => q.id);
    expect(ask(withStock)).toEqual([KEY('ships_from_local_stock')]);
    expect(ask({ ...withStock, channels: ['own-site', 'marketplaces'] })).toEqual([KEY('ships_from_local_stock')]);
    // Kein deutsches Lager, Sitz in der EU, keine Kunden in Deutschland: keine Frage.
    expect(ask({})).toEqual([]);
    expect(ask({ ...withStock, establishment: ['FR'] })).toEqual([]);
    expect(ask({ ...withStock, plannedMarkets: ['FR'] })).toEqual([]);
    const [q] = storageQuestionsFor(seller(withStock), [RULE]);
    expect(q).toMatchObject({ country: 'DE', question: 'Do you ship orders to consumers in Germany from stock held in Germany?' });
    expect(q.options.map((o) => o.label_en)).toEqual(['Yes, we already do', 'Not yet, but we plan to', 'No, and we don’t plan to', 'Not sure']);
    // Ein Entwurf stellt keine Frage; nur die Vorschau darf ihn einschliessen.
    const draft: StorageRule = { ...RULE, review: { status: 'draft' } };
    expect(storageQuestionsFor(seller(withStock), [draft])).toEqual([]);
    expect(storageQuestionsFor(seller(withStock), [draft], { includeDrafts: true })).toHaveLength(1);
    expect(storageQuestionsFor(seller(withStock))).toHaveLength(1);
  });
});

// Beta-Feedback 2026-12-11: UK-Lagerpruefung, EORI, Warentarifnummer, Ausfuhr
// und Transit sowie Intrastat als eigene Zeilen je Land — als ENTWURF im
// Register. Dritte Fassung nach der Rueckmeldung vom 13.12.2026.
describe('drafts of 2026-12-11 · stock and customs', () => {
  // US-Seller mit geplantem Lager in DE und UK, verkauft dort geplant.
  const usSeller = (details: Record<string, unknown> = {}) => ({
    markets: ['US'],
    details: {
      establishment: ['US'], offering: ['physical'], customers: 'consumers', channels: ['own-site'],
      plannedMarkets: ['DE', 'UK'], stock: ['US'], stockStatus: { US: 'confirmed' },
      plannedStock: ['DE', 'UK'], plannedStockStatus: { DE: 'confirmed', UK: 'confirmed' }, ...details,
    },
  });
  // So schaltet die lokale Vorschau Entwuerfe frei (mock/demoApi.ts).
  const asReleased = STORAGE_RULES.map((r): StorageRule => ({ ...r, review: { status: 'released', reviewer: 'PREVIEW', reviewed_on: '2026-12-11' } }));
  const rule = (id: string) => STORAGE_RULES.find((r) => r.id === id)!;
  // Antworten einer Regel unter ihrem Schluessel — geteilte Fragen liegen unter `shared.<name>`.
  const inputsOf = (id: string, inputs: Record<string, string>) => Object.fromEntries(Object.entries(inputs).map(([k, v]) => [storageInputId(rule(id), k), v]));
  const checks = (a: ReturnType<typeof usSeller>, rules?: StorageRule[]) =>
    assessmentOf(a, rules).storage.locations.flatMap((l) => l.checks.map((c) => `${c.rule_id}@${c.country}:${c.phase}:${c.state}`));
  const check = (id: string, inputs: Record<string, string>, details: Record<string, unknown> = {}) =>
    assessmentOf(usSeller({ ...details, ruleInputs: inputsOf(id, inputs) }), asReleased).storage.locations.flatMap((l) => l.checks).find((c) => c.rule_id === id);
  const asks = (c: ReturnType<typeof check>) => c!.open.map((o) => o.key);

  it('a draft does not act: the register yields only the released German rule, and asks only its question', () => {
    expect(checks(usSeller())).toEqual(['de-vat-local-stock-consumers@DE:planned:open']);
    expect(storageQuestionsFor(usSeller()).map((q) => q.rule_id)).toEqual(['de-vat-local-stock-consumers']);
  });

  it('previewed: DE and UK get their own rows, a plan is never more than likely or open', () => {
    // Ohne Zusatzangaben bleibt jede Zeile offen und nennt ihre Frage. Ohne
    // Marktplatz gibt es keine Marktplatz-Zeile.
    expect(checks(usSeller(), asReleased)).toEqual([
      'de-vat-local-stock-consumers@DE:planned:open', 'de-eori-stock@DE:planned:open',
      'de-customs-classification-stock@DE:planned:open', 'de-export-transit-stock@DE:planned:open', 'de-intrastat-stock@DE:planned:open',
      'uk-vat-local-stock@UK:planned:open', 'uk-eori-stock@UK:planned:open', 'uk-commodity-code-stock@UK:planned:open', 'uk-export-transit-stock@UK:planned:open',
    ]);
    const answered = checks(usSeller({ ruleInputs: {
      'shared.uk-stock-part': 'gb', 'shared.uk-goods-route': 'imported',
      'uk-vat-local-stock.ships_from_local_stock': 'planned',
      'uk-eori-stock.has_eori': 'no', 'uk-eori-stock.declarant': 'indirect',
      'uk-commodity-code-stock.classified': 'no', 'uk-export-transit-stock.outbound': 'export',
      'de-vat-local-stock-consumers.ships_from_local_stock': 'planned',
      'shared.de-goods-route': 'both', 'de-eori-stock.has_eori': 'no', 'de-eori-stock.declarant': 'direct',
      'de-customs-classification-stock.classified': 'partly', 'de-export-transit-stock.outbound': 'both',
      'de-intrastat-stock.eu_movements': 'both', 'de-intrastat-stock.arrivals_value': 'below', 'de-intrastat-stock.dispatches_value': 'above_previous',
    } }), asReleased);
    // Die GB-EORI-Zeile bleibt auch dann offen: HMRC laesst fuer Unternehmen
    // ohne Sitz im UK nur indirekte Vertretung zu, und daraus leitet die
    // Regel nichts pauschal ab. Seit Fassung 4 bleibt auch die deutsche
    // EORI-Zeile offen, solange nicht feststeht, wer Anmelder sein darf.
    expect(answered).toEqual([
      'de-vat-local-stock-consumers@DE:planned:likely', 'de-eori-stock@DE:planned:open',
      'de-customs-classification-stock@DE:planned:likely', 'de-export-transit-stock@DE:planned:likely', 'de-intrastat-stock@DE:planned:likely',
      'uk-vat-local-stock@UK:planned:likely', 'uk-eori-stock@UK:planned:open', 'uk-commodity-code-stock@UK:planned:likely', 'uk-export-transit-stock@UK:planned:likely',
    ]);
  });

  it('previewed: UK VAT separates direct sales from marketplace sales, and assesses both for a seller with both channels', () => {
    const uk = (details: Record<string, unknown>) => checks(usSeller(details), asReleased).filter((c) => c.startsWith('uk-vat'));
    expect(uk({ channels: ['own-site'] })).toEqual(['uk-vat-local-stock@UK:planned:open']);
    expect(uk({ channels: ['marketplaces'] })).toEqual(['uk-vat-marketplace-stock@UK:planned:open']);
    expect(uk({ channels: ['own-site', 'marketplaces'] })).toEqual(['uk-vat-local-stock@UK:planned:open', 'uk-vat-marketplace-stock@UK:planned:open']);
    // Wer sich beim Vertriebsweg nicht festgelegt hat, verliert die Zeile nicht.
    expect(uk({ channels: ['not-sure'] })).toEqual(['uk-vat-local-stock@UK:planned:open', 'uk-vat-marketplace-stock@UK:planned:open']);
    // Der Antrag auf Befreiung bei Nullsatz steht als Moeglichkeit im Text, nicht als Befreiung.
    expect(rule('uk-vat-local-stock').result.explanation_en).toContain('you can apply to HMRC for exemption from registration; that is an application, not an automatic exemption');
  });

  // Rueckmeldung 13.12.2026, Punkt 3: Geschaeftskunden mit UK-USt-Nummer
  // getrennt; Einfuhrabgaben nicht aus Lagerort oder Vertriebsweg zuordnen.
  it('previewed: the marketplace row is never "applies", asks about business customers only where there are any, and assigns no import charges', () => {
    const active = (customers: string, inputs: Record<string, string>) => assessmentOf({ markets: ['US', 'UK'], details: {
      establishment: ['US'], offering: ['physical'], customers, channels: ['marketplaces'],
      stock: ['UK'], stockStatus: { UK: 'confirmed' }, ruleInputs: inputsOf('uk-vat-marketplace-stock', { stock_part: 'gb', marketplace_stock: 'already', ...inputs }),
    } }, asReleased).storage.locations.find((l) => l.country === 'UK')!.checks.find((c) => c.rule_id === 'uk-vat-marketplace-stock')!;
    expect(active('consumers', {})).toMatchObject({ state: 'likely' });
    expect(active('consumers', {}).note).toBeUndefined();
    expect(asks(active('both', {}))).toEqual(['input:b2b_vat_number']);
    expect(active('both', { b2b_vat_number: 'not_sure' })).toMatchObject({ state: 'open' });
    expect(active('both', { b2b_vat_number: 'no' })).toMatchObject({ state: 'likely' });
    expect(active('both', { b2b_vat_number: 'yes' })).toMatchObject({ state: 'likely', note: { id: 'b2b-seller-accounts' } });
    expect(active('both', {}).source.url).toBe('https://www.gov.uk/guidance/vat-and-overseas-goods-sold-to-customers-in-the-uk-using-online-marketplaces');
    const text = rule('uk-vat-marketplace-stock').result.explanation_en;
    expect(text).toContain('depends on who imports them and is assessed separately');
    expect(text).not.toContain('You remain responsible for import VAT');
  });

  // Punkt 3: Nordirland bei EORI, Warennummer, Ausfuhr und Umsatzsteuer
  // getrennt — bis dahin "noch nicht geprueft", nicht die Logik fuer Grossbritannien.
  it('previewed: every UK row asks Great Britain or Northern Ireland once, and Northern Ireland stays "not assessed yet"', () => {
    for (const id of ['uk-vat-local-stock', 'uk-eori-stock', 'uk-commodity-code-stock', 'uk-export-transit-stock']) {
      expect(asks(check(id, {})), id).toEqual(['input:stock_part']);
      expect(check(id, { stock_part: 'not_sure' }), id).toMatchObject({ state: 'open' });
      expect(check(id, { stock_part: 'ni' }), id).toMatchObject({ state: 'open', explanation: expect.stringContaining('We have not assessed this yet.') });
    }
    expect(check('uk-vat-marketplace-stock', { stock_part: 'ni' }, { channels: ['marketplaces'] })).toMatchObject({ state: 'open', explanation: expect.stringContaining('We have not assessed this yet.') });
    expect(check('uk-commodity-code-stock', { stock_part: 'both', goods_route: 'imported', classified: 'no' })).toMatchObject({ state: 'likely', note: { id: 'northern-ireland-too' } });
    // Eine geteilte Frage lautet in jeder Regel gleich und steht nur einmal im Wizard.
    const shared = STORAGE_RULES.flatMap((r) => (r.required_inputs ?? []).filter((i) => i.shared_as).map((i) => [i.shared_as!, JSON.stringify([i.question_en, i.options])] as const));
    expect(shared.length).toBeGreaterThan(0);
    for (const [name] of shared) expect(new Set(shared.filter(([n]) => n === name).map(([, t]) => t)).size, name).toBe(1);
    const ids = storageQuestionsFor(usSeller({ channels: ['own-site', 'marketplaces'] }), asReleased).map((q) => q.id);
    expect(ids.filter((id) => id === 'shared.uk-stock-part')).toHaveLength(1);
  });

  // Punkt 1: vier Rollen je Warenweg. Nur der Eigenimport eines anderen laesst
  // die Zeile entfallen; indirekte Vertretung leitet nichts pauschal ab.
  it('previewed: GB EORI asks part, route, existing number, then role — and derives no registration need for a seller without a UK establishment', () => {
    const eori = (inputs: Record<string, string>) => check('uk-eori-stock', inputs);
    const gb = { stock_part: 'gb', goods_route: 'imported' };
    expect(eori({})!.source.url).toBe('https://www.gov.uk/eori/Check-which-EORI-number-you-need');
    expect(asks(eori({ stock_part: 'gb' }))).toEqual(['input:goods_route']);
    // Offen sind dann die Nummer und die Rolle; gefragt wird zuerst die Nummer.
    expect(asks(eori(gb))).toEqual(['input:has_eori', 'input:declarant']);
    expect(asks(eori({ ...gb, has_eori: 'no' }))).toEqual(['input:declarant']);
    expect(asks(eori({ ...gb, has_eori: 'not_sure' }))).toEqual(['input:declarant']);
    // Fassung 4: auch mit vorhandener EORI wird nach der Rolle gefragt.
    expect(asks(eori({ ...gb, has_eori: 'yes' }))).toEqual(['input:declarant']);
    // Ohne Einfuhr entfaellt die Einfuhr-Zeile — nur sie.
    expect(eori({ stock_part: 'gb', goods_route: 'domestic' })).toBeUndefined();
    expect(rule('uk-eori-stock').exceptions!.find((e) => e.id === 'no-import')!.text_en).toContain('Exports and transit are assessed separately.');
    // Eine vorhandene EORI erledigt die Frage nach einer neuen Registrierung,
    // nicht die, wer anmelden darf (Fassung 4): Die Zeile bleibt offen.
    for (const declarant of ['own_name', 'direct', 'indirect', 'provider_unclear', 'not_sure']) {
      const row = eori({ ...gb, has_eori: 'yes', declarant });
      expect(row, declarant).toMatchObject({ state: 'open', source: { url: expect.stringContaining('getting-someone-to-deal-with-customs-for-you') } });
      expect(row!.explanation, declarant).toContain('a new registration is not in question');
      expect(row!.explanation, declarant).toContain('who may lodge the declaration');
    }
    // Nur der Eigenimport eines anderen laesst die Zeile entfallen — mit oder
    // ohne eigene EORI, und nur fuer diesen Warenweg.
    for (const has_eori of ['no', 'yes']) expect(eori({ ...gb, has_eori, declarant: 'other_importer' })).toBeUndefined();
    expect(rule('uk-eori-stock').exceptions!.find((e) => e.id === 'other-importer')!.text_en).toContain('This import check does not apply to this goods route.');
    // Fassung 7: "selbst" und "direkt" getrennt. Die HMRC-Vorgabe zur
    // indirekten Vertretung betrifft die Beauftragung eines Vertreters; bei
    // "selbst" ist die Berechtigung fuer das konkrete Verfahren zu klaeren.
    const self = eori({ ...gb, has_eori: 'no', declarant: 'own_name' })!;
    expect(self).toMatchObject({ state: 'open', exception: { id: 'self' }, source: { url: expect.stringContaining('who-should-register') } });
    // Fassung 8: Anmeldeberechtigung offen; die Quelle steht nur fuer die Registrierung.
    expect(self.explanation).toContain('Whether your business is entitled to do that under this specific customs procedure is not settled');
    expect(self.explanation).toContain('It does not say who may lodge a declaration.');
    expect(self.explanation).not.toContain('does not match HMRC guidance');
    const direct = eori({ ...gb, has_eori: 'no', declarant: 'direct' })!;
    expect(direct).toMatchObject({ state: 'open', exception: { id: 'direct' }, source: { url: expect.stringContaining('getting-someone-to-deal-with-customs-for-you') } });
    expect(direct.explanation).toMatch(/does not match HMRC guidance on appointing a representative.*can only ask someone to act indirectly/);
    expect(eori({ ...gb, has_eori: 'no', declarant: 'indirect' })).toMatchObject({ state: 'open', explanation: expect.stringContaining('neither requires nor rules out an EORI number of your own'), source: { url: expect.stringContaining('who-should-register-for-an-eori-number') } });
    for (const declarant of ['provider_unclear', 'not_sure']) {
      expect(eori({ ...gb, has_eori: 'no', declarant })).toMatchObject({ state: 'open', explanation: expect.stringContaining('whether they act in your name or in their own') });
    }
    expect(eori({ stock_part: 'both', goods_route: 'imported', has_eori: 'no', declarant: 'indirect' })!.note?.id).toBe('northern-ireland-too');
  });

  // Fassung 5: "selbst" oder "direkt" allein reicht nicht. Likely wird die
  // Zeile erst, wenn feststeht, dass das Unternehmen anmelden darf, das
  // Verfahren eine EORI verlangt und keine passende vorhanden ist.
  it('previewed: EU EORI is likely only once the business may declare, the procedure needs an EORI and none exists', () => {
    const eori = (inputs: Record<string, string>) => check('de-eori-stock', inputs);
    const route = { goods_route: 'imported' };
    expect(asks(eori({}))).toEqual(['input:goods_route']);
    expect(asks(eori(route))).toEqual(['input:has_eori', 'input:declarant']);
    expect(asks(eori({ ...route, has_eori: 'yes' }))).toEqual(['input:declarant']);
    expect(eori({ goods_route: 'domestic' })).toBeUndefined();
    for (const has_eori of ['no', 'yes']) expect(eori({ ...route, has_eori, declarant: 'other_importer' })).toBeUndefined();
    // Vertretung im eigenen Namen des Vertreters oder unklar: offen, mit und ohne EORI.
    expect(eori({ ...route, has_eori: 'no', declarant: 'indirect' })).toMatchObject({ state: 'open', explanation: expect.stringContaining('neither requires nor rules out an EORI number of your own') });
    for (const declarant of ['provider_unclear', 'not_sure']) expect(eori({ ...route, has_eori: 'no', declarant })).toMatchObject({ state: 'open' });
    for (const declarant of ['indirect', 'provider_unclear', 'not_sure']) {
      expect(eori({ ...route, has_eori: 'yes', declarant }), declarant).toMatchObject({ state: 'open', explanation: expect.stringContaining('does not confirm who may lodge the declaration') });
    }
    for (const declarant of ['own_name', 'direct']) {
      const self = { ...route, has_eori: 'no', declarant };
      // "Selbst" oder "direkt" allein: offen, mit der gezielten Rueckfrage.
      expect(asks(eori(self)), declarant).toEqual(['input:may_declare']);
      expect(eori({ ...self, may_declare: 'not_sure' }), declarant).toMatchObject({ state: 'open', explanation: expect.stringContaining('an EORI number alone does not settle it') });
      expect(eori({ ...self, may_declare: 'no' }), declarant).toMatchObject({ state: 'open', explanation: expect.stringContaining('who lodges it instead') });
      // Anmelden darf es: dann das Verfahren.
      expect(asks(eori({ ...self, may_declare: 'yes' })), declarant).toEqual(['input:procedure_needs_eori']);
      expect(eori({ ...self, may_declare: 'yes', procedure_needs_eori: 'not_sure' }), declarant).toMatchObject({ state: 'open' });
      expect(eori({ ...self, may_declare: 'yes', procedure_needs_eori: 'no' }), declarant).toBeUndefined();
      // Alle drei Dinge stehen fest: Likely.
      expect(eori({ ...self, may_declare: 'yes', procedure_needs_eori: 'yes' }), declarant).toMatchObject({ state: 'likely' });
      // Eine vorhandene EORI: kein neuer Registrierungsbedarf — aber erst,
      // wenn die Anmeldeberechtigung feststeht; sie bestaetigt sie nicht.
      expect(eori({ ...self, has_eori: 'yes', may_declare: 'yes', procedure_needs_eori: 'yes' }), declarant).toBeUndefined();
      expect(eori({ ...self, has_eori: 'yes', may_declare: 'not_sure' }), declarant).toMatchObject({ state: 'open' });
      expect(asks(eori({ ...self, has_eori: 'yes' })), declarant).toEqual(['input:may_declare']);
      expect(eori({ ...self, has_eori: 'not_sure', may_declare: 'yes', procedure_needs_eori: 'yes' }), declarant).toMatchObject({ state: 'open', explanation: expect.stringContaining('Confirm whether you already have an EORI number') });
    }
  });

  // Punkt 2: "vorhanden" heisst fuer diesen Markt und diese Anmeldung.
  it('previewed: a tariff code row needs an import declaration first, and the full code this declaration requires creates no new action', () => {
    for (const [id, base] of [['uk-commodity-code-stock', { stock_part: 'gb' }], ['de-customs-classification-stock', {}]] as const) {
      const row = (inputs: Record<string, string>) => check(id, { ...base, ...inputs });
      expect(row({}), id).toMatchObject({ state: 'open' });
      expect(row({ goods_route: 'domestic' }), id).toBeUndefined();
      expect(row({ goods_route: 'not_sure' }), id).toMatchObject({ state: 'open' });
      expect(row({ goods_route: 'imported', classified: 'yes' }), id).toBeUndefined();
      expect(row({ goods_route: 'imported', classified: 'not_sure' }), id).toMatchObject({ state: 'open' });
      for (const classified of ['partly', 'no']) expect(row({ goods_route: 'both', classified }), id).toMatchObject({ state: 'likely' });
      expect(rule(id).required_inputs!.find((i) => i.key === 'classified')!.options[0].label_en, id).toMatch(/^Yes, for every product, in the (UK|EU) tariff/);
      // Fassung 5: Wortlaut der Frage nach der Rueckmeldung, ohne Stellenzahl.
      expect(rule(id).required_inputs!.find((i) => i.key === 'classified')!.question_en, id).toMatch(/that is required for these goods in this customs declaration\? A general HS code can be too short for it\.$/);
      // Ein allgemeiner HS-Code zaehlt als "teilweise" (Fassung 4).
      expect(rule(id).required_inputs!.find((i) => i.key === 'classified')!.options[1].label_en, id).toContain('only a general HS code');
    }
    expect(rule('de-customs-classification-stock').source.provision).toMatch(/Annex B \(https:\/\/eur-lex\.europa\.eu\S+; checked by the reviewer in the official version; not retrievable by us\)/);
    // Fassung 6: der HS-Satz der GB-Frage traegt die an der Quelle gelesene HMRC-Seite.
    expect(check('uk-commodity-code-stock', { stock_part: 'gb', goods_route: 'imported', classified: 'partly' })!.note).toMatchObject({ id: 'hs-basis', source: { url: 'https://www.gov.uk/guidance/finding-commodity-codes-for-imports-or-exports' } });
    // Der Hinweis zum HS traegt die an der Quelle gelesene Seite der Kommission.
    expect(check('de-customs-classification-stock', { goods_route: 'imported', classified: 'partly' })!.note).toMatchObject({ id: 'hs-basis' });
  });

  // Punkt 3: "keine Einfuhr" schliesst nur den Einfuhrfall.
  it('previewed: export and transit are their own checks, whatever the import route says', () => {
    const de = (inputs: Record<string, string>) => check('de-export-transit-stock', inputs);
    expect(asks(de({}))).toEqual(['input:outbound']);
    expect(de({ outbound: 'none' })).toBeUndefined();
    expect(de({ outbound: 'not_sure' })).toMatchObject({ state: 'open' });
    for (const outbound of ['export', 'transit', 'both']) expect(de({ outbound })).toMatchObject({ state: 'likely' });
    const uk = (inputs: Record<string, string>) => check('uk-export-transit-stock', { stock_part: 'gb', ...inputs });
    expect(uk({ outbound: 'none' })).toBeUndefined();
    expect(uk({ outbound: 'export' })).toMatchObject({ state: 'likely' });
    // Fassung 4: ein Pruefhinweis, keine Aussage, der Nutzer muesse selbst
    // anmelden oder eine eigene EORI beantragen.
    for (const id of ['uk-export-transit-stock', 'de-export-transit-stock']) {
      expect(rule(id).result.explanation_en, id).toContain('it does not say that you have to lodge a declaration yourself or apply for an EORI number of your own');
      expect(rule(id).result.explanation_en, id).toContain('who lodges the declaration, in whose name and under which procedure');
    }
    expect(uk({ outbound: 'export' })!.source.url).toBe('https://www.gov.uk/guidance/making-a-full-export-declaration');
    expect(uk({ outbound: 'transit' })!.note).toMatchObject({ id: 'transit' });
    // Liegt auch Bestand in Nordirland, geht dieser Hinweis vor.
    expect(check('uk-export-transit-stock', { stock_part: 'both', outbound: 'transit' })!.note).toMatchObject({ id: 'northern-ireland-too' });
    // Wer nichts einfuehrt, behaelt die Ausfuhr-Zeile.
    const rows = checks(usSeller({ ruleInputs: { 'shared.de-goods-route': 'domestic', 'de-export-transit-stock.outbound': 'export' } }), asReleased).filter((c) => c.includes('@DE'));
    expect(rows).toContain('de-export-transit-stock@DE:planned:likely');
    expect(rows.some((c) => c.startsWith('de-eori-stock'))).toBe(false);
  });

  // Punkt 2: Schwellen je Richtung und Kalenderjahr; eine offene Richtung
  // verdeckt die geklaerte nicht.
  it('previewed: Intrastat asks direction and value per calendar year, and an open direction does not hide the one that is settled', () => {
    const row = (inputs: Record<string, string>) => check('de-intrastat-stock', inputs);
    const open = { state: 'open' }, likely = { state: 'likely' };
    expect(row({})).toMatchObject(open);
    expect(row({ eu_movements: 'none' })).toBeUndefined();
    expect(row({ eu_movements: 'not_sure' })).toMatchObject(open);
    expect(row({ eu_movements: 'arrivals' })).toMatchObject(open);
    expect(row({ eu_movements: 'arrivals', arrivals_value: 'below' })).toBeUndefined();
    for (const v of ['above_previous', 'above_current']) expect(row({ eu_movements: 'arrivals', arrivals_value: v })).toMatchObject(likely);
    expect(row({ eu_movements: 'arrivals', arrivals_value: 'not_sure' })).toMatchObject(open);
    expect(row({ eu_movements: 'dispatches', dispatches_value: 'below' })).toBeUndefined();
    expect(row({ eu_movements: 'dispatches', dispatches_value: 'above_current' })).toMatchObject(likely);
    expect(row({ eu_movements: 'both', arrivals_value: 'below' })).toMatchObject(open);
    expect(row({ eu_movements: 'both', arrivals_value: 'below', dispatches_value: 'below' })).toBeUndefined();
    expect(row({ eu_movements: 'both', arrivals_value: 'below', dispatches_value: 'above_previous' })).toMatchObject({ ...likely, note: { id: 'dispatches-only' } });
    expect(row({ eu_movements: 'both', arrivals_value: 'not_sure', dispatches_value: 'below' })).toMatchObject(open);
    expect(row({ eu_movements: 'both', arrivals_value: 'not_sure', dispatches_value: 'not_sure' })).toMatchObject(open);
    // Eingang ueber der Schwelle, Versendung offen: die Zeile steht, die offene Richtung ist der Hinweis.
    expect(row({ eu_movements: 'both', arrivals_value: 'above_previous', dispatches_value: 'not_sure' })).toMatchObject({ ...likely, note: { id: 'arrivals-above-dispatches-open' } });
    expect(row({ eu_movements: 'both', arrivals_value: 'not_sure', dispatches_value: 'above_current' })).toMatchObject({ ...likely, note: { id: 'dispatches-above-arrivals-open' } });
    // Versendung noch nicht beantwortet: die Zeile steht und nennt die fehlende Angabe.
    const half = row({ eu_movements: 'both', arrivals_value: 'above_previous' })!;
    expect(half.state).toBe('likely');
    expect(asks(half)).toEqual(['input:dispatches_value']);
    const r = rule('de-intrastat-stock');
    expect(r.result.explanation_en).toContain('above €3 million for arrivals, above €1 million for dispatches. Each calendar year counts on its own.');
    expect(r.result.explanation_en).toContain('declarations start with the month in which it is passed');
    expect(r.result.explanation_en).toContain('Whether your business is the party that has to report is not assessed here.');
    expect(r.source).toMatchObject({ kind: 'statute', url: 'https://www.gesetze-im-internet.de/ahstatdv_2022/BJNR258000021.html' });
    expect(r.source.provision).toContain('§ 32 Abs. 1 AHStatDV');
  });

  it('previewed: follow-up questions appear only after the answer they depend on, and a shared question is asked once', () => {
    const ids = (ruleInputs: Record<string, string>) => storageQuestionsFor(usSeller({ ruleInputs }), asReleased).map((q) => q.id);
    expect(ids({})).toEqual([
      'de-vat-local-stock-consumers.ships_from_local_stock', 'shared.uk-stock-part',
      'shared.de-goods-route', 'de-export-transit-stock.outbound', 'de-intrastat-stock.eu_movements',
    ]);
    expect(ids({ 'shared.uk-stock-part': 'gb', 'shared.uk-goods-route': 'imported', 'shared.de-goods-route': 'imported', 'de-intrastat-stock.eu_movements': 'both' })).toEqual([
      'de-vat-local-stock-consumers.ships_from_local_stock',
      'shared.uk-stock-part', 'uk-vat-local-stock.ships_from_local_stock', 'shared.uk-goods-route', 'uk-eori-stock.has_eori',
      'uk-commodity-code-stock.classified', 'uk-export-transit-stock.outbound',
      'shared.de-goods-route', 'de-eori-stock.has_eori', 'de-customs-classification-stock.classified', 'de-export-transit-stock.outbound',
      'de-intrastat-stock.eu_movements', 'de-intrastat-stock.arrivals_value', 'de-intrastat-stock.dispatches_value',
    ]);
    // Die Rolle wird mit und ohne vorhandene EORI gefragt (Fassung 4).
    expect(ids({ 'shared.de-goods-route': 'imported', 'de-eori-stock.has_eori': 'no' })).toContain('de-eori-stock.declarant');
    expect(ids({ 'shared.de-goods-route': 'imported', 'de-eori-stock.has_eori': 'yes' })).toContain('de-eori-stock.declarant');
    // Nordirland: keine Folgefragen der Logik fuer Grossbritannien.
    expect(ids({ 'shared.uk-stock-part': 'ni' }).filter((id) => id.startsWith('uk-') || id.startsWith('shared.uk'))).toEqual(['shared.uk-stock-part']);
  });

  it('a follow-up question may depend only on an earlier input of the same rule', () => {
    const r = rule('de-eori-stock');
    const swapped: StorageRule = { ...r, required_inputs: [...(r.required_inputs ?? [])].reverse() };
    expect(validateStorageRule(swapped)).toEqual([
      'required_input procedure_needs_eori: ask_when may only depend on an earlier input of the same rule',
      'required_input may_declare: ask_when may only depend on an earlier input of the same rule',
      'required_input declarant: ask_when may only depend on an earlier input of the same rule',
      'required_input has_eori: ask_when may only depend on an earlier input of the same rule',
    ]);
    const badShare: StorageRule = { ...r, required_inputs: [{ ...r.required_inputs![0], shared_as: 'DE Route' }, ...r.required_inputs!.slice(1)] };
    expect(validateStorageRule(badShare)).toEqual(['required_input goods_route: shared_as uses lowercase letters, digits and hyphens']);
  });

  it('previewed: nothing for purely digital offers or services, and no customs row for an EU seller in Germany', () => {
    expect(checks(usSeller({ offering: ['digital'] }), asReleased)).toEqual([]);
    expect(checks(usSeller({ offering: ['services'] }), asReleased)).toEqual([]);
    const eu = checks(usSeller({ establishment: ['FR'] }), asReleased).filter((c) => c.includes('@DE'));
    expect(eu.map((c) => c.split('@')[0])).toEqual(['de-intrastat-stock']);
  });

  // Fassung 7 (Rueckmeldung der Pruefung, 13.12.2026).
  it('GB EORI is never likely: every combination of answers stays open or drops out', () => {
    const DECL = [undefined, 'own_name', 'direct', 'indirect', 'other_importer', 'provider_unclear', 'not_sure'];
    const states = new Set<string>();
    for (const stock_part of ['gb', 'both']) for (const goods_route of ['imported', 'both']) for (const has_eori of [undefined, 'yes', 'no', 'not_sure']) for (const declarant of DECL) {
      const inputs: Record<string, string> = { stock_part, goods_route };
      if (has_eori) inputs.has_eori = has_eori;
      if (declarant) inputs.declarant = declarant;
      const row = check('uk-eori-stock', inputs);
      states.add(row ? row.state : 'none');
      expect(row?.state, JSON.stringify(inputs)).not.toBe('likely');
    }
    expect([...states].sort()).toEqual(['none', 'open']);
    const last = rule('uk-eori-stock').exceptions!.filter((e) => e.effect !== 'note').at(-1)!;
    expect(last).toMatchObject({ id: 'role-or-procedure-open', effect: 'open' });
  });

  it('EU EORI is likely only on two Yes and an explicit No to a valid EU EORI — unanswered and "not sure" never recommend a registration', () => {
    const base = { goods_route: 'imported' };
    const ANSWERS = [undefined, 'yes', 'no', 'not_sure'];
    for (const declarant of ['own_name', 'direct']) for (const may_declare of ANSWERS) for (const procedure_needs_eori of ANSWERS) for (const has_eori of ANSWERS) {
      const inputs: Record<string, string> = { ...base, declarant };
      if (has_eori) inputs.has_eori = has_eori;
      if (may_declare) inputs.may_declare = may_declare;
      if (may_declare === 'yes' && procedure_needs_eori) inputs.procedure_needs_eori = procedure_needs_eori;
      const row = check('de-eori-stock', inputs);
      const twoYesAndNo = may_declare === 'yes' && procedure_needs_eori === 'yes' && has_eori === 'no';
      if (twoYesAndNo) expect(row?.state, JSON.stringify(inputs)).toBe('likely');
      else expect(row?.state, JSON.stringify(inputs)).not.toBe('likely');
    }
    // Unbeantwortet und "nicht sicher" getrennt: beide bleiben offen.
    expect(check('de-eori-stock', { ...base, has_eori: 'no', declarant: 'own_name' })).toMatchObject({ state: 'open' });
    expect(check('de-eori-stock', { ...base, has_eori: 'no', declarant: 'own_name', may_declare: 'not_sure' })).toMatchObject({ state: 'open', exception: { id: 'may-declare-open' } });
    expect(check('de-eori-stock', { ...base, has_eori: 'no', declarant: 'own_name', may_declare: 'yes' })).toMatchObject({ state: 'open' });
    expect(check('de-eori-stock', { ...base, has_eori: 'no', declarant: 'own_name', may_declare: 'yes', procedure_needs_eori: 'not_sure' })).toMatchObject({ state: 'open', exception: { id: 'procedure-unknown' } });
    // Ein Nein zur Anmeldeberechtigung fuehrt zur Klaerung, wer anmeldet.
    const no = check('de-eori-stock', { ...base, has_eori: 'no', declarant: 'direct', may_declare: 'no' })!;
    expect(no).toMatchObject({ state: 'open', exception: { id: 'may-not-declare' } });
  });

  it('a check carries every matching note: Northern Ireland as scope, the GB note as next step', () => {
    const hs = check('uk-commodity-code-stock', { stock_part: 'both', goods_route: 'imported', classified: 'partly' })!;
    expect(hs.notes!.map((n) => n.id)).toEqual(['northern-ireland-too', 'hs-basis']);
    expect(hs.note).toEqual(hs.notes![0]);
    const tr = check('uk-export-transit-stock', { stock_part: 'both', outbound: 'transit' })!;
    expect(tr.notes!.map((n) => n.id)).toEqual(['northern-ireland-too', 'transit']);
    // Nur Grossbritannien: der GB-Hinweis allein. Kein Hinweis: kein Feld.
    expect(check('uk-commodity-code-stock', { stock_part: 'gb', goods_route: 'imported', classified: 'partly' })!.notes!.map((n) => n.id)).toEqual(['hs-basis']);
    expect(check('uk-commodity-code-stock', { stock_part: 'gb', goods_route: 'imported', classified: 'yes' })?.notes).toBeUndefined();
  });

  it('every draft names where its source was read, and what was not read stays in the record', () => {
    const drafts = STORAGE_RULES.filter((r) => r.review.status === 'draft');
    expect(drafts).toHaveLength(9);
    for (const r of drafts) {
      expect(r.source.url, r.id).toMatch(/^https:\/\//);
      expect(r.source.last_checked, r.id).toBe('2026-12-13');
    }
    // Was am 13.12.2026 nicht abrufbar war, steht als nicht gelesen im Protokoll.
    expect(rule('de-intrastat-stock').source.note).toContain('§ 14 und § 9 AHStatG am 13.12.2026 nicht abrufbar');
    expect(rule('de-eori-stock').source.note).toContain('nicht gelesen');
    expect(rule('de-eori-stock').exceptions!.find((e) => e.id === 'may-declare-open')!.provision).toBe('Article 170(2) and (3) (checked by the reviewer in the official version; not retrievable by us)');
    // Fassung 6: Wortlaut der zwei Rueckfragen nach der Vorgabe der Pruefung, Antworten Ja / Nein / Nicht sicher.
    const q = (key: string) => rule('de-eori-stock').required_inputs!.find((i) => i.key === key)!;
    expect(q('may_declare').question_en).toBe('Has it been confirmed that, for this shipment route, your business can lodge the customs declaration itself or have a direct representative lodge it in your business’s name?');
    expect(q('procedure_needs_eori').question_en).toBe('Does your business need its own EU EORI number for this specific customs procedure?');
    for (const key of ['may_declare', 'procedure_needs_eori']) expect(q(key).options.map((o) => o.value), key).toEqual(['yes', 'no', 'not_sure']);
    // Der Verfahrensinhaber wird genannt, die Rolle aber nicht aus dem Warenweg abgeleitet.
    expect(rule('de-export-transit-stock').exceptions!.find((e) => e.id === 'transit')!.text_en).toContain('The goods route alone does not say that this is you');
    expect(rule('de-intrastat-stock').source.note).toContain('an der amtlichen Fassung geprueft');
    // Fassung 5: Links zu den Einzelnormen stehen im Entwurf; gelesen sind sie nicht.
    expect(rule('de-intrastat-stock').source.provision).toContain('https://www.gesetze-im-internet.de/ahstatg/__14.html');
    expect(rule('de-intrastat-stock').source.provision).toContain('https://www.gesetze-im-internet.de/ahstatg/__9.html');
    expect(rule('de-export-transit-stock').source).toMatchObject({ url: expect.stringContaining('exportation_en'), provision: expect.stringContaining('Article 269 UCC') });
    expect(rule('de-export-transit-stock').exceptions!.find((e) => e.id === 'transit')!.source!.provision).toContain('Articles 226 and 227 UCC');
    expect(rule('de-intrastat-stock').source.provision).toContain('§ 14 Abs. 4');
  });
});

// Befund der Fachpruefung (15.12.2026): der Hinweis zu Nordirland beginnt mit
// Nordirland; der Satz zu Grossbritannien leitet zur Aussage der Zeile ueber.
describe('storage rules · Wortlaut des Nordirland-Hinweises', () => {
  it('nennt Nordirland vor Grossbritannien, in jeder Regel, die ihn fuehrt', () => {
    const notes = STORAGE_RULES.flatMap((r) => (r.exceptions ?? []).filter((e) => e.id === 'northern-ireland-too'));
    expect(notes.length).toBeGreaterThan(1);
    for (const n of notes) {
      expect(n.text_en.startsWith('Your stock in Northern Ireland')).toBe(true);
      expect(n.text_en.indexOf('Northern Ireland')).toBeLessThan(n.text_en.indexOf('Great Britain'));
      expect(n.text_en.endsWith('What follows covers Great Britain.')).toBe(true);
    }
  });
});
