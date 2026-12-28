import { describe, it, expect } from 'vitest';
import { evaluateEvidence, factsFromAnswers, marketPhases, countryPhases, checkScopeOf, storageOf, assessmentOf, answeredQuestions, EVIDENCE_RULES } from '../evidence';
import { STORAGE_RULES } from '../storage-rules';
import { DomainTemplateLibrary } from '../domain-schema';
import { generateRelevantSubdomains } from '../generator';
import { ComplianceDomain } from '../domain-schema';

// ─── Wizard-Audit F1: "confirmed" nur, wenn eine Angabe die Pflicht traegt ───
describe('evidence', () => {
  it('has a rule for every template, so no duty silently defaults', () => {
    const ids = Object.values(DomainTemplateLibrary).flat().map((t) => t.id);
    expect(ids.filter((id) => !EVIDENCE_RULES[id])).toEqual([]);
  });

  it('is open without facts, likely with some, confirmed only with all', () => {
    expect(evaluateEvidence('data-privacy', {}).state).toBe('open');
    expect(evaluateEvidence('data-privacy', { online_sales: true }).state).toBe('likely');
    expect(evaluateEvidence('data-privacy', { online_sales: true, consumer_sales: true, eu_market: true }))
      .toEqual({ state: 'confirmed', supports: ['online_sales', 'consumer_sales', 'eu_market'], decides: [] });
  });

  it('keeps a deciding question open even when every fact holds', () => {
    expect(evaluateEvidence('tax-vat-registration', { online_sales: true }))
      .toEqual({ state: 'likely', supports: ['online_sales'], decides: ['establishment'] });
  });

  it('a fact known to be false leaves the duty open, never confirmed or hidden', () => {
    expect(evaluateEvidence('prod-safety', { physical_goods: false, consumer_sales: true, eu_market: true }).state).toBe('open');
  });

  it('reads only what the wizard cards say', () => {
    expect(factsFromAnswers({ businessTypeNote: 'D2C e-commerce', markets: ['DE'] }))
      .toEqual({ consumer_sales: true, online_sales: true, eu_market: true });
    expect(factsFromAnswers({ businessTypeNote: 'SaaS / digital', markets: ['US'] }))
      .toEqual({ online_sales: true, physical_goods: false });
    // "Marketplace" is ambiguous (seller or operator) — no fact at all.
    expect(factsFromAnswers({ businessTypeNote: 'Marketplace', markets: ['UK'] })).toEqual({});
    // EU membership is not limited to the engine's five profiles.
    expect(factsFromAnswers({ markets: ['AT'] })).toEqual({ eu_market: true });
    expect(factsFromAnswers(null)).toEqual({});
  });

  it('a selected domain alone confirms nothing (the 23.10.2026 bug)', () => {
    const laws = generateRelevantSubdomains({ countries: ['DE'], focusDomains: [ComplianceDomain.PRODUCT] });
    expect(laws.filter((l) => l.domain === ComplianceDomain.PRODUCT).length).toBeGreaterThan(0);
    expect(laws.some((l) => l.evidence.state === 'confirmed')).toBe(false);
  });
});

describe('evidence · scope facts', () => {
  it('an EU market alone makes nothing likely', () => {
    expect(evaluateEvidence('prod-packaging-conformity', { eu_market: true }).state).toBe('open');
    expect(evaluateEvidence('data-privacy', { eu_market: true }).state).toBe('open');
  });
});

