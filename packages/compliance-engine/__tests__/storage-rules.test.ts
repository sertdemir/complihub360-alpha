import { describe, it, expect } from 'vitest';
import { DE_VAT_LOCAL_STOCK, STORAGE_RULES, validateStorageRule, evaluateStorageRule, type StorageRule, type StorageRuleAnswers } from '../storage-rules';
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
  it('holds no released rule: the German rule is a draft and every rule in the register is formally valid', () => {
    expect(STORAGE_RULES.filter((r) => r.review.status !== 'draft')).toEqual([]);
    expect(STORAGE_RULES.map((r) => r.id)).toEqual(['de-vat-local-stock-consumers']);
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
    for (const r of [a, b]) expect(r.assessed).toEqual({ current: ['US'], planned: ['FR'] });
    const de = (r: typeof a) => r.storage.locations.find((l) => l.country === 'DE')!;
    expect([de(a).phase, de(a).also_market, de(a).assessed, de(a).checks.map((c) => c.state)]).toEqual(['current', false, true, ['confirmed']]);
    expect([de(b).phase, de(b).also_market, de(b).assessed, de(b).checks.map((c) => c.state)]).toEqual(['planned', false, true, ['likely']]);
    // US-Bestand: in beiden Laeufen gleich, und ohne Regel fuer die USA unbewertet.
    const us = (r: typeof a) => r.storage.locations.find((l) => l.country === 'US')!;
    expect([us(a), us(b)].map((l) => [l.phase, l.confirmation, l.assessed, l.reason])).toEqual([['current', 'confirmed', false, 'no_rule'], ['current', 'confirmed', false, 'no_rule']]);
    expect(a.storage.open_countries).toEqual({ current: ['US'], planned: [] });
  });

  it('with the real register nothing is assessed: the gap is stated, no check is invented', () => {
    const real = assessmentOf({ country: 'US', markets: ['US'], details: { ...base, stock: ['US', 'DE'], stockStatus: { DE: 'confirmed' } } });
    expect(real.storage.locations.map((l) => [l.country, l.assessed, l.reason, l.checks])).toEqual([['US', false, 'no_rule', []], ['DE', false, 'no_rule', []]]);
  });
});

// ─── Erste deutsche Regel (Entwurf der Mitgruenderin, 29.11.2026) ─────────────
// Die Regel steht als ENTWURF im Register und wirkt dort nicht. Diese Tests
// schalten eine KOPIE frei, um zu pruefen, was sie nach einer Freigabe taete:
// den Wortlaut je Fall, die beiden Fragen und die zwei Abnahmefaelle A und B.
// Reviewer und Datum der Kopie sind Platzhalter des Tests, keine Freigabe.
describe('first German rule · draft', () => {
  const RULE: StorageRule = { ...DE_VAT_LOCAL_STOCK, review: { status: 'released', reviewer: 'TEST', reviewed_on: '2026-11-29' } };
  const KEY = (k: string) => `${RULE.id}.${k}`;
  // Derselbe US-Haendler in allen Faellen: physische Waren, Privatkunden,
  // eigener Shop, verkauft heute in den USA, plant Deutschland.
  const seller = (details: Record<string, unknown> = {}, markets: string[] = ['US']) => ({
    markets,
    details: { establishment: ['US'], offering: ['physical'], customers: 'consumers', channels: ['own-site'], plannedMarkets: ['DE'], stock: ['US'], stockStatus: { US: 'confirmed' }, ...details },
  });
  const germany = (a: ReturnType<typeof seller>) => assessmentOf(a, [RULE]).storage.locations.filter((l) => l.country === 'DE');

  it('in the register it is a draft with open sources, and it changes nothing', () => {
    expect(DE_VAT_LOCAL_STOCK.review).toEqual({ status: 'draft' });
    // Kein eigener Abruf ist behauptet: `last_checked` bleibt leer, bis die
    // Seiten an der Quelle gelesen sind; der Link des Handbuchs fehlt noch.
    expect(DE_VAT_LOCAL_STOCK.source).toMatchObject({ url: 'https://service.berlin.de/dienstleistung/328260/', last_checked: '' });
    expect(DE_VAT_LOCAL_STOCK.exceptions!.find((e) => e.id === 'marketplace')!.source).toMatchObject({ url: '', last_checked: '' });
    // Fassung 2: nur noch die Frage zum Versandweg.
    expect(DE_VAT_LOCAL_STOCK.required_inputs!.map((i) => i.key)).toEqual(['ships_from_local_stock']);
    const a = seller({ plannedStock: ['DE'], plannedStockStatus: { DE: 'confirmed' }, ruleInputs: { [KEY('ships_from_local_stock')]: 'already' } });
    expect(assessmentOf(a).storage.locations.find((l) => l.country === 'DE')).toMatchObject({ assessed: false, covered: false, reason: 'no_rule', checks: [] });
    expect(storageQuestionsFor(a)).toEqual([]);
  });

  it('cannot be released as it stands: the open source fields are named', () => {
    const errors = validateStorageRule(RULE).join(' | ');
    for (const part of ['source.last_checked', 'exception marketplace.source.url', 'exception marketplace.source.last_checked']) expect(errors).toContain(part);
    // Das Handbuch wird nach Ausgabe zitiert: die Ausgabe ersetzt den Tagesstand.
    expect(DE_VAT_LOCAL_STOCK.exceptions!.find((e) => e.id === 'marketplace')!.source).toMatchObject({ edition: '2024', legal_status_as_of: '' });
    expect(errors).not.toContain('exception marketplace.source.legal_status_as_of');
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
    // Der Entwurf stellt keine Frage; nur die Vorschau darf ihn einschliessen.
    expect(storageQuestionsFor(seller(withStock))).toEqual([]);
    expect(storageQuestionsFor(seller(withStock), STORAGE_RULES, { includeDrafts: true })).toHaveLength(1);
  });
});