// ─── D1 (24.10.2026): die Wizard-v1a-Antworten als Fakten ────────────────────
describe('evidence · current and planned markets (Core Wizard Handover v1.1)', () => {
  it('keeps current and planned apart', () => {
    expect(marketPhases({ country: 'US', markets: ['US'], details: { plannedMarkets: ['DE', 'FR'] } }))
      .toEqual({ current: ['US'], planned: ['DE', 'FR'], outsideScope: [] });
  });
  it('a country may be both; statuses are not countries', () => {
    expect(marketPhases({ markets: ['DE'], details: { plannedMarkets: ['DE', 'undecided', 'not-planned'] } }))
      .toEqual({ current: ['DE'], planned: ['DE'], outsideScope: [] });
  });
  it('the first planned country sent as `country` does not become a current market', () => {
    expect(marketPhases({ country: 'DE', markets: [], details: { plannedMarkets: ['DE', 'FR'] } }))
      .toEqual({ current: [], planned: ['DE', 'FR'], outsideScope: [] });
  });
  it('CW-F02: a specific check scope narrows today; "all current" and "not sure" do not; planned stays planned', () => {
    // S09: alle heutigen Maerkte · S10: nur US.
    const base = { markets: ['US', 'DE'], details: { plannedMarkets: ['FR'] } };
    const s09 = { ...base, details: { ...base.details, checkScope: { mode: 'all-current', countries: [] } } };
    const s10 = { ...base, details: { ...base.details, checkScope: { mode: 'countries', countries: ['US'] } } };
    expect(marketPhases(s09)).toEqual({ current: ['US', 'DE'], planned: ['FR'], outsideScope: [] });
    expect(marketPhases(s10)).toEqual({ current: ['US'], planned: ['FR'], outsideScope: ['DE'] });
    expect(marketPhases({ ...base, details: { ...base.details, checkScope: { mode: 'unknown', countries: [] } } }).current).toEqual(['US', 'DE']);
    // Ein Markt ausserhalb des Umfangs traegt keinen Fakt.
    expect(factsFromAnswers({ markets: ['US', 'DE'], details: { checkScope: { mode: 'countries', countries: ['US'] } } }).eu_market).toBeUndefined();
    expect(factsFromAnswers({ markets: ['US', 'DE'], details: { checkScope: { mode: 'all-current', countries: [] } } }).eu_market).toBe(true);
  });
  it('CW-F02: the seat is not silently added to a narrowed check', () => {
    expect(countryPhases({ markets: ['US', 'DE'], details: { establishment: ['DE'], checkScope: { mode: 'countries', countries: ['US'] } } }))
      .toEqual({ current: ['US'], planned: [], outsideScope: ['DE'], seat: [], existing: [] });
    expect(countryPhases({ markets: ['US'], details: { establishment: ['FR'], checkScope: { mode: 'countries', countries: ['US'] } } }))
      .toEqual({ current: ['US'], planned: [], outsideScope: ['FR'], seat: [], existing: [] });
  });
  it('CW-F02: the scope as asked — "all current" with unknown markets is not an empty, complete check', () => {
    expect(checkScopeOf({ checkScope: { mode: 'countries', countries: ['us', 'US', 'x'] } })).toEqual({ mode: 'countries', countries: ['US'] });
    expect(checkScopeOf({ checkScope: { mode: 'all-current', countries: [] } })).toEqual({ mode: 'all-current', countries: [] });
    expect(checkScopeOf({ checkScope: { mode: 'unknown', countries: [] } }).mode).toBe('unknown');
    expect(checkScopeOf({}).mode).toBe('none');
    expect(checkScopeOf({ checkScope: { mode: 'countries', countries: [] } }).mode).toBe('none');
  });
  it('CW-F01: storage keeps its own status — undecided, unknown, "no other country" and "not asked" stay apart', () => {
    expect(storageOf({ stock: ['US'], plannedStock: ['de', 'FR'] })).toEqual({ current: { status: 'countries', countries: ['US'], confirmation: { US: 'unstated' } }, planned: { status: 'countries', countries: ['DE', 'FR'], confirmation: { DE: 'unstated', FR: 'unstated' } } });
    expect(storageOf({ stock: ['US'], plannedStock: ['no-other'] }).planned).toEqual({ status: 'no-other', countries: [], confirmation: {} });
    expect(storageOf({ stock: ['US'], plannedStock: ['undecided'] }).planned).toEqual({ status: 'undecided', countries: [], confirmation: {} });
    expect(storageOf({ stock: ['not-sure'], plannedStock: ['not-sure'] })).toEqual({ current: { status: 'unknown', countries: [], confirmation: {} }, planned: { status: 'unknown', countries: [], confirmation: {} } });
    expect(storageOf({ stock: ['none'] })).toEqual({ current: { status: 'none', countries: [], confirmation: {} }, planned: { status: 'not-asked', countries: [], confirmation: {} } });
    expect(storageOf({ stock: ['not-applicable'] }).current.status).toBe('not-applicable');
    expect(storageOf(null).planned.status).toBe('not-asked');
  });
  // Folgeauftrag Lagerung (20.11.2026): Bestaetigungsstand je Standort.
  it('storage keeps a confirmation state per location; older sessions stay "unstated", never "confirmed"', () => {
    const s = storageOf({ stock: ['US'], stockStatus: { US: 'confirmed' }, plannedStock: ['DE', 'NL'], plannedStockStatus: { DE: 'unconfirmed', NL: 'confirmed', FR: 'confirmed' } });
    expect(s.current.confirmation).toEqual({ US: 'confirmed' });
    // Ein Status fuer ein nicht gewaehltes Land (FR) zaehlt nicht.
    expect(s.planned.confirmation).toEqual({ DE: 'unconfirmed', NL: 'confirmed' });
    expect(storageOf({ plannedStock: ['DE'] }).planned.confirmation).toEqual({ DE: 'unstated' });
  });
  it('each storage location reaches the result with country, phase and confirmation — and is never a market', () => {
    // Kontrolle 3: NL nur als Lagerland; Verkaeufe US, geplant DE/FR.
    const a = { markets: ['US'], details: { plannedMarkets: ['DE', 'FR'], stock: ['US', 'NL'], stockStatus: { US: 'confirmed', NL: 'confirmed' }, plannedStock: ['DE'], plannedStockStatus: { DE: 'unconfirmed' } } };
    // Ohne Lagerregeln: hier geht es um die Lagerorte selbst, nicht um eine Regel.
    const r = assessmentOf(a, []);
    expect(r.assessed).toEqual({ current: ['US'], planned: ['DE', 'FR'], seat: [] });
    expect(r.storage.locations).toEqual([
      { country: 'US', phase: 'current', confirmation: 'confirmed', also_market: true, market_outside_check: false, assessed: false, reason: 'no_rule', covered: false, checks: [] },
      { country: 'NL', phase: 'current', confirmation: 'confirmed', also_market: false, market_outside_check: false, assessed: false, reason: 'no_rule', covered: false, checks: [] },
      { country: 'DE', phase: 'planned', confirmation: 'unconfirmed', also_market: true, market_outside_check: false, assessed: false, reason: 'no_rule', covered: false, checks: [] },
    ]);
    // Auch ohne erhobene Verkaufsexpansion: das Lagerland bleibt, kein Markt entsteht.
    const noExpansion = assessmentOf({ markets: ['US'], details: { stock: ['US'], plannedStock: ['NL'], plannedStockStatus: { NL: 'confirmed' } } });
    expect(noExpansion.assessed).toEqual({ current: ['US'], planned: [], seat: [] });
    expect(noExpansion.storage.locations.map((l) => [l.country, l.phase, l.also_market])).toEqual([['US', 'current', true], ['NL', 'planned', false]]);
  });
  it('CW-F01: a storage country is neither a market nor a fact', () => {
    const a = { markets: ['US'], details: { stock: ['US'], plannedStock: ['DE', 'FR'] } };
    expect(countryPhases(a)).toEqual({ current: ['US'], planned: [], outsideScope: [], seat: [], existing: [] });
    expect(factsFromAnswers(a)).toEqual(factsFromAnswers({ markets: ['US'], details: { stock: ['US'], plannedStock: ['no-other'] } }));
  });
  it('planned EU markets reach the facts even when today is US-only', () => {
    expect(factsFromAnswers({ markets: ['US'] }).eu_market).toBeUndefined();
    expect(factsFromAnswers({ markets: ['US'], details: { plannedMarkets: ['DE'] } }).eu_market).toBe(true);
  });
  it('CW-F05: a planned establishment country is assessed as planned — without inventing an expansion', () => {
    const founder = { country: 'DE', markets: [], details: { marketsStatus: 'not-yet', establishment: ['not-yet'], plannedEstablishment: ['DE'] } };
    expect(marketPhases(founder)).toEqual({ current: [], planned: [], outsideScope: [] });
    expect(countryPhases(founder)).toEqual({ current: [], planned: ['DE'], outsideScope: [], seat: [], existing: [] });
    // Der Sitz ist kein Verkaufsmarkt: kein eu_market-Fakt aus dem Gruendungsland.
    expect(factsFromAnswers(founder).eu_market).toBeUndefined();
  });
  it('CW-F05: an existing establishment without sales is still assessed', () => {
    expect(countryPhases({ country: 'FR', markets: [], details: { establishment: ['FR'] } })).toEqual({ current: ['FR'], planned: [], outsideScope: [], seat: [], existing: [] });
    expect(countryPhases({ markets: ['US'], details: { establishment: ['US'], plannedMarkets: ['DE'] } })).toEqual({ current: ['US'], planned: ['DE'], outsideScope: [], seat: [], existing: [] });
    // Kein Land ausser dem Sitz: er bleibt die volle Auswertung, bei jedem Ziel.
    expect(countryPhases({ markets: [], details: { establishment: ['FR'], goals: ['starting'] } })).toEqual({ current: ['FR'], planned: [], outsideScope: [], seat: [], existing: [] });
  });

  // Beta-QA 29.11.2026 (T02, T03, T06, T14): Der Sitz wurde zum Absatzmarkt.
  describe('the seat is assessed separately and never becomes a sales market', () => {
    const t02 = (goals: string[] | undefined) => ({ markets: ['DE'], details: { establishment: ['UK'], offering: ['physical'], customers: 'consumers', channels: ['own-site'], ...(goals ? { goals } : {}) } });

    it('T02 — sales in Germany, seat in the UK: Germany stays the only sales market', () => {
      for (const goal of ['check', 'ongoing', 'provider']) {
        expect(countryPhases(t02([goal])), goal).toEqual({ current: ['DE'], planned: [], outsideScope: [], seat: ['UK'], existing: [] });
      }
      expect(assessmentOf(t02(['check'])).assessed).toEqual({ current: ['DE'], planned: [], seat: ['UK'] });
      // Der Sitz setzt keinen Marktfakt.
      expect(factsFromAnswers(t02(['check'])).eu_market).toBe(true);
    });

    it('without a goal that asks for the existing business the seat is not assessed — it is offered instead', () => {
      for (const goals of [['starting'], ['expansion'], ['starting', 'expansion'], ['other']]) {
        expect(countryPhases(t02(goals)), goals.join('+')).toEqual({ current: ['DE'], planned: [], outsideScope: [], seat: [], existing: ['UK'] });
      }
      // Der Nutzer waehlt "Also review my existing business" in der Risk Map.
      expect(countryPhases({ ...t02(['other']), details: { ...t02(['other']).details, reviewExisting: true } })).toEqual({ current: ['DE'], planned: [], outsideScope: [], seat: ['UK'], existing: [] });
      // Ein passendes Ziel daneben genuegt; ohne Zielangabe wird der Sitz geprueft.
      expect(countryPhases(t02(['expansion', 'check'])).seat).toEqual(['UK']);
      expect(countryPhases(t02(undefined)).seat).toEqual(['UK']);
    });

    // Abnahmefall der Mitgruenderin (30.11.2026): US-Firmensitz + reine DE-Expansion.
    it('a US business that only asks about expanding to Germany gets Germany — no US check', () => {
      const us = (goals: string[], extra: Record<string, unknown> = {}) => ({ country: 'US', markets: ['US'], details: { establishment: ['US'], plannedMarkets: ['DE'], offering: ['physical'], customers: 'consumers', channels: ['own-site'], goals, ...extra } });
      expect(countryPhases(us(['expansion']))).toEqual({ current: [], planned: ['DE'], outsideScope: [], seat: [], existing: ['US'] });
      expect(assessmentOf(us(['expansion']))).toMatchObject({ assessed: { current: [], planned: ['DE'], seat: [] }, existing_not_assessed: ['US'] });
      // Der Sitz fliesst weiter in die Fakten ein: Deutschland ist EU-Markt, der Sitz liegt nicht dort.
      expect(factsFromAnswers(us(['expansion']), ['DE'])).toMatchObject({ eu_market: true, established_in_market: false });
      // Mit einem Ziel zum bestehenden Geschaeft — oder auf Wunsch — kommt es getrennt dazu.
      for (const a of [us(['expansion', 'check']), us(['expansion', 'ongoing']), us(['expansion', 'provider']), us(['expansion'], { reviewExisting: true })]) {
        expect(countryPhases(a)).toEqual({ current: ['US'], planned: ['DE'], outsideScope: [], seat: [], existing: [] });
      }
      // Ohne Zielmaerkte sind die heutigen Maerkte die Pruefung.
      expect(countryPhases({ markets: ['US'], details: { establishment: ['US'], goals: ['other'] } })).toEqual({ current: ['US'], planned: [], outsideScope: [], seat: [], existing: [] });
    });

    it('a seat that is also a sales market is just a market', () => {
      expect(countryPhases({ markets: ['DE', 'UK'], details: { establishment: ['UK'], goals: ['check'] } })).toEqual({ current: ['DE', 'UK'], planned: [], outsideScope: [], seat: [], existing: [] });
    });
  });

  it('nothing stated means nothing assessed — no default country', () => {
    expect(marketPhases({})).toEqual({ current: [], planned: [], outsideScope: [] });
    expect(marketPhases(null)).toEqual({ current: [], planned: [], outsideScope: [] });
  });
});

describe('evidence · wizard details (D1)', () => {
  const facts = (details: Record<string, unknown>, markets = ['DE']) => factsFromAnswers({ markets, details });

  it('Physical products is a yes; only digital or services is a no; unsure is nothing', () => {
    expect(facts({ offering: ['physical', 'services'] }).physical_goods).toBe(true);
    expect(facts({ offering: ['digital', 'services'] }).physical_goods).toBe(false);
    expect(facts({ offering: ['digital', 'deciding'] }).physical_goods).toBeUndefined();
    expect(facts({ offering: ['not-sure'] }).physical_goods).toBeUndefined();
    expect(facts({ offering: [] }).physical_goods).toBeUndefined();
  });

  it('an explicit Physical products beats the SaaS card', () => {
    expect(factsFromAnswers({ businessTypeNote: 'SaaS / digital', markets: ['DE'], details: { offering: ['physical'] } }).physical_goods).toBe(true);
  });

  it('EPR cards only ever say yes — an unticked battery card is not a no', () => {
    expect(facts({ eprProducts: ['electronics'] })).toMatchObject({ electronics: true, physical_goods: true });
    expect(facts({ eprProducts: ['batteries-inside'] }).batteries).toBe(true);
    expect(facts({ eprProducts: ['batteries-separate'] }).batteries).toBe(true);
    const other = facts({ eprProducts: ['other'] });
    expect(other.physical_goods).toBe(true);
    expect(other.batteries).toBeUndefined();
    expect(other.electronics).toBeUndefined();
    expect(facts({ eprProducts: ['not-sure'] })).toEqual({ eu_market: true });
  });

  it('established in a market: yes only if it covers every target market', () => {
    expect(facts({ establishment: ['DE'] }, ['DE']).established_in_market).toBe(true);
    // Sitz DE, Maerkte DE + NL: die Zeile stuende fuer "DE · NL" — unbekannt.
    expect(facts({ establishment: ['DE'] }, ['DE', 'NL']).established_in_market).toBeUndefined();
    expect(facts({ establishment: ['FR'] }, ['DE', 'NL']).established_in_market).toBe(false);
    expect(facts({ establishment: ['not-yet'] }, ['DE']).established_in_market).toBe(false);
    expect(facts({ establishment: ['not-sure'] }, ['DE']).established_in_market).toBeUndefined();
  });

  it('situation, stock and packaging set no fact; deciding questions stay open', () => {
    const f = facts({ situation: 'existing', stock: ['DE'], packaging: ['packaged', 'shipping'], offering: ['physical'] });
    expect(f).toEqual({ eu_market: true, physical_goods: true });
    expect(evaluateEvidence('prod-epr', { ...f, consumer_sales: true }).state).toBe('likely');
  });

  it('confirms what the answers carry: WEEE, batteries, product safety', () => {
    const f = factsFromAnswers({
      businessTypeNote: 'D2C e-commerce',
      markets: ['DE'],
      details: { offering: ['physical'], eprProducts: ['electronics', 'batteries-inside'], establishment: ['DE'] },
    });
    expect(evaluateEvidence('env-weee-registration', f).state).toBe('confirmed');
    expect(evaluateEvidence('env-batteries-epr', f).state).toBe('confirmed');
    expect(evaluateEvidence('prod-safety', f).state).toBe('confirmed');
    expect(evaluateEvidence('corp-registration', f).state).toBe('confirmed');
    expect(evaluateEvidence('tax-vat-registration', f).state).toBe('likely');
  });

  it('customers and channels set the facts the Operations card used to set', () => {
    expect(facts({ customers: 'consumers', channels: ['own-site'] })).toMatchObject({ consumer_sales: true, online_sales: true });
    expect(facts({ customers: 'both' })).toMatchObject({ consumer_sales: true, business_sales: true });
    expect(facts({ channels: ['marketplaces'] }).online_sales).toBe(true);
  });

  it('never turns an unchosen customer group or channel into a No', () => {
    const f = facts({ customers: 'businesses', channels: ['stores', 'direct'] });
    expect(f.business_sales).toBe(true);
    expect(f.consumer_sales).toBeUndefined();
    expect(f.online_sales).toBeUndefined();
    expect(facts({ customers: 'not-sure', channels: ['not-sure'] })).toEqual({ eu_market: true });
  });

  it('ignores malformed details', () => {
    expect(factsFromAnswers({ markets: ['US'], details: 'x' })).toEqual({});
    expect(factsFromAnswers({ markets: ['US'], details: { offering: 'physical', eprProducts: [1, null] } })).toEqual({});
  });
});

// ─── Feedback CW-F04/F06 (19.11.2026): eine Zeile je Rechtsgrundlage und Phase ─
describe('rows per legal source and phase (CW-F04)', () => {
  const base = { offering: ['physical'], customers: 'consumers', channels: ['own-site'] };
  const rows = (a: { country?: string; markets: string[]; details: Record<string, unknown> }, domains: ComplianceDomain[]) => {
    const ph = countryPhases(a);
    const phase: Record<string, 'current' | 'planned'> = {};
    for (const c of [...ph.current, ...ph.planned]) phase[c] = ph.current.includes(c) ? 'current' : 'planned';
    for (const c of ph.seat) phase[c] ??= 'current';
    return generateRelevantSubdomains({
      countries: Object.keys(phase) as never, focusDomains: domains, facts: factsFromAnswers(a),
      perCountry: { phase, factsFor: (cs) => factsFromAnswers(a, cs), row: answeredQuestions(a.details), seat: ph.seat },
    }).filter((r) => r.focus);
  };
  const of = (rs: ReturnType<typeof rows>, id: string) => rs.filter((r) => r.id === id);

  // Beta-QA 29.11. und 11.12.2026: US-Verpackungs-EPR als Hinweis mit
  // Bundesstaatbezug und Quelle, ohne pauschale US-Pflicht.
  describe('US packaging programs are a hint per state, not a US-wide duty', () => {
    const P = [ComplianceDomain.PRODUCT];
    const us = (details: Record<string, unknown>, markets = ['US']) =>
      of(rows({ country: 'DE', markets, details: { ...base, establishment: ['DE'], packaging: ['shipping'], ...details } }, P), 'prod-epr').filter((r) => r.markets.includes('US'));

    it('a seller of physical goods to US consumers gets one open hint row', () => {
      const [row, ...rest] = us({});
      expect(rest).toEqual([]);
      expect(row.markets).toEqual(['US']);
      expect(row.label).toBe('Packaging programs in individual US states');
      expect(row.hint).toBe(true);
      expect(row.evidence.state).toBe('open');
      expect(row.evidence.decides).toEqual(['us_state_programs']);
      expect(row.evidence.ask).toBeUndefined();
      expect(row.scope).toBeUndefined();
      expect(row.source).toBe('State packaging producer-responsibility programs');
      expect(`${row.source} ${row.description}`).not.toMatch(/federal/i);
    });

    it('names the state agencies and claims neither an amount nor a date', () => {
      const [row] = us({});
      expect(row.sourceLinks?.map((l) => l.label)).toEqual(['Oregon DEQ', 'CalRecycle (SB 54)', 'Washington Ecology']);
      expect(row.sourceLinks?.every((l) => /^https:\/\/[a-z.]+\.(gov)\//.test(l.url))).toBe(true);
      expect(row.penalty).toBeUndefined();
      expect(row.penaltyMaxEur).toBeUndefined();
      expect(row.appliesFrom).toBeUndefined();
      expect(row.description).toContain('depends on the state, the packaging, your role and possible exceptions');
    });

    it('stays separate from the German rows and leaves them as they were', () => {
      const all = of(rows({ country: 'TR', markets: ['DE', 'US'], details: { ...base, establishment: ['TR'], packaging: ['shipping'] } }, P), 'prod-epr');
      expect(all.map((r) => r.markets.join('+')).filter((m) => m !== 'TR').sort()).toEqual(['DE', 'US']);
      const de = all.find((r) => r.markets[0] === 'DE')!;
      expect(de.hint).toBeUndefined();
      expect(de.source).toBe('VerpackDG § 6 (LUCID)');
    });

    it('a purely digital offer gets no US packaging row', () => {
      expect(us({ offering: ['digital'], packaging: undefined })).toEqual([]);
    });
  });

  // Rueckmeldung der Mitgruenderin, 06.12.2026: deutsche Verpackungs-EPR in
  // vier Schritten, jeder mit eigener Fundstelle.
  describe('German packaging EPR in its steps', () => {
    const P = [ComplianceDomain.PRODUCT];
    const STEPS = ['prod-epr', 'prod-epr-system-participation', 'prod-epr-volume-reporting', 'prod-epr-authorized-representative'];
    const sources = (rs: ReturnType<typeof rows>) => Object.fromEntries(rs.filter((r) => STEPS.includes(r.id)).map((r) => [r.id, r.source]));

    it('a seller without a German establishment gets all four rows', () => {
      const rs = rows({ country: 'TR', markets: ['DE'], details: { ...base, establishment: ['TR'], packaging: ['shipping'] } }, P).filter((r) => r.markets.includes('DE'));
      expect(sources(rs)).toEqual({
        'prod-epr': 'VerpackDG § 6 (LUCID)',
        'prod-epr-system-participation': 'VerpackDG § 7',
        'prod-epr-volume-reporting': 'VerpackDG § 9',
        'prod-epr-authorized-representative': 'EU PPWR 2025/40 Art. 45(3) · VerpackDG § 5 Abs. 2 · Reg. (EU) 2026/2859',
      });
      const reg = of(rs, 'prod-epr')[0];
      expect(reg.label).toBe('Registration in the LUCID packaging register');
      expect(reg.labelKey).toBe('prod-epr.DE');
      // § 66 Abs. 1 Nr. 1, 3 und 7 i.V.m. Abs. 3 (Angabe der Mitgruenderin, 06.12.2026).
      const ceiling = (id: string) => { const c = of(rs, id)[0].penaltyCeiling; return c?.kind === 'amount' ? [c.value, c.basis] : c; };
      expect(ceiling('prod-epr')).toEqual([100000, 'VerpackDG § 66 Abs. 3 i.V.m. Abs. 1 Nr. 1 (Registrierung)']);
      expect(ceiling('prod-epr-system-participation')).toEqual([200000, 'VerpackDG § 66 Abs. 3 i.V.m. Abs. 1 Nr. 3 (Systembeteiligungspflicht)']);
      expect(ceiling('prod-epr-volume-reporting')).toEqual([10000, 'VerpackDG § 66 Abs. 3 i.V.m. Abs. 1 Nr. 7 (Mengenmeldung)']);
      // Beim Bevollmaechtigten kein pauschaler Betrag.
      expect(of(rs, 'prod-epr-authorized-representative')[0].penaltyCeiling).toBeUndefined();
      // Klarstellung der Mitgruenderin, 06.12.2026: "Applies" je Pflicht. Ob der
      // Nutzer fuer die Verpackung in Deutschland Hersteller ist, sagen die
      // Antworten heute nicht — keine Zeile ist bestaetigt, und jede nennt
      // genau die Punkte, die sie entscheiden.
      const decides = (id: string) => { const e = of(rs, id)[0].evidence; expect(e.state, id).toBe('likely'); return e.decides; };
      expect(decides('prod-epr')).toEqual(['producer_role']);
      expect(decides('prod-epr-system-participation')).toEqual(['producer_role', 'system_participation']);
      expect(decides('prod-epr-volume-reporting')).toEqual(['producer_role', 'system_participation']);
      expect(decides('prod-epr-authorized-representative')).toEqual(['producer_role', 'direct_end_user_sales']);
    });

    it('the packaging activity does not decide the German rows: packaged import goods get the same open point', () => {
      for (const packaging of [['packaged'], ['repack', 'shipping'], undefined]) {
        const rs = rows({ country: 'TR', markets: ['DE'], details: { ...base, establishment: ['TR'], ...(packaging ? { packaging } : {}) } }, P);
        expect(of(rs, 'prod-epr')[0].evidence, String(packaging)).toMatchObject({ state: 'likely', decides: ['producer_role'] });
      }
    });

    it('names only what is missing: an unanswered seat stays open on the representative row, an unknown customer group on the others', () => {
      const noSeat = rows({ country: 'TR', markets: ['DE'], details: { ...base, packaging: ['shipping'] } }, P);
      expect(of(noSeat, 'prod-epr-authorized-representative')[0].evidence.decides).toEqual(['establishment', 'producer_role', 'direct_end_user_sales']);
      const b2b = rows({ country: 'TR', markets: ['DE'], details: { ...base, customers: 'businesses', establishment: ['TR'], packaging: ['shipping'] } }, P);
      expect(of(b2b, 'prod-epr')[0].evidence.decides).toEqual(['consumer_sales', 'producer_role']);
    });

    it('"no packaging" stays its own open point', () => {
      const rs = rows({ country: 'TR', markets: ['DE'], details: { ...base, establishment: ['TR'], packaging: ['none'] } }, P);
      expect(of(rs, 'prod-epr-system-participation')[0].evidence).toMatchObject({ state: 'open', decides: ['packaging_none'] });
    });

    it('other countries keep the general open point', () => {
      const rs = rows({ country: 'TR', markets: ['FR'], details: { ...base, establishment: ['TR'], packaging: ['shipping'] } }, P);
      expect(of(rs, 'prod-epr')[0].evidence).toMatchObject({ state: 'likely', decides: ['packaging_assessment'] });
    });

    it('established in Germany: no authorized representative row', () => {
      const rs = rows({ country: 'DE', markets: ['DE'], details: { ...base, establishment: ['DE'] } }, P);
      expect(of(rs, 'prod-epr-authorized-representative')).toEqual([]);
      expect(of(rs, 'prod-epr-system-participation')).toHaveLength(1);
    });

    it('other countries get no German step and keep their own EPR row', () => {
      const rs = rows({ country: 'TR', markets: ['FR', 'NL'], details: { ...base, establishment: ['TR'] } }, P);
      for (const id of STEPS.slice(1)) expect(of(rs, id), id).toEqual([]);
      expect(of(rs, 'prod-epr').length).toBeGreaterThan(0);
      for (const r of of(rs, 'prod-epr')) expect(r.label).toBe('Extended Producer Responsibility (EPR)');
    });

    it('the collected list (dashboard) follows the same rule', () => {
      const ids = (cs: string[]) => generateRelevantSubdomains({ countries: cs as never, focusDomains: P }).map((r) => r.id);
      expect(ids(['FR'])).not.toContain('prod-epr-system-participation');
      expect(ids(['DE'])).toContain('prod-epr-system-participation');
    });
  });

  // Rueckmeldung der Mitgruenderin, 06.12.2026: Art. 24 Abs. 4 ist eine eigene
  // Zeile mit festem Termin und trifft, wer Verkaufsverpackungen befuellt.
  describe('PPWR Art. 24(4): empty space in sales packaging', () => {
    const P = [ComplianceDomain.PRODUCT];
    const ID = 'prod-packaging-sales-empty-space';
    const de = (packaging?: string[]) => rows({ country: 'DE', markets: ['DE'], details: { ...base, establishment: ['DE'], ...(packaging ? { packaging } : {}) } }, P);

    it('is its own row with the fixed date, separate from the 50% cap', () => {
      const rs = de(['repack']);
      const [row] = of(rs, ID);
      expect(row.source).toBe('EU PPWR 2025/40 Art. 24(4) (sales packaging)');
      expect(row.appliesFrom).toBe('2028-02-12');
      expect(row.appliesFromConditional).toBeUndefined();
      const [cap] = of(rs, 'prod-packaging-empty-space');
      expect(cap.source).toContain('Art. 24(1)');
      expect(cap.appliesFromConditional).toBe(true);
      // Fuer Deutschland ist kein Betrag belegt, also wird keiner gezeigt.
      expect(row.penaltyCeiling).toBeUndefined();
    });

    it('names the one open point: whether the user fills the sales packaging', () => {
      // "Pack or repack" allein sagt das nicht (Klarstellung der Mitgruenderin).
      for (const packaging of [['repack'], ['repack', 'shipping'], ['packaged'], ['empty'], ['not-sure'], undefined]) {
        const [row] = of(de(packaging), ID);
        expect(row.evidence.decides, String(packaging)).toEqual(['sales_packaging_filling']);
        expect(row.evidence.state, String(packaging)).not.toBe('confirmed');
      }
      expect(of(de(['none']), ID)[0].evidence).toMatchObject({ state: 'open', decides: ['packaging_none'] });
    });

    it('is dropped only when the user adds nothing but separate shipping packaging', () => {
      expect(of(de(['shipping']), ID)).toEqual([]);
      expect(of(de(['packaged', 'shipping']), ID)).toEqual([]);
      expect(of(de(['shipping']), 'prod-packaging-empty-space')).toHaveLength(1);
    });
  });

  // Wizard-Fragen nach der Rueckmeldung der Mitgruenderin, 06.12.2026.
  describe('the targeted sales packaging answer (PPWR Art. 24(4) and (5))', () => {
    const P = [ComplianceDomain.PRODUCT];
    const ID = 'prod-packaging-sales-empty-space';
    const CAP = 'prod-packaging-empty-space';
    const de = (d: Record<string, unknown>) => rows({ country: 'DE', markets: ['DE'], details: { ...base, establishment: ['DE'], ...d } }, P);

    it('"we fill the sales packaging" carries the row, with the fixed date', () => {
      for (const salesPackaging of ['fill', 'both']) {
        const [row] = of(de({ packaging: ['repack'], salesPackaging }), ID);
        expect(row.evidence, salesPackaging).toEqual({ state: 'confirmed', supports: ['physical_goods', 'eu_market', 'packaging_repack', 'sales_packaging_filled'], decides: [] });
        expect(row.appliesFrom).toBe('2028-02-12');
      }
    });

    it('"only separate shipping packaging" and "neither" drop the row', () => {
      expect(of(de({ packaging: ['repack'], salesPackaging: 'shipping-only' }), ID)).toEqual([]);
      expect(of(de({ packaging: ['packaged'], salesPackaging: 'neither' }), ID)).toEqual([]);
    });

    it('"not sure" keeps the one open point', () => {
      expect(of(de({ packaging: ['repack'], salesPackaging: 'not-sure' }), ID)[0].evidence).toMatchObject({ state: 'likely', decides: ['sales_packaging_filling'] });
    });

    it('the same packaging also used for shipping: the 50% cap row is dropped and the reason stands on the Art. 24(4) row', () => {
      const rs = de({ packaging: ['repack'], salesPackaging: 'fill', salesPackagingAlsoShipping: 'yes' });
      expect(of(rs, CAP)).toEqual([]);
      expect(of(rs, ID)[0].evidence.supports).toContain('sales_packaging_also_shipping');
    });

    it('a separate shipping carton keeps the 50% cap row: paragraph 1 is checked on its own', () => {
      expect(of(de({ packaging: ['repack', 'shipping'], salesPackaging: 'fill', salesPackagingAlsoShipping: 'yes' }), CAP)).toHaveLength(1);
      expect(of(de({ packaging: ['repack'], salesPackaging: 'both', salesPackagingAlsoShipping: 'yes' }), CAP)).toHaveLength(1);
      expect(of(de({ packaging: ['repack'], salesPackaging: 'fill', salesPackagingAlsoShipping: 'no' }), CAP)).toHaveLength(1);
      expect(of(de({ packaging: ['repack'], salesPackaging: 'fill', salesPackagingAlsoShipping: 'not-sure' }), CAP)).toHaveLength(1);
    });
  });

  describe('an explicit no drops the WEEE and battery rows', () => {
    const E = [ComplianceDomain.ENVIRONMENT];
    const de = (eprProducts: string[]) => rows({ country: 'DE', markets: ['DE'], details: { ...base, establishment: ['DE'], eprProducts } }, E);

    it('per category, and only on the explicit answer', () => {
      const no = de(['no-electronics', 'no-batteries', 'other']);
      expect(of(no, 'env-weee-registration')).toEqual([]);
      expect(of(no, 'env-batteries-epr')).toEqual([]);
      const half = de(['no-electronics', 'batteries-inside']);
      expect(of(half, 'env-weee-registration')).toEqual([]);
      expect(of(half, 'env-batteries-epr')[0].evidence.state).toBe('confirmed');
    });

    it('"Other physical products" and "not sure" are no: the rows stay as open points', () => {
      for (const epr of [['other'], ['not-sure'], []]) {
        const rs = de(epr);
        expect(of(rs, 'env-weee-registration')[0].evidence, String(epr)).toMatchObject({ state: 'open', decides: ['electronics'] });
        expect(of(rs, 'env-batteries-epr')[0].evidence, String(epr)).toMatchObject({ state: 'open', decides: ['batteries'] });
      }
    });

    it('a yes of the same category wins over a contradicting no', () => {
      expect(factsFromAnswers({ markets: ['DE'], details: { eprProducts: ['electronics', 'no-electronics'] } }).electronics).toBe(true);
      expect(factsFromAnswers({ markets: ['DE'], details: { eprProducts: ['no-batteries'] } })).toMatchObject({ batteries: false });
      expect(factsFromAnswers({ markets: ['DE'], details: { eprProducts: ['no-batteries'] } }).physical_goods).toBeUndefined();
    });
  });

  it('a US-only seller gets US sales tax — not "VAT" with a link to the EU VAT Directive', () => {
    const [vat, ...rest] = of(rows({ country: 'US', markets: ['US'], details: { ...base, establishment: ['US'] } }, [ComplianceDomain.TAX]), 'tax-vat-registration');
    expect(rest).toEqual([]);
    expect(vat.label).toBe('US Sales Tax (state level)');
    expect(vat.labelKey).toBe('tax-vat-registration.US');
    expect(vat.source).toBe('State economic-nexus rules (post-Wayfair)');
    expect(vat.sourceUrl).toBeUndefined();
    expect(vat.celex).toBeUndefined();
    // CW-F06: der Sitz ist bekannt und wird nicht noch einmal erfragt.
    expect(vat.evidence).toEqual({ state: 'likely', supports: ['online_sales'], decides: ['establishment_assessment'] });
  });

  it('UK and Italy: each country cites its own act; only the EU row links EUR-Lex and names what the link opens', () => {
    const vat = of(rows({ country: 'UK', markets: ['UK', 'IT'], details: base }, [ComplianceDomain.TAX]), 'tax-vat-registration');
    expect(vat.map((r) => [r.markets.join('+'), r.source, r.sourceUrl ? r.sourceUrlLabel : null])).toEqual([
      ['UK', 'UK VATA 1994 §3', null],
      ['IT', 'Testo unico IVA (D.Lgs. 10/2026), vorher DPR 633/1972 Art. 35', 'EU VAT Directive 2006/112/EC'],
    ]);
    // Sitz unbekannt: die Frage bleibt.
    expect(vat[0].evidence.decides).toEqual(['establishment']);
    expect(new Set(vat.map((r) => r.key)).size).toBe(2);
  });

  it('Türkiye → Germany, US, Italy: four rows, none cites another country, no row carries a deadline', () => {
    const vat = of(rows({ country: 'TR', markets: ['TR'], details: { ...base, establishment: ['TR'], plannedMarkets: ['DE', 'US', 'IT'] } }, [ComplianceDomain.TAX]), 'tax-vat-registration');
    expect(vat.map((r) => [r.markets.join('+'), r.phase, r.source, r.dueDays ?? null])).toEqual([
      ['TR', 'current', 'KDV Kanunu No. 3065', null],
      ['DE', 'planned', 'UStG §18', null],
      ['US', 'planned', 'State economic-nexus rules (post-Wayfair)', null],
      ['IT', 'planned', 'Testo unico IVA (D.Lgs. 10/2026), vorher DPR 633/1972 Art. 35', null],
    ]);
  });

  it('US today, Germany and France planned: the US row is not carried by a planned EU market', () => {
    const all = rows({ country: 'US', markets: ['US'], details: { ...base, establishment: ['US'], plannedMarkets: ['DE', 'FR'] } }, [ComplianceDomain.PRODUCT]);
    const safety = of(all, 'prod-safety');
    expect(safety.map((r) => [r.markets.join('+'), r.phase, r.source, r.evidence.state, r.evidence.supports.includes('eu_market')])).toEqual([
      ['US', 'current', 'CPSA / CPSC recall rules', 'likely', false],
      ['DE+FR', 'planned', 'EU GPSR 2023/988', 'confirmed', true],
    ]);
    // In der US-Zeile entscheidet "verkauft in die EU" nichts.
    expect(safety[0].evidence.decides).toEqual([]);
    expect(safety[0].sourceUrl).toBeUndefined();
    // Die EU-Verpackungsverordnung bekommt keine US-Zeile.
    expect(of(all, 'prod-packaging-conformity').flatMap((r) => r.markets)).toEqual(['DE', 'FR']);
  });

  it('a non-EU country without an entry of its own does not inherit the EU act', () => {
    const terms = of(rows({ country: 'US', markets: ['US'], details: base }, [ComplianceDomain.LEGAL]), 'legal-consumer-terms');
    expect(terms).toHaveLength(1);
    expect(terms[0].scope).toBe('placeholder');
    expect(terms[0].source).toBeUndefined();
    expect(terms[0].sourceUrl).toBeUndefined();
  });

  it('S18 (CW-F06): "No packaging" is an answer — not asked again, not an exemption', () => {
    const s18 = { country: 'FR', markets: ['FR'], details: { ...base, establishment: ['FR'], packaging: ['none'] } };
    const epr = of(rows(s18, [ComplianceDomain.PRODUCT]), 'prod-epr')[0];
    expect(epr.evidence.state).toBe('open');
    expect(epr.evidence.decides).toEqual(['packaging_none']);
    // Eine andere Antwort beantwortet die Frage, bestaetigt aber nichts.
    const packed = of(rows({ ...s18, details: { ...s18.details, packaging: ['packaged'] } }, [ComplianceDomain.PRODUCT]), 'prod-epr')[0];
    expect(packed.evidence).toEqual({ state: 'likely', supports: ['physical_goods', 'consumer_sales', 'packaging_packaged'], decides: ['packaging_assessment'] });
    // "Nicht sicher" ist keine Antwort.
    expect(answeredQuestions({ packaging: ['not-sure'], establishment: ['not-sure'] }).answered.size).toBe(0);
  });

  it('T02 — a seat-only country gets only the checks that hang on the seat, marked as such; no UK VAT row', () => {
    const all = rows({ markets: ['DE'], details: { ...base, establishment: ['UK'], goals: ['check'] } }, [ComplianceDomain.TAX, ComplianceDomain.CORPORATE, ComplianceDomain.PRODUCT]);
    const uk = all.filter((r) => r.markets.includes('UK'));
    expect(uk.length).toBeGreaterThan(0);
    for (const r of uk) {
      expect(r.basis, r.id).toBe('establishment');
      expect(r.markets, r.id).toEqual(['UK']);
      expect(EVIDENCE_RULES[r.id].requires, r.id).toContain('established_in_market');
    }
    expect(uk.map((r) => r.id)).not.toContain('tax-vat-registration');
    // Die deutschen Zeilen sind Absatzmarkt-Zeilen ohne Kennzeichen.
    const de = of(all, 'tax-vat-registration');
    expect(de.map((r) => [r.markets.join('+'), r.basis])).toEqual([['DE', undefined]]);
  });

  it('no row carries a filing rhythm or "typical days", and a penalty only with its cited basis', () => {
    const all = rows({ country: 'DE', markets: ['DE', 'FR', 'UK', 'US', 'TR'], details: { ...base, establishment: ['DE'] } }, Object.values(ComplianceDomain));
    expect(all.length).toBeGreaterThan(20);
    for (const r of all) {
      expect([r.due, r.dueDays], r.key).toEqual([undefined, undefined]);
      if (r.penalty || r.penaltyMaxEur != null) expect(r.penaltyCeiling?.basis, r.key).toBeTruthy();
    }
    // Die belegte Obergrenze bleibt.
    expect(of(all, 'tax-vat-registration').find((r) => r.markets.includes('DE'))!.penaltyCeiling?.basis).toBe('AO § 152 Abs. 10');
  });

  // Beta-QA 29.11.2026 (S4, T04, T13): "US batteries" und "US WEEE" standen ohne
  // Quelle unter "Applies", dazu "US EORI" und "US REACH".
  describe('rows without a legal source for their country', () => {
    const us = { country: 'US', markets: ['US'], details: { ...base, establishment: ['US'], eprProducts: ['electronics', 'batteries-inside'], packaging: ['packaged'] } };
    const all = [ComplianceDomain.ENVIRONMENT, ComplianceDomain.LOGISTICS, ComplianceDomain.PRODUCT];

    it('EU regimes are not mirrored onto a non-EU market: no US WEEE, US REACH or US EORI row', () => {
      const ids = rows(us, all).map((r) => r.id);
      for (const id of ['env-weee-registration', 'env-reach-substances', 'log-eori']) expect(ids, id).not.toContain(id);
      // Die EU-Zeilen selbst bleiben.
      const de = rows({ ...us, markets: ['US', 'DE'] }, all);
      for (const id of ['env-weee-registration', 'env-reach-substances', 'log-eori']) expect(of(de, id).flatMap((r) => r.markets), id).toEqual(['DE']);
      // Ein Nicht-EU-Land mit eigenem Eintrag behaelt seine Zeile.
      expect(of(rows({ country: 'UK', markets: ['UK'], details: { ...base, establishment: ['UK'] } }, all), 'log-eori').map((r) => r.markets)).toEqual([['UK']]);
    });

    it('a row without a source is never "applies" or "likely": it stays open — missing coverage, not a question to the user', () => {
      const sourceless = rows(us, all).filter((r) => r.scope === 'placeholder');
      expect(sourceless.map((r) => r.id)).toContain('env-batteries-epr');
      for (const r of sourceless) {
        expect(r.source, r.id).toBeUndefined();
        expect(r.evidence.state, r.id).toBe('open');
        expect(r.evidence.decides, r.id).not.toContain('national_rule');
      }
      // Dieselben Antworten tragen die EU-Zeile mit Quelle weiterhin.
      const eu = of(rows({ ...us, markets: ['US', 'DE'] }, all), 'env-batteries-epr').find((r) => r.markets.includes('DE'))!;
      expect([eu.evidence.state, eu.evidence.decides, !!eu.source]).toEqual(['confirmed', [], true]);
    });
  });

  it('without perCountry the collected row stays as it was (dashboard)', () => {
    const old = generateRelevantSubdomains({ countries: ['DE', 'US'] as never, focusDomains: [ComplianceDomain.TAX] }).filter((r) => r.id === 'tax-vat-registration');
    expect(old).toHaveLength(1);
    expect(old[0].key).toBeUndefined();
  });
});

describe('Lagerland: Absatzmarkt ausserhalb der Pruefung (Beta-Befund EPR, 05.12.2026)', () => {
  it('nennt einen heutigen Markt, der nicht geprueft wird, nicht "kein Absatzmarkt"', () => {
    // US-Unternehmen, verkauft heute in den USA, plant Deutschland, Ziel ist die Expansion.
    const a = assessmentOf({ country: 'US', markets: ['US'], details: { goals: ['expanding'], plannedMarkets: ['DE'], stock: ['US'], establishment: ['US'] } });
    const us = a.storage.locations.find((l) => l.country === 'US')!;
    expect([us.also_market, us.market_outside_check]).toEqual([false, true]);
    expect(a.assessed).toEqual({ current: [], planned: ['DE'], seat: [] });
    // Ein Land, in dem gar nicht verkauft wird, bleibt "kein Absatzmarkt".
    const b = assessmentOf({ country: 'US', markets: ['US'], details: { plannedMarkets: ['DE'], stock: ['NL'] } });
    const nl = b.storage.locations.find((l) => l.country === 'NL')!;
    expect([nl.also_market, nl.market_outside_check]).toEqual([false, false]);
  });
});

// ─── Beta-Feedback EPR (05.12.2026), Schritt 3 ───────────────────────────────
describe('EPR feedback: known packaging answer and conditional start dates', () => {
  const facts = { physical_goods: true, consumer_sales: true, eu_market: true };

  it('names the packaging answer in the explanation instead of asking for it again', () => {
    const row = answeredQuestions({ packaging: ['shipping'] });
    expect(row.packagingAnswers).toEqual(['packaging_shipping']);
    const e = evaluateEvidence('prod-epr', facts, row);
    expect(e.supports).toEqual(['physical_goods', 'consumer_sales', 'packaging_shipping']);
    // Die Antwort belegt nichts: die Stufe bleibt "likely", offen bleibt die Pruefung je Markt.
    expect(e.state).toBe('likely');
    expect(e.decides).toEqual(['packaging_assessment']);
  });

  it('a packaging answer alone carries no stage', () => {
    const e = evaluateEvidence('prod-epr', { eu_market: true }, answeredQuestions({ packaging: ['shipping'] }));
    expect(e.state).toBe('open');
  });

  it('"no packaging" and "not sure" add nothing to the explanation', () => {
    expect(answeredQuestions({ packaging: ['none'] }).packagingAnswers).toEqual([]);
    expect(answeredQuestions({ packaging: ['not-sure'] }).packagingAnswers).toEqual([]);
    expect(evaluateEvidence('prod-epr', facts, { ...answeredQuestions({ packaging: ['none'] }) }).supports).toEqual(['physical_goods', 'consumer_sales']);
  });

  it('PPWR Art. 6, 7 and 24 carry a conditional start; Art. 25 and 29 a fixed one', () => {
    const rows = generateRelevantSubdomains({ countries: ['DE'], focusDomains: [ComplianceDomain.PRODUCT] });
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    for (const id of ['prod-packaging-recycled-content', 'prod-packaging-recyclability', 'prod-packaging-empty-space']) {
      expect(byId[id]?.appliesFrom, id).toBe('2030-01-01');
      expect(byId[id]?.appliesFromConditional, id).toBe(true);
    }
    for (const id of ['prod-packaging-format-bans', 'prod-packaging-reuse-targets']) {
      expect(byId[id]?.appliesFromConditional ?? false, id).toBe(false);
    }
    // Die Bedingung gilt fuer den genannten Absatz, nicht fuer den ganzen
    // Artikel (Art. 24 Abs. 4 hat einen festen Termin): die Zeile nennt ihn.
    expect(byId['prod-packaging-recyclability'].source).toContain('Art. 6(3)');
    expect(byId['prod-packaging-recycled-content'].source).toContain('Art. 7(1)');
    expect(byId['prod-packaging-empty-space'].source).toContain('Art. 24(1)');
  });
});

describe('German packaging EPR: the follow-up answers at the row (decision table of 06.12.2026)', () => {
  const facts = { physical_goods: true, consumer_sales: true, established_in_market: false } as const;
  const row = (inputs: Record<string, string>, extra: Record<string, unknown> = {}) => ({
    ...answeredQuestions({ packaging: ['packaged', 'shipping'], establishment: ['FR'], ruleInputs: inputs, ...extra }),
    markets: ['DE'], euRow: true,
  });
  const ev = (id: string, inputs: Record<string, string>, extra: Record<string, unknown> = {}) => evaluateEvidence(id, facts, row(inputs, extra));

  it('asks for the origin of each packaging before anything is confirmed', () => {
    const e = ev('prod-epr', {});
    expect(e.state).toBe('likely');
    expect(e.decides).toEqual(['producer_role']);
    expect(e.ask).toEqual(['product_packaging', 'shipping_packaging']);
  });

  it('own sales packaging first made available here: producer, LUCID row applies', () => {
    const e = ev('prod-epr', { 'epr-de.product_packaging': 'own_packaging', 'epr-de.shipping_packaging': 'bought_complete_de' });
    expect(e.state).toBe('confirmed');
    expect(e.supports).toContain('epr_producer_product');
    expect(e.supports).not.toContain('epr_producer_shipping');
    // Die Rolle steht fest: jetzt (und erst jetzt) die Frage nach einer bestehenden Registrierung.
    expect(e.ask).toEqual(['reg_lucid']);
  });

  it('packaged goods from a German supplier, resold unchanged: not the producer for it, row stays visible and open', () => {
    const e = ev('prod-epr', { 'epr-de.product_packaging': 'german_supplier', 'epr-de.shipping_packaging': 'bought_complete_de' });
    expect(e.state).toBe('open');
    expect(e.supports).toContain('epr_not_producer');
    expect(e.decides).toEqual([]);
  });

  it('adding shipping packaging alone says nothing: the shipping question stays open', () => {
    const e = ev('prod-epr', { 'epr-de.product_packaging': 'german_supplier' });
    expect(e.state).toBe('likely');
    expect(e.decides).toEqual(['producer_role']);
    expect(e.ask).toEqual(['shipping_packaging']);
  });

  it('a third party handles a step: only the responsibility that is actually unclear stays open', () => {
    // Die Versandverpackung traegt die Rolle; die Produktverpackung bleibt fuer sich offen.
    expect(ev('prod-epr', { 'epr-de.product_packaging': 'third_party', 'epr-de.shipping_packaging': 'own_made' }).state).toBe('confirmed');
    // Ein Ja neben einem Dritten gilt fuer den Teil, den es beschreibt.
    expect(ev('prod-epr', { 'epr-de.product_packaging': 'imported,third_party', 'epr-de.shipping_packaging': 'bought_complete_de' }).state).toBe('confirmed');
    const open = ev('prod-epr', { 'epr-de.product_packaging': 'third_party', 'epr-de.shipping_packaging': 'not_sure' });
    expect(open.state).toBe('likely');
    expect(open.decides).toEqual(['producer_role_third_party']);
    expect(open.ask).toBeUndefined();
  });

  it('per packaging: unchanged goods from a German supplier stay a no next to an own shipping box', () => {
    const e = ev('prod-epr', { 'epr-de.product_packaging': 'german_supplier', 'epr-de.shipping_packaging': 'own_made' });
    expect(e.state).toBe('confirmed');
    expect(e.supports).toEqual(expect.arrayContaining(['epr_producer_shipping', 'epr_product_not_producer']));
    expect(e.supports).not.toContain('epr_producer_product');
  });

  it('own brand: two follow-ups decide the micro-enterprise exception', () => {
    const base = { 'epr-de.product_packaging': 'german_supplier', 'epr-de.shipping_packaging': 'own_brand' };
    const first = ev('prod-epr', base);
    expect(first.state).toBe('likely');
    expect(first.ask).toEqual(['micro_enterprise']);
    expect(ev('prod-epr', { ...base, 'epr-de.micro_enterprise': 'yes' }).ask).toEqual(['supplier_same_state']);
    // Zweimal Ja: die Rolle liegt beim Lieferanten. Keine pauschale Befreiung — die Zeile bleibt.
    const exception = ev('prod-epr', { ...base, 'epr-de.micro_enterprise': 'yes', 'epr-de.supplier_same_state': 'yes' });
    expect(exception.state).toBe('open');
    expect(exception.supports).toEqual(expect.arrayContaining(['epr_micro_exception', 'epr_not_producer']));
    // Ein bestaetigtes Nein schliesst die Ausnahme aus: regulaere Zuordnung. Die zweite Frage entfaellt.
    const regular = ev('prod-epr', { ...base, 'epr-de.micro_enterprise': 'no' });
    expect(regular.state).toBe('confirmed');
    expect(regular.supports).toContain('epr_producer_shipping');
    expect(ev('prod-epr', { ...base, 'epr-de.micro_enterprise': 'yes', 'epr-de.supplier_same_state': 'no' }).state).toBe('confirmed');
    // Nicht sicher: nur diese Angabe bleibt offen.
    const unsure = ev('prod-epr', { ...base, 'epr-de.micro_enterprise': 'yes', 'epr-de.supplier_same_state': 'not_sure' });
    expect(unsure.state).toBe('likely');
    expect(unsure.decides).toEqual(['supplier_member_state']);
    expect(unsure.ask).toBeUndefined();
  });

  it('two descriptions of the shipping packaging that cannot both fit one packaging: one question', () => {
    const base = { 'epr-de.product_packaging': 'german_supplier', 'epr-de.shipping_packaging': 'own_brand,bought_complete_de' };
    expect(ev('prod-epr', base).ask).toEqual(['shipping_same']);
    // Unterschiedliche Verpackungen: getrennt bewerten, die Marken-Verpackung geht in die Ausnahmepruefung.
    expect(ev('prod-epr', { ...base, 'epr-de.shipping_same': 'different' }).ask).toEqual(['micro_enterprise']);
    const same = ev('prod-epr', { ...base, 'epr-de.shipping_same': 'not_sure' });
    expect(same.decides).toEqual(['shipping_same_packaging']);
    // Ein eigener Versandkarton neben Ware vom deutschen Lieferanten loest keine Rueckfrage aus.
    expect(ev('prod-epr', { 'epr-de.product_packaging': 'german_supplier', 'epr-de.shipping_packaging': 'own_made' }).ask).toEqual(['reg_lucid']);
  });

  it('no separate shipping packaging: no question about it', () => {
    const e = ev('prod-epr', {}, { packaging: ['packaged'] });
    expect(e.ask).toEqual(['product_packaging']);
  });

  it('system participation applies only once the responsibility for that very packaging is established', () => {
    const producer = { 'epr-de.product_packaging': 'imported', 'epr-de.shipping_packaging': 'own_made' };
    expect(ev('prod-epr-system-participation', producer).ask).toEqual(['packaging_types']);
    const shipping = ev('prod-epr-system-participation', { ...producer, 'epr-de.packaging_types': 'sales,shipping_distance' });
    expect(shipping.state).toBe('confirmed');
    expect(shipping.supports).toContain('epr_system_shipping');
    // Hersteller nur fuer die Produktverpackung, der Versandkarton stammt von einem anderen:
    // die Versandverpackung loest nichts aus, die Verkaufsverpackung braucht den Katalog.
    const bought = { 'epr-de.product_packaging': 'imported', 'epr-de.shipping_packaging': 'bought_complete_de' };
    const sales = ev('prod-epr-volume-reporting', { ...bought, 'epr-de.packaging_types': 'sales,shipping_distance' });
    expect(sales.state).toBe('likely');
    expect(sales.decides).toEqual(['packaging_classification']);
    // Die Rolle fuer die Versandverpackung ist offen (Dritter): genau das bleibt offen.
    const third = ev('prod-epr-system-participation', { 'epr-de.product_packaging': 'imported', 'epr-de.shipping_packaging': 'third_party', 'epr-de.packaging_types': 'shipping_distance' });
    expect(third.state).toBe('likely');
    expect(third.decides).toEqual(['producer_role_third_party']);
    // Nie ein Nein: "nicht sicher" laesst den Punkt offen.
    expect(ev('prod-epr-system-participation', { ...producer, 'epr-de.packaging_types': 'not_sure' }).decides).toEqual(['system_participation']);
  });

  it('service packaging: the duty applies once the responsibility is established; open is only the prior participation', () => {
    const e = ev('prod-epr-system-participation', { 'epr-de.product_packaging': 'own_packaging', 'epr-de.shipping_packaging': 'bought_complete_de', 'epr-de.packaging_types': 'service' });
    expect(e.state).toBe('confirmed');
    expect(e.supports).toContain('epr_system_service');
    expect(e.decides).toEqual([]);
    // Ohne feststehende Verantwortung fuer diese Verpackung: offen.
    const open = ev('prod-epr-system-participation', { 'epr-de.product_packaging': 'third_party', 'epr-de.shipping_packaging': 'own_made', 'epr-de.packaging_types': 'service' });
    expect(open.state).toBe('likely');
    expect(open.decides).toEqual(['producer_role_third_party']);
  });

  it('authorized representative: producer role, direct sales to end users and no German establishment', () => {
    const producer = { 'epr-de.product_packaging': 'direct_from_abroad', 'epr-de.shipping_packaging': 'direct_from_abroad' };
    expect(ev('prod-epr-authorized-representative', producer).ask).toEqual(['direct_sales']);
    // Sitz FR (Hilfsfunktion oben): erst die Jahresmenge (VO (EU) 2026/2859).
    expect(ev('prod-epr-authorized-representative', { ...producer, 'epr-de.direct_sales': 'direct' }).ask).toEqual(['packaging_volume']);
    expect(ev('prod-epr-authorized-representative', { ...producer, 'epr-de.direct_sales': 'direct', 'epr-de.packaging_volume': '1t_or_more' }).state).toBe('confirmed');
    const reseller = ev('prod-epr-authorized-representative', { ...producer, 'epr-de.direct_sales': 'reseller' });
    expect(reseller.state).toBe('open');
    expect(reseller.supports).toContain('epr_via_reseller');
    // Ohne beantworteten Sitz bleibt er daneben offen.
    const noSeat = evaluateEvidence('prod-epr-authorized-representative', { physical_goods: true }, { ...answeredQuestions({ packaging: ['packaged'], ruleInputs: { ...producer, 'epr-de.direct_sales': 'direct' } }), markets: ['DE'], euRow: true });
    expect(noSeat.state).toBe('likely');
    expect(noSeat.decides).toContain('establishment');
  });

  // VO (EU) 2026/2859 (Hinweis der Fachpruefung vom 28.12.2026): fuer
  // Hersteller mit Sitz in einem anderen EU-Staat unter einer Tonne je
  // Kalenderjahr in Deutschland ausgesetzt bis 1.1.2032; Drittstaaten
  // unveraendert. Ohne Angabe weder Pflicht noch Befreiung annehmen.
  describe('authorized representative by seat and volume (Reg. (EU) 2026/2859)', () => {
    const producer = { 'epr-de.product_packaging': 'direct_from_abroad', 'epr-de.shipping_packaging': 'direct_from_abroad', 'epr-de.direct_sales': 'direct' };
    const rep = (establishment: string[], inputs: Record<string, string> = {}) => evaluateEvidence('prod-epr-authorized-representative', { physical_goods: true },
      { ...answeredQuestions({ establishment, packaging: ['packaged'], ruleInputs: { ...producer, ...inputs } }), markets: ['DE'], euRow: true });

    it('a French producer without an answer on the volume is asked, not assumed either way', () => {
      const e = rep(['FR']);
      expect(e.ask).toEqual(['packaging_volume']);
      expect(e.state).toBe('likely');
      expect(e.decides).toContain('packaging_volume_de');
      expect(e.supports).not.toContain('epr_rep_suspended');
    });

    it('700 kg: suspended, the row stays visible and open without further questions', () => {
      const e = rep(['FR'], { 'epr-de.packaging_volume': 'under_1t' });
      expect(e.state).toBe('open');
      expect(e.supports).toContain('epr_rep_suspended');
      expect(e.decides).not.toContain('packaging_volume_de');
      expect(e.ask).toBeUndefined();
      expect(e.answered).toContain('packaging_volume');
    });

    it('exactly 1,000 kg or more: the suspension does not apply', () => {
      const e = rep(['FR'], { 'epr-de.packaging_volume': '1t_or_more' });
      expect(e.supports).toContain('epr_rep_volume_1t');
      expect(e.supports).not.toContain('epr_rep_suspended');
      expect(e.decides).not.toContain('packaging_volume_de');
      expect(e.ask).toEqual(['reg_representative']);
    });

    it('"not sure" keeps exactly the volume open', () => {
      const e = rep(['FR'], { 'epr-de.packaging_volume': 'not_sure' });
      expect(e.state).toBe('likely');
      expect(e.decides).toContain('packaging_volume_de');
      expect(e.ask).toBeUndefined();
    });

    it('a US producer: unchanged, no volume question', () => {
      const e = rep(['US']);
      expect(e.ask).toEqual(['reg_representative']);
      expect(e.supports).toContain('epr_rep_non_eu');
      expect(e.decides).not.toContain('packaging_volume_de');
      // Auch eine Mengenangabe aendert fuer Drittstaaten nichts.
      expect(rep(['US'], { 'epr-de.packaging_volume': 'under_1t' }).supports).not.toContain('epr_rep_suspended');
    });

    it('seats in and outside the EU: open which company is the producer, no suspension', () => {
      const e = rep(['FR', 'US'], { 'epr-de.packaging_volume': 'under_1t' });
      expect(e.decides).toContain('producer_seat_eu');
      expect(e.supports).not.toContain('epr_rep_suspended');
    });

    it('a reseller answer still decides first; no volume question', () => {
      const e = rep(['FR'], { 'epr-de.direct_sales': 'reseller' });
      expect(e.ask).toBeUndefined();
      expect(e.supports).toContain('epr_via_reseller');
    });

    it('the other packaging duties do not change', () => {
      const a = answeredQuestions({ establishment: ['FR'], packaging: ['packaged'], ruleInputs: { ...producer, 'epr-de.packaging_volume': 'under_1t' } });
      const lucid = evaluateEvidence('prod-epr', { physical_goods: true, consumer_sales: true }, { ...a, markets: ['DE'], euRow: true });
      expect(lucid.supports).not.toContain('epr_rep_suspended');
      expect(lucid.ask ?? []).not.toContain('packaging_volume');
    });
  });

  it('other markets are untouched: the answers are stored for Germany only', () => {
    const e = evaluateEvidence('prod-epr', facts, { ...row({ 'epr-de.product_packaging': 'own_packaging' }), markets: ['FR'] });
    expect(e.ask).toBeUndefined();
    expect(e.state).toBe('likely');
  });
  // Vorgabe der Mitgruenderin (06.12.2026): bestehende Registrierungen nur fuer
  // Deutschland, je Pflicht getrennt; beim Wechsel getrennt fragen, was
  // uebernommen werden soll. Ein geplanter Wechsel erledigt nichts.
  describe('existing registrations and a change of provider', () => {
    const producer = { 'epr-de.product_packaging': 'own_packaging', 'epr-de.shipping_packaging': 'own_made' };

    it('is not asked while the role is open or lies with someone else', () => {
      expect(ev('prod-epr', {}).ask).not.toContain('reg_lucid');
      expect(ev('prod-epr', { 'epr-de.product_packaging': 'third_party', 'epr-de.shipping_packaging': 'third_party' }).ask ?? []).not.toContain('reg_lucid');
      expect(ev('prod-epr', { 'epr-de.product_packaging': 'german_supplier', 'epr-de.shipping_packaging': 'bought_complete_de' }).ask).toBeUndefined();
    });

    it('asks each duty on its own row', () => {
      expect(ev('prod-epr', producer).ask).toEqual(['reg_lucid']);
      const system = ev('prod-epr-system-participation', { ...producer, 'epr-de.packaging_types': 'shipping_distance' });
      expect(system.ask).toEqual(['reg_system']);
      // Eine Antwort zu LUCID sagt nichts ueber die Systembeteiligung.
      expect(ev('prod-epr-system-participation', { ...producer, 'epr-de.packaging_types': 'shipping_distance', 'epr-de.reg_lucid': 'in_place' }).ask).toEqual(['reg_system']);
    });

    it('asks who should handle it only when something is in place', () => {
      expect(ev('prod-epr', { ...producer, 'epr-de.reg_lucid': 'not_yet' }).ask).toBeUndefined();
      expect(ev('prod-epr', { ...producer, 'epr-de.reg_lucid': 'not_sure' }).ask).toBeUndefined();
      const have = ev('prod-epr', { ...producer, 'epr-de.reg_lucid': 'in_place' });
      expect(have.ask).toEqual(['switch_lucid']);
      expect(have.answered).toContain('reg_lucid');
      expect(have.supports).toContain('epr_reg_in_place');
    });

    it('a planned change of provider changes neither the classification nor anything else', () => {
      const before = ev('prod-epr', producer);
      const after = ev('prod-epr', { ...producer, 'epr-de.reg_lucid': 'in_place', 'epr-de.switch_lucid': 'switch' });
      expect(after.state).toBe(before.state);
      expect(after.decides).toEqual(before.decides);
      expect(after.supports).toContain('epr_reg_handover');
      expect(after.ask).toBeUndefined();
      expect(after.answered).toEqual(expect.arrayContaining(['reg_lucid', 'switch_lucid']));
      expect(ev('prod-epr', { ...producer, 'epr-de.reg_lucid': 'in_place', 'epr-de.switch_lucid': 'keep' }).supports).not.toContain('epr_reg_handover');
    });

    it('the representative row asks once role and direct sales are established', () => {
      const e = ev('prod-epr-authorized-representative', { ...producer, 'epr-de.direct_sales': 'direct', 'epr-de.packaging_volume': '1t_or_more' });
      expect(e.ask).toEqual(['reg_representative']);
    });
  });

});

// ─── Beta-Feedback 11.12.2026: Relevanzfilter, Marktplatz, Gruendung ─────────
describe('relevance filter, marketplace and planned formation (Beta feedback 11.12.2026)', () => {
  const rows = (a: { country?: string; markets: string[]; details: Record<string, unknown> }) => {
    const ph = countryPhases(a);
    const phase: Record<string, 'current' | 'planned'> = {};
    for (const c of [...ph.current, ...ph.planned]) phase[c] = ph.current.includes(c) ? 'current' : 'planned';
    for (const c of ph.seat) phase[c] ??= 'current';
    return generateRelevantSubdomains({
      countries: Object.keys(phase) as never, focusDomains: Object.values(ComplianceDomain), facts: factsFromAnswers(a),
      perCountry: { phase, factsFor: (cs) => factsFromAnswers(a, cs), row: answeredQuestions(a.details), seat: ph.seat },
    });
  };
  const GOODS = ['prod-safety', 'prod-epr', 'prod-packaging-conformity', 'env-batteries-epr', 'env-weee-registration', 'env-reach-substances', 'log-eori', 'log-customs-classification', 'log-intrastat'];
  const ids = (rs: ReturnType<typeof rows>) => new Set(rs.map((r) => r.id));

  it.each([['digital'], ['services'], ['digital', 'services']])('offering %s only: no packaging, battery, WEEE or customs row', (...offering) => {
    const got = ids(rows({ markets: ['DE'], details: { offering, customers: 'consumers', channels: ['own-site', 'marketplaces'] } }));
    for (const id of GOODS) expect(got.has(id), id).toBe(false);
    // Was nicht an Ware haengt, bleibt.
    expect(got.has('tax-vat-registration')).toBe(true);
  });

  it('physical or mixed offering keeps the goods rows; an undecided offering keeps them open', () => {
    for (const offering of [['physical'], ['physical', 'digital']]) {
      const got = ids(rows({ markets: ['DE'], details: { offering, customers: 'consumers', channels: ['own-site'] } }));
      expect(got.has('log-customs-classification'), offering.join()).toBe(true);
      expect(got.has('prod-safety'), offering.join()).toBe(true);
    }
    const undecided = rows({ markets: ['DE'], details: { offering: ['digital', 'deciding'], customers: 'consumers', channels: ['own-site'] } });
    const customs = undecided.find((r) => r.id === 'log-customs-classification')!;
    expect(customs.evidence.state).toBe('open');
    expect(customs.evidence.decides).toContain('physical_goods');
  });

  it('selling on marketplaces is not operating one', () => {
    const seller = factsFromAnswers({ markets: ['DE'], details: { offering: ['digital'], channels: ['marketplaces'] } });
    expect(seller.marketplace_operator).toBe(false);
    // Der Marktplatzkanal allein macht keinen Warenfall.
    expect(seller.physical_goods).toBe(false);
    expect(factsFromAnswers({ markets: ['DE'], details: { channels: ['operating', 'own-site'] } }).marketplace_operator).toBe(true);
    for (const channels of [[], ['own-site', 'deciding'], ['not-sure']]) {
      expect(factsFromAnswers({ markets: ['DE'], details: { channels } }).marketplace_operator, channels.join()).toBeUndefined();
    }
  });

  it('the operator row: open with its two named points for operators, absent for sellers', () => {
    const of = (channels: string[], id: string) => rows({ markets: ['DE'], details: { offering: ['digital'], customers: 'businesses', channels } }).filter((r) => r.id === id);
    expect(of(['marketplaces', 'own-site'], 'monitor-trader-traceability')).toHaveLength(0);
    const operator = of(['operating'], 'monitor-trader-traceability');
    expect(operator).toHaveLength(1);
    // "Operating" allein genuegt nicht: offen sind der Vertragsabschluss mit
    // Verbrauchern und die Ausnahme fuer Kleinst- und Kleinunternehmen.
    expect([operator[0].evidence.state, operator[0].evidence.supports, operator[0].evidence.decides]).toEqual(['open', ['marketplace_operator', 'eu_market'], ['consumer_trader_contracts', 'small_platform_exception']]);
    expect([operator[0].label, operator[0].source, operator[0].penalty]).toEqual(['Verify traders on your marketplace', 'Digital Services Act (EU) 2022/2065 Art. 30', undefined]);
    // Solange der Vertriebsweg offen ist, bleibt auch der Betrieb offen.
    expect(of(['deciding'], 'monitor-trader-traceability')[0].evidence.decides).toContain('marketplace_operator');
    // Ausserhalb der EU entsteht daraus keine Zeile.
    expect(rows({ markets: ['US'], details: { offering: ['digital'], channels: ['operating'] } }).some((r) => r.id === 'monitor-trader-traceability')).toBe(false);
  });

  it('the money-laundering row no longer hangs on running a marketplace', () => {
    for (const channels of [['operating'], ['marketplaces'], ['deciding']]) {
      expect(rows({ markets: ['DE'], details: { offering: ['digital'], channels } }).some((r) => r.id === 'monitor-kyb'), channels.join()).toBe(false);
    }
  });

  describe('planned formation', () => {
    const founder = { markets: [], details: { situation: 'starting', establishment: ['not-yet'], plannedEstablishment: ['DE'], offering: ['services'], customers: 'businesses', channels: ['direct'] } };
    it('"Set up your company" is a planned step, not an open check', () => {
      const reg = rows(founder).filter((r) => r.id === 'corp-registration');
      expect(reg).toHaveLength(1);
      const r = reg[0];
      expect([r.label, r.labelKey, r.phase, r.markets]).toEqual(['Set up your company', 'corp-registration.formation', 'planned', ['DE']]);
      expect(r.evidence).toEqual({ state: 'likely', supports: ['planned_formation'], decides: ['legal_form_and_place'] });
      // Ort und Rechtsform sind offen: kein konkreter Schritt, also weder
      // Quelle noch Frist noch Bussgeld.
      expect([r.source, r.scope, r.penalty, r.appliesFrom, r.sourceUrl]).toEqual([undefined, undefined, undefined, undefined, undefined]);
    });
    it('one row for several formation countries; a country without a plan keeps the register row', () => {
      const two = rows({ ...founder, details: { ...founder.details, plannedEstablishment: ['DE', 'US'] } }).filter((r) => r.id === 'corp-registration');
      expect(two.map((r) => [r.labelKey, r.markets])).toEqual([['corp-registration.formation', ['DE', 'US']]]);
      const established = rows({ markets: ['DE'], details: { establishment: ['DE'], offering: ['services'], customers: 'businesses', channels: ['direct'] } }).filter((r) => r.id === 'corp-registration');
      expect(established).toHaveLength(1);
      expect(established[0].labelKey).toBeUndefined();
      expect(established[0].label).toBe('Commercial Register');
    });
  });
});

describe('storage drafts are evaluated only in the test view', () => {
  const a = { country: 'US', markets: ['UK'], details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['US'], stock: ['UK'] } };
  const checksOf = (r: ReturnType<typeof assessmentOf>) => r.storage.locations.flatMap((l) => l.checks ?? []);
  it('in operation a draft yields no check', () => {
    expect(checksOf(assessmentOf(a)).filter((c) => STORAGE_RULES.find((r) => r.id === c.rule_id)?.review.status !== 'released')).toEqual([]);
    expect(checksOf(assessmentOf(a)).some((c) => c.draft)).toBe(false);
  });
  it('in the test view a draft yields checks, each marked as a draft', () => {
    const drafts = checksOf(assessmentOf(a, STORAGE_RULES, { includeDrafts: true })).filter((c) => STORAGE_RULES.find((r) => r.id === c.rule_id)?.review.status !== 'released');
    expect(drafts.length).toBeGreaterThan(0);
    expect(drafts.every((c) => c.draft === true)).toBe(true);
    expect(drafts.some((c) => c.rule_id === 'uk-eori-stock')).toBe(true);
  });
  it('a released rule is never marked as a draft, also in the test view', () => {
    const released = checksOf(assessmentOf({ ...a, details: { ...a.details, stock: ['DE'] } }, STORAGE_RULES, { includeDrafts: true })).filter((c) => STORAGE_RULES.find((r) => r.id === c.rule_id)?.review.status === 'released');
    expect(released.every((c) => !c.draft)).toBe(true);
  });
});

// Befund der Fachpruefung (14.12.2026): Die Zeile zur Produktsicherheit wertete
// ein ausdrueckliches "Nein" zur Verbrauchernutzung wie eine fehlende Antwort.
describe('product safety follows the answer on consumer use', () => {
  const b2b = { physical_goods: true, business_sales: true, eu_market: true } as const;
  const ctx = (use?: 'yes' | 'no' | 'not_sure') => ({ ...answeredQuestions({ domainAnswers: use ? { RX_consumer: [use] } : {} }), euRow: true, markets: ['DE'] });

  it('reads the targeted answer from the wizard', () => {
    expect(ctx('no').consumerUse).toBe('no');
    expect(ctx('not_sure').consumerUse).toBe('not_sure');
    expect(ctx().consumerUse).toBeUndefined();
    expect(answeredQuestions({ domainAnswers: { RX_consumer: ['maybe'] } }).consumerUse).toBeUndefined();
  });
  it('an explicit no is an answer: open, with the reason, and no repeated question', () => {
    const e = evaluateEvidence('prod-safety', b2b, ctx('no'));
    expect(e.state).toBe('open');
    expect(e.supports).toContain('consumer_use_no');
    expect(e.decides).not.toContain('consumer_use');
    expect(e.decides).not.toContain('consumer_sales');
  });
  it('"not sure" is open and asks about consumer use, not about the buyer', () => {
    const e = evaluateEvidence('prod-safety', b2b, ctx('not_sure'));
    expect(e.state).toBe('open');
    expect(e.decides).toContain('consumer_use');
    expect(e.decides).not.toContain('consumer_sales');
    expect(e.supports).not.toContain('consumer_use_no');
  });
  it('a yes carries the row like a consumer sale, and says which answer it was', () => {
    const e = evaluateEvidence('prod-safety', b2b, ctx('yes'));
    expect(e.state).toBe('confirmed');
    expect(e.supports).toContain('consumer_use_yes');
    expect(e.supports).not.toContain('consumer_sales');
  });
  it('without the targeted answer the open point is consumer use, the state as before', () => {
    const e = evaluateEvidence('prod-safety', b2b, ctx());
    expect(e.state).toBe('likely');
    expect(e.decides).toContain('consumer_use');
    expect(e.decides).not.toContain('consumer_sales');
  });
  it('selling to consumers outweighs a no on the follow-up question', () => {
    const e = evaluateEvidence('prod-safety', { ...b2b, consumer_sales: true }, ctx('no'));
    expect(e.state).toBe('confirmed');
    expect(e.supports).toContain('consumer_sales');
  });
  it('other rows keep asking about the buyer', () => {
    const e = evaluateEvidence('legal-consumer-terms', { online_sales: true }, ctx('no'));
    expect(e.decides).toContain('consumer_sales');
    expect(e.supports).not.toContain('consumer_use_no');
  });
});
