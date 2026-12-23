import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DOMAIN_CARDS, offeredOptions, answeredDomainSteps, conditionsOf, domainStepsFor, enableTestCards, openDomainSteps, qAnswerId, qAnswerLabel, qTitle, selectionOfDomainAnswers } from './wizardDomainCards';
import { applyQCountries, buildProfile, flowFor, pagesFor, qCountryExtras, qRoutes, selectionFromProfile, stepDefFor, toggleStepAnswer } from './AnimatedWizard';

const bank = JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/wizard/CompliHub360_Wizard_Question_Bank_v1.0_2026-10-20.json'), 'utf8')) as {
  groups: Array<{ id: string; cards: Array<{ id: string; options: string[]; mode: string }> }>;
};
const bankCard = (id: string) => bank.groups.flatMap((g) => g.cards.map((c) => ({ ...c, group: g.id }))).find((c) => c.id === id)!;
const en = JSON.parse(readFileSync(resolve(__dirname, '../../../public/locales/en/home.json'), 'utf8')).wizard as {
  steps: Record<string, { title: string; titleFor?: string }>; cards: Record<string, { title: string }>;
};
const extras = { establishment: [], planned: [], check: [], expand: [], stock: [], plannedStock: [] };

describe('domain cards · Question Bank v1.0', () => {
  it('every card exists in the Question Bank, in its group, with the same mode', () => {
    for (const c of DOMAIN_CARDS) {
      // Land je Logistikleistung: nicht in der Question Bank v1.0, von der
      // Fachpruefung am 12.12.2026 vorgegeben.
      if (c.copy === 'GL') { expect([c.area, c.countries, c.topic?.card === 'G01' || c.topic?.card === 'G06' || c.topic?.card === 'GX_clearance' || c.topic?.card === 'GX_declaration_direction']).toEqual(['logistics-customs', true, true]); continue; }
      // Zusatzfragen der Fachpruefung (12.12.2026) stehen nicht in der Question Bank.
      if (c.extra) { expect(bankCard(c.id), c.id).toBeFalsy(); continue; }
      const b = bankCard(c.copy ?? c.id);
      expect(b, c.id).toBeTruthy();
      expect(b.group, c.id).toBe(c.area);
      // Ortsfragen (C02, C07) sind in der Question Bank "Choose one"; der Ort wird als Land gewaehlt.
      // J05 ist in der Question Bank "Choose one per right and country"; die
      // Zeilen je Recht und Land sind noch nicht gebaut, gewaehlt wird einmal.
      if (c.id === 'J05') { expect([b.mode, c.single]).toEqual(['Choose one per right and country', true]); continue; }
      // J14 ("Paired country selections"): die Paare sind die Antwort.
      if (c.routes) { expect(b.mode, c.id).toBe('Paired country selections'); continue; }
      if (!c.countries) expect(b.mode === 'Choose one', c.id).toBe(c.single);
    }
  });

  it('keeps the number and order of answers (R02 opens "More product types")', () => {
    for (const c of DOMAIN_CARDS) {
      // Zollvertretung bietet neben der Anmeldung "Gleiche Laender uebernehmen" an.
      if (c.copy === 'GL') { expect(c.options).toEqual(c.id === 'GL_customs_representation' ? ['same_countries', 'not_sure'] : ['not_sure']); continue; }
      if (c.extra) { expect(c.options, c.id).toContain('not_sure'); continue; }
      // J03: Beratung, Pruefung, Neuerstellung und Aenderung sind getrennt (Fachpruefung, 12.12.2026).
      if (c.copy === 'J03') { expect(c.options.length, c.id).toBeLessThanOrEqual(9); continue; }
      const b = bankCard(c.copy ?? c.id);
      if (c.id === 'R02') { expect(c.options).toHaveLength(12); continue; }
      // E09: das Angebot zur Systembeteiligung ist eine Zusatzantwort der Fachpruefung (16.12.2026).
      if (c.id === 'E09') { expect(c.options.filter((o) => o !== 'quote_packaging_system_participation_de')).toHaveLength(b.options.length); continue; }
      // J03 je Rechtsthema: eine Teilmenge der Antworten, in derselben Reihenfolge.
      if (c.copy) { expect(c.options.length, c.id).toBeLessThanOrEqual(b.options.length); continue; }
      // Laenderfrage: die Laenderauswahl der Question Bank ist keine gespeicherte Antwort.
      // C02/C07 ("Choose a location") und C04 ("Multiple countries"): das Land selbst ist die Antwort.
      if (c.countries) { expect(c.options.length, c.id).toBeLessThanOrEqual(b.options.length - 1); continue; }
      // Paare (J14): Herkunft, Verwendung und "weitere Gruppe" sind die Eingabe, gespeichert wird nur "Not sure".
      if (c.routes) { expect(c.options, c.id).toEqual(['not_sure']); continue; }
      expect(c.options, c.id).toHaveLength(b.options.length);
    }
  });

  it('has a question text and a text for every answer', () => {
    for (const c of DOMAIN_CARDS) {
      const copy = c.copy ?? c.id;
      expect(en.steps[`q_${copy}`]?.title, c.id).toBeTruthy();
      if (c.topic) {
        expect(en.steps[`q_${copy}`]?.titleFor, c.id).toContain('{{topic}}');
        expect(en.cards[`q_${c.topic.card}_${c.topic.option}`]?.title, c.id).toBeTruthy();
      }
      for (const o of c.options) expect(en.cards[`q_${copy}_${o}`]?.title, `${c.id}/${o}`).toBeTruthy();
    }
  });

  it('D06 erscheint ueber jede seiner beiden Bedingungen (ODER)', () => {
    const ids = (sel: string[]) => domainStepsFor('data-privacy', new Set(sel)); 
    expect(ids([qAnswerId('D01', 'policies_and_agreements')])).not.toContain('q_D06');
    expect(ids([qAnswerId('D01', 'policies_and_agreements'), qAnswerId('D05', 'client_services')])).toContain('q_D06');
    expect(ids([qAnswerId('D01', 'request_complaint_or_authority_notice'), qAnswerId('D02', 'people_whose_information_we_handle')])).toContain('q_D06');
  });

  it('eine Folgefrage zweiter Ebene erscheint erst nach ihrer Ausgangsantwort', () => {
    const ids = (area: string, sel: string[]) => domainStepsFor(area, new Set(sel)); 
    expect(ids('corporate-structure', [qAnswerId('C01', 'new_company_formation')])).toContain('q_C05');
    expect(ids('corporate-structure', [qAnswerId('C01', 'new_company_formation')])).not.toContain('q_C06');
    // C06 braucht Inhabertyp UND ein bestaetigtes Gruendungsland (Befund 11.12.2026).
    expect(ids('corporate-structure', [qAnswerId('C01', 'new_company_formation'), qAnswerId('C05', 'companies_or_organizations')])).not.toContain('q_C06');
    expect(ids('corporate-structure', [qAnswerId('C01', 'new_company_formation'), qAnswerId('C05', 'companies_or_organizations'), qAnswerId('C02', 'not_decided_yet')])).not.toContain('q_C06');
    expect(ids('corporate-structure', [qAnswerId('C01', 'new_company_formation'), qAnswerId('C05', 'companies_or_organizations'), 'q_C02:@DE'])).toContain('q_C06');
    // C15 nur, wenn feststeht, dass eine Gesellschaft geschlossen wird.
    expect(ids('corporate-structure', [qAnswerId('C01', 'close_a_company'), qAnswerId('C14', 'a_company')])).toContain('q_C15');
    expect(ids('corporate-structure', [qAnswerId('C01', 'close_a_company'), qAnswerId('C14', 'not_sure')])).not.toContain('q_C15');
    expect(ids('corporate-structure', [qAnswerId('C01', 'close_a_company'), qAnswerId('C14', 'a_branch_or_local_registration')])).not.toContain('q_C15');
    expect(ids('corporate-structure', [qAnswerId('C01', 'new_company_formation'), qAnswerId('C05', 'not_decided_yet')])).not.toContain('q_C06');
    expect(ids('tax-vat', [qAnswerId('T01', 'tax_registration'), qAnswerId('T03', 'vat_gst')])).not.toContain('q_T10');
    expect(ids('tax-vat', [qAnswerId('T01', 'tax_registration'), qAnswerId('T03', 'business_income_tax')])).toContain('q_T10');
  });

  it('a follow-up points at an earlier card of the same area and at answers that exist', () => {
    const seen = new Map<string, (typeof DOMAIN_CARDS)[number]>();
    for (const c of DOMAIN_CARDS) {
      for (const w of [...conditionsOf(c), ...(c.also ? [c.also] : [])]) {
        const src = seen.get(w.card);
        expect(src?.area, c.id).toBe(c.area);
        for (const o of w.any) expect(src!.options, `${c.id} → ${o}`).toContain(o);
      }
      for (const o of c.exclusive) expect(c.options, c.id).toContain(o);
      seen.set(c.id, c);
    }
  });
});

describe('domain cards · which questions are asked', () => {
  it('asks only the service question until an answer opens a follow-up', () => {
    expect(domainStepsFor('tax-vat', new Set())).toEqual(['q_T01']);
    const sel = new Set([qAnswerId('T01', 'returns_and_ongoing_support')]);
    expect(domainStepsFor('tax-vat', sel)).toEqual(['q_T01', 'q_T02', 'q_T03', 'q_T05']);
  });

  it('"Not sure" on the service question opens no follow-up', () => {
    expect(domainStepsFor('tax-vat', new Set([qAnswerId('T01', 'not_sure')]))).toEqual(['q_T01']);
  });

  it('a second-level follow-up needs its own source question to be asked', () => {
    // H08 haengt an H07, H07 an "Safety data sheets / hazard labels" in H03.
    const orphan = new Set([qAnswerId('H07', 'both')]);
    expect(domainStepsFor('environment', orphan)).toEqual(['q_H01', 'q_H03']);
    const full = new Set([qAnswerId('H03', 'safety_data_sheets_hazard_labels'), qAnswerId('H07', 'both')]);
    expect(domainStepsFor('environment', full)).toEqual(['q_H01', 'q_H03', 'q_HX_topic', 'q_H07', 'q_H08']);
  });

  it('warehousing and customs are asked separately (G06 only with warehousing)', () => {
    expect(domainStepsFor('logistics-customs', new Set([qAnswerId('G01', 'customs_clearance')]))).toEqual(['q_G01', 'q_G03', 'q_GX_clearance']);
    expect(domainStepsFor('logistics-customs', new Set([qAnswerId('G01', 'warehousing_fulfillment')]))).toEqual(['q_G01', 'q_G06', 'q_G07', 'q_G08']);
  });

  it('every logistics service asks its own country; storage keeps G07, parcel and freight ask none', () => {
    const steps = domainStepsFor('logistics-customs', new Set([
      qAnswerId('G01', 'warehousing_fulfillment'), qAnswerId('G06', 'storage'), qAnswerId('G06', 'order_fulfillment'), qAnswerId('G06', 'returns_handling'),
    ]));
    expect(steps).toContain('q_G07');
    expect(steps).toContain('q_GL_order_fulfillment');
    expect(steps).toContain('q_GL_returns_handling');
    expect(steps.some((x) => x === 'q_GL_storage')).toBe(false);
    const freight = domainStepsFor('logistics-customs', new Set([qAnswerId('G01', 'shipping_freight')]));
    expect(freight.some((x) => x.startsWith('q_GL_'))).toBe(false);
  });
});

describe('domain cards · J03 per legal topic', () => {
  const J = (t: string) => `q_J03_${t}`;
  const all = ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'applications_or_registrations', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'];
  const without = (...drop: string[]) => all.filter((o) => !drop.includes(o));
  const optionsOf = (t: string) => DOMAIN_CARDS.find((c) => c.id === `J03_${t}`)!.options;

  it('shows only the actions that fit the topic', () => {
    expect(optionsOf('trademarks_and_intellectual_property')).toEqual(all);
    expect(optionsOf('contracts_and_agreements')).toEqual(without('applications_or_registrations'));
    expect(optionsOf('employment_workplace')).toEqual(without('applications_or_registrations'));
    expect(optionsOf('business_disputes_or_claims')).toEqual(without('applications_or_registrations', 'ongoing_legal_support'));
    expect(optionsOf('company_transactions_or_ownership')).toEqual(without('help_with_a_dispute_or'));
    expect(optionsOf('commercial_property_or_leases')).toEqual(without('applications_or_registrations'));
    expect(optionsOf('regulatory_advice_or_authority_notices')).toEqual(all);
  });

  it('every topic keeps advice, taking over existing work and "Not sure"', () => {
    for (const c of DOMAIN_CARDS.filter((x) => x.copy === 'J03')) {
      expect(c.options, c.id).toEqual(expect.arrayContaining(['advice', 'review', 'change_provider_take_over_existing', 'not_sure']));
    }
  });

  it('asks the action once per chosen topic, after the topic\'s own question', () => {
    const sel = new Set([qAnswerId('J01', 'contracts_and_agreements'), qAnswerId('J01', 'business_disputes_or_claims'), qAnswerId('J06', 'not_sure')]);
    expect(domainStepsFor('legal-advisory', sel)).toEqual([
      'q_J01', 'q_J06', J('contracts_and_agreements'), 'q_J02_contracts_and_agreements',
      'q_J08', 'q_J09', J('business_disputes_or_claims'), 'q_J02_business_disputes_or_claims',
    ]);
  });

  it('contracts: asks the action per chosen agreement type, so a review is not a drafting request', () => {
    const base = [qAnswerId('J01', 'contracts_and_agreements')];
    // Ohne Vertragsart noch keine Taetigkeitsfrage — J06 ist dann die offene Frage.
    expect(domainStepsFor('legal-advisory', new Set(base))).toEqual(['q_J01', 'q_J06', 'q_J02_contracts_and_agreements']);
    const two = new Set([...base, qAnswerId('J06', 'customer_or_supplier'), qAnswerId('J06', 'website_or_app_terms')]);
    expect(domainStepsFor('legal-advisory', two)).toEqual([
      'q_J01', 'q_J06', J('contracts_and_agreements_customer_or_supplier'), J('contracts_and_agreements_website_or_app_terms'), 'q_J02_contracts_and_agreements',
    ]);
    const card = DOMAIN_CARDS.find((c) => c.id === 'J03_contracts_and_agreements_customer_or_supplier')!;
    expect(card.topic).toEqual({ card: 'J06', option: 'customer_or_supplier' });
    expect(card.options).toEqual(expect.arrayContaining(['advice', 'review', 'create_new_documents', 'update_existing_documents']));
  });

  it('notary asks J13 only, and "Not sure" in J01 asks no action at all', () => {
    expect(domainStepsFor('legal-advisory', new Set([qAnswerId('J01', 'notary_services_and_document_authentication')]))).toEqual(['q_J01', 'q_J13', 'q_J02_notary_services_and_document_authentication']);
    expect(domainStepsFor('legal-advisory', new Set([qAnswerId('J01', 'not_sure')]))).toEqual(['q_J01']);
  });

  it('stores the action per topic', () => {
    const answers = {
      J01: ['contracts_and_agreements', 'business_disputes_or_claims'],
      J06: ['not_sure'],
      J03_contracts_and_agreements: ['ongoing_legal_support'],
      J03_business_disputes_or_claims: ['help_with_a_dispute_or'],
    };
    expect(answeredDomainSteps(['legal-advisory'], answers)).toEqual([{
      area: 'legal-advisory',
      cards: [
        { id: 'J01', options: ['contracts_and_agreements', 'business_disputes_or_claims'] },
        { id: 'J06', options: ['not_sure'] },
        { id: 'J03_contracts_and_agreements', options: ['ongoing_legal_support'] },
        { id: 'J03_business_disputes_or_claims', options: ['help_with_a_dispute_or'] },
      ],
    }]);
  });

  it('carries an answer saved before the split to each chosen topic that allows it', () => {
    const sel = selectionOfDomainAnswers({
      J01: ['contracts_and_agreements', 'business_disputes_or_claims', 'notary_services_and_document_authentication'],
      J03: ['ongoing_legal_support', 'help_with_a_dispute_or', 'advice_or_review'],
    });
    expect(sel.has(qAnswerId('J03_contracts_and_agreements', 'ongoing_legal_support'))).toBe(true);
    // Geschaeftliche Streitfaelle kennen keine laufende Betreuung.
    expect(sel.has(qAnswerId('J03_business_disputes_or_claims', 'ongoing_legal_support'))).toBe(false);
    expect(sel.has(qAnswerId('J03_business_disputes_or_claims', 'help_with_a_dispute_or'))).toBe(true);
    // "Beratung oder Pruefung" gibt es nicht mehr: die alte Antwort sagt nicht,
    // welches von beiden gemeint war, und wird deshalb nicht uebernommen.
    expect([...sel].some((id) => id.endsWith(':advice_or_review') || id.endsWith(':advice') || id.endsWith(':review'))).toBe(false);
    expect([...sel].some((id) => id.startsWith('q_J03_notary'))).toBe(false);
  });

  it('a topic\'s own answer wins over the answer saved before the split', () => {
    const sel = selectionOfDomainAnswers({
      J01: ['contracts_and_agreements'], J03: ['ongoing_legal_support'], J03_contracts_and_agreements: ['review'],
    });
    expect(sel.has(qAnswerId('J03_contracts_and_agreements', 'ongoing_legal_support'))).toBe(false);
    expect(sel.has(qAnswerId('J03_contracts_and_agreements', 'review'))).toBe(true);
  });
});

describe('domain cards · wizard flow and profile', () => {
  const base = ['sit:existing', 'Germany', 'Tax & VAT', 'Legal Advisory'];

  it('adds one page per chosen area, after the areas page', () => {
    const pages = pagesFor(new Set(base));
    const i = pages.findIndex((p) => p.includes('domains'));
    expect(pages.slice(i + 1)).toEqual([['q_T01'], ['q_J01']]);
  });

  it('EPR keeps its product and packaging pages and asks the service question after them', () => {
    const flow = flowFor(new Set(['Germany', 'EPR & Packaging']));
    expect(flow.slice(flow.indexOf('domains') + 1)).toEqual(['eprProducts', 'packaging', 'salesPackaging', 'q_E06']);
  });

  it('stores the answers by question ID and restores them', () => {
    const sel = new Set([...base, qAnswerId('T01', 'tax_registration'), qAnswerId('T01', 'returns_and_ongoing_support'), qAnswerId('T05', 'overdue_returns')]);
    const profile = buildProfile(sel, [], extras);
    expect(profile.details?.domainAnswers).toEqual({ T01: ['tax_registration', 'returns_and_ongoing_support'], T05: ['overdue_returns'] });
    const back = selectionFromProfile(profile).selected;
    expect(back.has(qAnswerId('T05', 'overdue_returns'))).toBe(true);
  });

  it('drops a follow-up answer when the answer it hangs on is removed', () => {
    const sel = new Set([...base, qAnswerId('T01', 'tax_registration'), qAnswerId('T05', 'overdue_returns')]);
    expect(buildProfile(sel, [], extras).details?.domainAnswers).toEqual({ T01: ['tax_registration'] });
  });

  it('drops the answers of an area that is no longer chosen', () => {
    const sel = new Set(['sit:existing', 'Germany', 'Legal Advisory', qAnswerId('T01', 'tax_registration')]);
    expect(buildProfile(sel, [], extras).details?.domainAnswers).toBeUndefined();
  });
});

describe('domain cards · Risk Map', () => {
  it('names the first open question of each chosen area', () => {
    expect(openDomainSteps(['tax-vat', 'legal-advisory'], undefined)).toEqual([
      { area: 'tax-vat', open: ['q_T01'] },
      { area: 'legal-advisory', open: ['q_J01'] },
    ]);
  });

  it('moves on to the open follow-up and drops an area once everything is answered', () => {
    const answers = { T01: ['returns_and_ongoing_support'], T03: ['vat_gst'] };
    expect(openDomainSteps(['tax-vat'], answers)).toEqual([{ area: 'tax-vat', open: ['q_T02', 'q_TX_schemes', 'q_T05'] }]);
    // Ein Land beantwortet die Laenderfrage; sie steht dann mit dem Land in der Liste.
    expect(openDomainSteps(['tax-vat'], { ...answers, T02: ['@DE'], TX_schemes: ['none_of_these'], T05: ['not_sure'] })).toEqual([]);
    expect(answeredDomainSteps(['tax-vat'], { ...answers, T02: ['@DE', 'nonsense'] })[0].cards[1]).toEqual({ id: 'T02', options: ['@DE'] });
  });

  it('lists what was answered, per area, and ignores unknown answers', () => {
    expect(answeredDomainSteps(['tax-vat', 'environment'], { T01: ['tax_registration', 'nonsense'], X99: ['a'] })).toEqual([
      { area: 'tax-vat', cards: [{ id: 'T01', options: ['tax_registration'] }] },
    ]);
  });
});

describe('domain cards · Laenderfragen', () => {
  const base = { country: 'DE', markets: ['DE', 'FR'], categories: ['tax-vat'], details: { situation: 'existing', domainAnswers: { T01: ['tax_registration'] } } };
  const start = () => selectionFromProfile(base as never);

  it('bietet die Maerkte des Nutzers als Karten an, waehlt aber keine vor', () => {
    const { selected } = start();
    const def = stepDefFor('q_T02', ['Germany', 'France'], []);
    expect(def.cards.map((c) => c.id)).toEqual(['q_T02:@DE', 'q_T02:@FR', 'q_T02:Others', 'q_T02:need_guidance_on_the_countries', 'q_T02:not_sure']);
    expect([...selected].filter((id) => id.startsWith('q_T02:'))).toEqual([]);
  });

  it('speichert Laender als @Code und stellt sie wieder her, auch ohne eigene Karte', () => {
    const { selected, extraMarkets, countryExtras } = start();
    let sel = toggleStepAnswer(stepDefFor('q_T02', ['Germany', 'France'], []), selected, 'q_T02:@DE');
    sel = applyQCountries('q_T02', sel, ['DE', 'FR'], ['Switzerland', 'JP']);
    const profile = buildProfile(sel, extraMarkets, countryExtras);
    expect(profile.details?.domainAnswers?.T02).toEqual(['@DE', '@CH', '@JP']);
    const again = selectionFromProfile(profile as never).selected;
    expect(qCountryExtras('q_T02', again, ['DE', 'FR'])).toEqual(['Switzerland', 'JP']);
    expect(again.has('q_T02:@DE')).toBe(true);
  });

  it('"Nicht sicher" ersetzt alle Laender, ein Land hebt "Nicht sicher" auf', () => {
    const { selected } = start();
    const def = stepDefFor('q_T02', ['Germany', 'France'], []);
    let sel = applyQCountries('q_T02', toggleStepAnswer(def, selected, 'q_T02:@DE'), ['DE', 'FR'], ['JP']);
    sel = toggleStepAnswer(def, sel, 'q_T02:not_sure');
    expect([...sel].filter((id) => id.startsWith('q_T02:'))).toEqual(['q_T02:not_sure']);
    sel = applyQCountries('q_T02', sel, ['DE', 'FR'], ['JP']);
    expect([...sel].filter((id) => id.startsWith('q_T02:'))).toEqual(['q_T02:@JP']);
  });

  it('J02 wird je Rechtsthema gefragt, auch fuer Notar', () => {
    const steps = domainStepsFor('legal-advisory', new Set([qAnswerId('J01', 'contracts_and_agreements'), qAnswerId('J01', 'notary_services_and_document_authentication')]));
    expect(steps).toContain('q_J02_contracts_and_agreements');
    expect(steps).toContain('q_J02_notary_services_and_document_authentication');
    expect(steps).not.toContain('q_J02_employment_workplace');
  });

  it('C04 erscheint nur, wenn der Gruendungsort offen ist', () => {
    const ids = (sel: string[]) => domainStepsFor('corporate-structure', new Set([qAnswerId('C01', 'new_company_formation'), ...sel]));
    expect(ids([])).toContain('q_C02');
    expect(ids(['q_C02:@DE'])).not.toContain('q_C04');
    expect(ids([qAnswerId('C02', 'not_decided_yet')])).toContain('q_C04');
    expect(domainStepsFor('corporate-structure', new Set([qAnswerId('C01', 'register_an_existing_company_in')]))).toEqual(['q_C01', 'q_C07', 'q_C08']);
  });
});

describe('domain cards · C06 nennt das Gruendungsland', () => {
  const t = (key: string, o?: Record<string, unknown>) => (o?.countries ? `${key}#${String(o.countries)}` : key);
  it('nennt das gewaehlte Land im Titel', () => {
    expect(qTitle(t, 'C06', '', new Set(['q_C02:@DE']))).toMatch(/^wizard\.steps\.q_C06\.titleIn#/);
  });
  it('bleibt ohne Auswahl beim neutralen Titel', () => {
    expect(qTitle(t, 'C06')).toBe('wizard.steps.q_C06.title');
    expect(qTitle(t, 'C06', '', new Set(['q_C05:companies_or_organizations']))).toBe('wizard.steps.q_C06.title');
  });
});

describe('domain cards · Zusatzfragen der Fachpruefung (12.12.2026)', () => {
  it('OSS und IOSS sind getrennte Antworten und erscheinen nur bei VAT/GST', () => {
    const vat = new Set([qAnswerId('T01', 'tax_registration'), qAnswerId('T03', 'vat_gst')]);
    expect(domainStepsFor('tax-vat', vat)).toContain('q_TX_schemes');
    const other = new Set([qAnswerId('T01', 'tax_registration'), qAnswerId('T03', 'sales_tax')]);
    expect(domainStepsFor('tax-vat', other)).not.toContain('q_TX_schemes');
    expect(DOMAIN_CARDS.find((c) => c.id === 'TX_schemes')!.options).toEqual(expect.arrayContaining(['union_oss', 'ioss']));
  });

  it('GPSR erscheint nur, wenn ein EU-Land gewaehlt ist', () => {
    const r01 = qAnswerId('R01', 'review_and_advice');
    expect(domainStepsFor('product-compliance', new Set([r01, qAnswerId('R03', '@US')]))).not.toContain('q_RX_gpsr');
    expect(domainStepsFor('product-compliance', new Set([r01, qAnswerId('R03', 'not_sure')]))).not.toContain('q_RX_gpsr');
    // Ein EU-Land allein reicht nicht: erst die Verbrauchernutzung.
    const eu = [r01, qAnswerId('R03', '@US'), qAnswerId('R03', '@FR')];
    const steps = domainStepsFor('product-compliance', new Set(eu));
    expect(steps).toContain('q_RX_consumer');
    expect(steps).not.toContain('q_RX_gpsr');
    expect(domainStepsFor('product-compliance', new Set([...eu, qAnswerId('RX_consumer', 'yes')]))).toContain('q_RX_gpsr');
    for (const o of ['no', 'not_sure']) expect(domainStepsFor('product-compliance', new Set([...eu, qAnswerId('RX_consumer', o)]))).not.toContain('q_RX_gpsr');
  });

  it('GPSR: steht die Verbrauchernutzung aus der Kundengruppe fest, entfaellt die Vorfrage', () => {
    const eu = [qAnswerId('R01', 'review_and_advice'), qAnswerId('R03', '@FR')];
    for (const fact of ['cu:consumers', 'cu:both']) {
      const steps = domainStepsFor('product-compliance', new Set([...eu, fact]));
      expect(steps, fact).not.toContain('q_RX_consumer');
      expect(steps, fact).toContain('q_RX_gpsr');
    }
    const b2b = domainStepsFor('product-compliance', new Set([...eu, 'cu:businesses']));
    expect(b2b).toContain('q_RX_consumer');
    expect(b2b).not.toContain('q_RX_gpsr');
    // Aus gespeicherten Antworten: die Kundengruppe geht als Fakt mit.
    const open = openDomainSteps(['product-compliance'], { R01: ['review_and_advice'], R03: ['@FR'] }, ['cu:consumers']);
    expect(open[0].open).not.toContain('q_RX_consumer');
  });

  it('Fiskalvertretung und Schwellenueberwachung fragen ihre Laender je Leistung — auch mit einem oder ohne T02-Land', () => {
    const base = [qAnswerId('T01', 'tax_registration'), qAnswerId('T03', 'vat_gst'), qAnswerId('TX_schemes', 'fiscal_representation'), qAnswerId('TX_schemes', 'threshold_monitoring')];
    const asked = ['q_TXL_fiscal_representation', 'q_TXL_threshold_monitoring'];
    expect(domainStepsFor('tax-vat', new Set(base))).toEqual(expect.arrayContaining(asked));
    expect(domainStepsFor('tax-vat', new Set([...base, qAnswerId('T02', '@DE')]))).toEqual(expect.arrayContaining(asked));
    const sel = new Set([...base, qAnswerId('T02', '@DE'), qAnswerId('T02', '@FR')]);
    expect(domainStepsFor('tax-vat', sel)).toEqual(expect.arrayContaining(asked));
    const def = stepDefFor('q_TXL_fiscal_representation', ['DE', 'FR', 'IT'], [], sel);
    expect(def.cards.map((c) => c.id)).toEqual(['q_TXL_fiscal_representation:@DE', 'q_TXL_fiscal_representation:@FR', 'q_TXL_fiscal_representation:Others', 'q_TXL_fiscal_representation:not_sure']);
    // Nichts ist vorausgewaehlt — auch das einzige T02-Land nicht.
    expect(def.cards.some((c) => sel.has(c.id))).toBe(false);
    // Ohne T02-Land bleibt das Land ueber "Weitere" waehlbar.
    expect(stepDefFor('q_TXL_fiscal_representation', ['DE'], [], new Set(base)).cards.map((c) => c.id)).toEqual(['q_TXL_fiscal_representation:Others', 'q_TXL_fiscal_representation:not_sure']);
  });

  it('der Umfang wird je Leistung gefragt: Einfuhr ist kein Fernverkauf, US-Nexus keine EU-Schwelle', () => {
    const vat = [qAnswerId('T01', 'tax_registration'), qAnswerId('T03', 'vat_gst')];
    const fiscal = domainStepsFor('tax-vat', new Set([...vat, qAnswerId('TX_schemes', 'fiscal_representation')]));
    expect(fiscal).toContain('q_TXS_fiscal_representation');
    expect(fiscal).not.toContain('q_TXS_threshold_monitoring');
    expect(domainStepsFor('tax-vat', new Set(vat)).some((k) => k.startsWith('q_TXS_'))).toBe(false);
    const f = DOMAIN_CARDS.find((x) => x.id === 'TXS_fiscal_representation')!;
    const t = DOMAIN_CARDS.find((x) => x.id === 'TXS_threshold_monitoring')!;
    expect([f.options, f.exclusive]).toEqual([['import_vat', 'distance_sales', 'other', 'not_sure'], ['not_sure']]);
    expect([t.options, t.exclusive]).toEqual([['eu_vat_thresholds', 'us_sales_tax_nexus', 'other', 'not_sure'], ['not_sure']]);
  });

  it('das Verarbeitungsverzeichnis wird nur im Zweig Dokumente gefragt', () => {
    expect(domainStepsFor('data-privacy', new Set([qAnswerId('D01', 'policies_and_agreements')]))).toContain('q_DX_records');
    expect(domainStepsFor('data-privacy', new Set([qAnswerId('D01', 'data_breach_or_suspected_incident')]))).not.toContain('q_DX_records');
  });

  it('Umwelt: mehrere Themen sind waehlbar, nur "Nicht sicher" schliesst die anderen aus', () => {
    const c = DOMAIN_CARDS.find((x) => x.id === 'HX_topic')!;
    expect([c.single, c.options, c.exclusive]).toEqual([false, ['weee', 'batteries', 'reach', 'other', 'not_sure'], ['not_sure']]);
    expect(domainStepsFor('environment', new Set([qAnswerId('H03', 'not_sure')]))).not.toContain('q_HX_topic');
  });
});

describe('domain cards · Folgefragen der Fachpruefung (12.12.2026)', () => {
  it('die Registrierung wird gefragt, nicht aus Produktangaben abgeleitet', () => {
    const reg = new Set([qAnswerId('E06', 'register_update_or_close'), qAnswerId('E08', 'start_or_complete_a_registration')]);
    expect(domainStepsFor('product-packaging', reg)).toContain('q_EX_registration');
    expect(domainStepsFor('product-packaging', new Set([qAnswerId('E06', 'register_update_or_close')]))).not.toContain('q_EX_registration');
    expect(domainStepsFor('product-packaging', new Set([qAnswerId('E06', 'register_update_or_close'), qAnswerId('E08', 'not_sure')]))).not.toContain('q_EX_registration');
    expect(DOMAIN_CARDS.find((c) => c.id === 'EX_registration')!.options).toEqual(['packaging', 'weee', 'batteries', 'other', 'not_sure']);
  });

  it('Ruecknahme und Recycling sind getrennte Antworten', () => {
    expect(domainStepsFor('product-packaging', new Set([qAnswerId('E06', 'take_back_or_recycling')]))).toContain('q_EX_take_back');
    expect(domainStepsFor('product-packaging', new Set([qAnswerId('E06', 'reporting_and_fees')]))).not.toContain('q_EX_take_back');
    expect(DOMAIN_CARDS.find((c) => c.id === 'EX_take_back')!.single).toBe(false);
  });

  it('Zollabfertigung trennt Anmeldung und Vertretung', () => {
    const steps = domainStepsFor('logistics-customs', new Set([qAnswerId('G01', 'customs_clearance')]));
    expect(steps).toContain('q_GX_clearance');
    expect(domainStepsFor('logistics-customs', new Set([qAnswerId('G01', 'shipping_freight')]))).not.toContain('q_GX_clearance');
    expect(DOMAIN_CARDS.find((c) => c.id === 'GX_clearance')!.options).toEqual(['customs_declarations', 'customs_representation', 'not_sure']);
  });
});

describe('domain cards · Strecken als gerichtete Paare (Fachpruefung, 12.12.2026)', () => {
  it('Paket und Fracht fragen ihre Strecken getrennt, nur wenn die Versandart genannt ist', () => {
    const base = [qAnswerId('G01', 'shipping_freight')];
    expect(domainStepsFor('logistics-customs', new Set(base)).some((k) => k.startsWith('q_G02_'))).toBe(false);
    expect(domainStepsFor('logistics-customs', new Set([...base, qAnswerId('G04', 'parcel_courier')]))).toContain('q_G02_parcel');
    expect(domainStepsFor('logistics-customs', new Set([...base, qAnswerId('G04', 'parcel_courier')]))).not.toContain('q_G02_freight');
    expect(domainStepsFor('logistics-customs', new Set([...base, qAnswerId('G04', 'both')]))).toEqual(expect.arrayContaining(['q_G02_parcel', 'q_G02_freight']));
  });

  it('ein Paar bleibt ein Paar: gespeichert, wiederhergestellt und als Antwort gelesen', () => {
    const answers = { G01: ['shipping_freight'], G04: ['parcel_courier'], G02_parcel: ['@DE>UK', '@NL>US'] };
    const sel = selectionOfDomainAnswers(answers);
    expect(sel.has('q_G02_parcel:@DE>UK')).toBe(true);
    expect(sel.has('q_G02_parcel:@NL>US')).toBe(true);
    expect(qRoutes('q_G02_parcel', sel)).toEqual([{ from: 'DE', to: 'UK' }, { from: 'NL', to: 'US' }]);
    const answered = answeredDomainSteps(['logistics-customs'], answers).flatMap((a) => a.cards).find((c) => c.id === 'G02_parcel');
    expect(answered?.options).toEqual(['@DE>UK', '@NL>US']);
    // Eine Laenderkennung ist keine Strecke und umgekehrt.
    expect(selectionOfDomainAnswers({ ...answers, G02_parcel: ['@DE'] }).has('q_G02_parcel:@DE')).toBe(false);
  });

  it('"Nicht sicher" hebt die genannten Strecken auf', () => {
    const def = stepDefFor('q_G02_parcel', ['DE'], []);
    const next = toggleStepAnswer(def, new Set(['q_G02_parcel:@DE>UK']), 'q_G02_parcel:not_sure');
    expect([...next]).toEqual(['q_G02_parcel:not_sure']);
  });
});

// ─── Beta-Bericht der Fachpruefung vom 14.12.2026: Pfadluecken und Zusammenfassung ─
describe('Karten J05, J14, E11 und E12', () => {
  const legal = (sel: string[]) => domainStepsFor('legal-advisory', new Set(sel));
  const epr = (sel: string[]) => domainStepsFor('product-packaging', new Set(sel));

  it('J05 erscheint nur bei Marken & IP mit "Applications or registrations"', () => {
    const ip = qAnswerId('J01', 'trademarks_and_intellectual_property');
    expect(legal([ip, qAnswerId('J03_trademarks_and_intellectual_property', 'applications_or_registrations')])).toContain('q_J05');
    expect(legal([ip, qAnswerId('J03_trademarks_and_intellectual_property', 'advice')])).not.toContain('q_J05');
    expect(legal([ip])).not.toContain('q_J05');
  });

  it('J14 fragt Herkunft und Verwendung nur bei Apostille oder Legalisation, als Paare', () => {
    const notary = qAnswerId('J01', 'notary_services_and_document_authentication');
    expect(legal([notary, qAnswerId('J13', 'apostille_or_legalization_support')])).toContain('q_J14');
    expect(legal([notary, qAnswerId('J13', 'certify_copies')])).not.toContain('q_J14');
    const card = DOMAIN_CARDS.find((c) => c.id === 'J14')!;
    expect(card.routes).toBe(true);
    expect(card.routeCopy).toBe('docRoute');
    // Ein gespeichertes Paar bleibt ein Paar: Herkunft → Verwendung.
    const sel = selectionOfDomainAnswers({ J01: ['notary_services_and_document_authentication'], J13: ['apostille_or_legalization_support'], J14: ['@DE>UK'] });
    expect(qRoutes('q_J14', sel)).toEqual([{ from: 'DE', to: 'UK' }]);
  });

  it('E11 und E12 erscheinen nur bei ausdruecklich gewaehlter Batterie- bzw. WEEE-Registrierung', () => {
    const base = [qAnswerId('E06', 'register_update_or_close'), qAnswerId('E08', 'start_or_complete_a_registration')];
    const both = epr([...base, qAnswerId('EX_registration', 'batteries'), qAnswerId('EX_registration', 'weee')]);
    expect(both).toContain('q_E11');
    expect(both).toContain('q_E12');
    const packaging = epr([...base, qAnswerId('EX_registration', 'packaging')]);
    expect(packaging).not.toContain('q_E11');
    expect(packaging).not.toContain('q_E12');
    expect(epr([...base, qAnswerId('EX_registration', 'batteries')])).not.toContain('q_E12');
  });

  it('jede neue Karte traegt die Antworten der Question Bank und Texte in allen vier Sprachen', () => {
    for (const id of ['J05', 'E11', 'E12']) {
      const card = DOMAIN_CARDS.find((c) => c.id === id)!;
      expect(card.options.length).toBe(bankCard(id).options.length);
    }
    for (const lang of ['en', 'de', 'es', 'tr']) {
      const w = JSON.parse(readFileSync(resolve(__dirname, `../../../public/locales/${lang}/home.json`), 'utf8')).wizard;
      for (const id of ['J05', 'J14', 'E11', 'E12']) {
        expect(w.steps[`q_${id}`].title, `${lang} ${id}`).toBeTruthy();
        for (const o of DOMAIN_CARDS.find((c) => c.id === id)!.options) expect(w.cards[`q_${id}_${o}`]?.title, `${lang} ${id} ${o}`).toBeTruthy();
      }
      for (const k of ['from', 'to', 'choose', 'add', 'remove', 'same', 'exists', 'listLabel']) expect(w.docRoute[k], `${lang} docRoute.${k}`).toBeTruthy();
    }
  });
});

describe('Antworten in der Zusammenfassung sind beschriftet', () => {
  const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}|${Object.values(o).join('|')}` : k);

  it('"Both" nennt die beiden Antworten, die es meint', () => {
    expect(qAnswerLabel(t, 'M04', 'both')).toBe('wizard.review.bothOf|wizard.cards.q_M04_website.title|wizard.cards.q_M04_app.title');
    expect(qAnswerLabel(t, 'M05', 'both')).toBe('wizard.review.bothOf|wizard.cards.q_M05_email.title|wizard.cards.q_M05_sms_text_messages.title');
    expect(qAnswerLabel(t, 'C13', 'both')).toBe('wizard.review.bothOf|wizard.cards.q_C13_registered_address.title|wizard.cards.q_C13_registered_agent.title');
  });

  it('"Yes" und "No" stehen hinter ihrer Frage', () => {
    expect(qAnswerLabel(t, 'RX_consumer', 'no')).toBe('wizard.review.questionAnswer|wizard.steps.q_RX_consumer.title|wizard.cards.q_RX_consumer_no.title');
  });

  it('eine sprechende Antwort bleibt unveraendert', () => {
    expect(qAnswerLabel(t, 'M05', 'email')).toBe('wizard.cards.q_M05_email.title');
  });
});

// ─── Antworten der Fachpruefung vom 15.12.2026: E13, G09, E04 ───────────────
describe('E13, E04 und das Land je Zollleistung', () => {
  const epr = (sel: string[]) => domainStepsFor('product-packaging', new Set(sel));
  const log = (sel: string[]) => domainStepsFor('logistics-customs', new Set([qAnswerId('G01', 'customs_clearance'), ...sel]));

  it('E13 erscheint bei "Calculate quantities or fees" — nicht bei einer reinen Registrierung', () => {
    expect(epr([qAnswerId('E06', 'reporting_and_fees'), qAnswerId('E09', 'calculate_quantities_or_fees')])).toContain('q_E13');
    expect(epr([qAnswerId('E06', 'reporting_and_fees'), qAnswerId('E09', 'not_sure')])).not.toContain('q_E13');
  });

  it('Meldung: zuerst der Gegenstand, das Material nur bei Verpackungen (Fachpruefung 16.12.2026)', () => {
    for (const o of ['upcoming_reporting', 'overdue_reporting', 'correct_past_reporting']) {
      const base = [qAnswerId('E06', 'reporting_and_fees'), qAnswerId('E09', o)];
      expect(epr(base), o).toContain('q_EX_report_scope');
      expect(epr(base), o).not.toContain('q_E13');
      expect(epr([...base, qAnswerId('EX_report_scope', 'packaging')]), o).toContain('q_E13');
      // Mehrere Bereiche: die Materialfrage kommt wegen der Verpackungen.
      expect(epr([...base, qAnswerId('EX_report_scope', 'packaging'), qAnswerId('EX_report_scope', 'weee')]), o).toContain('q_E13');
      for (const scope of ['weee', 'batteries', 'not_sure']) expect(epr([...base, qAnswerId('EX_report_scope', scope)]), `${o} ${scope}`).not.toContain('q_E13');
    }
    // Nur "Calculate": kein Gegenstand, das Material direkt.
    expect(epr([qAnswerId('E06', 'reporting_and_fees'), qAnswerId('E09', 'calculate_quantities_or_fees')])).not.toContain('q_EX_report_scope');
    const scope = DOMAIN_CARDS.find((c) => c.id === 'EX_report_scope')!;
    expect([scope.single, scope.options, scope.exclusive]).toEqual([false, ['packaging', 'weee', 'batteries', 'not_sure'], ['not_sure']]);
    // Eine Frage, eine Antwort: die Materialien stehen nur einmal, egal ueber welchen Weg.
    expect(epr([qAnswerId('E06', 'reporting_and_fees'), qAnswerId('E09', 'calculate_quantities_or_fees'), qAnswerId('E09', 'upcoming_reporting'), qAnswerId('EX_report_scope', 'packaging')]).filter((k) => k === 'q_E13')).toHaveLength(1);
  });

  it('Angebot zur Systembeteiligung: nur mit Deutschland als Land der Unterstuetzung', () => {
    const e09 = DOMAIN_CARDS.find((c) => c.id === 'E09')!;
    const Q = 'quote_packaging_system_participation_de';
    expect(offeredOptions(e09, new Set([qAnswerId('E05', '@FR')]))).not.toContain(Q);
    expect(offeredOptions(e09, new Set([qAnswerId('E05', 'not_sure')]))).not.toContain(Q);
    expect(offeredOptions(e09, new Set([qAnswerId('E05', '@FR'), qAnswerId('E05', '@DE')]))).toContain(Q);
    const sel = [qAnswerId('E06', 'reporting_and_fees'), qAnswerId('E09', Q)];
    expect(epr([...sel, qAnswerId('E05', '@DE')])).toContain('q_E13');
    // Deutschland wieder abgewaehlt: die gespeicherte Antwort zaehlt nicht mehr.
    expect(epr([...sel, qAnswerId('E05', '@FR')])).not.toContain('q_E13');
    expect(answeredDomainSteps(['product-packaging'], { E06: ['reporting_and_fees'], E05: ['@FR'], E09: [Q] }).flatMap((a) => a.cards).find((c) => c.id === 'E09')).toBeUndefined();
    expect(answeredDomainSteps(['product-packaging'], { E06: ['reporting_and_fees'], E05: ['@DE'], E09: [Q] }).flatMap((a) => a.cards).find((c) => c.id === 'E09')?.options).toEqual([Q]);
    expect(epr([qAnswerId('E06', 'register_update_or_close'), qAnswerId('E08', 'start_or_complete_a_registration'), qAnswerId('EX_registration', 'packaging')])).not.toContain('q_E13');
  });

  it('E04 fragt die Rolle bei einer konkreten Leistung, mit mehreren Antworten und "Not sure"', () => {
    expect(epr([qAnswerId('E06', 'reporting_and_fees')])).toContain('q_E04');
    expect(epr([qAnswerId('E06', 'not_sure')])).not.toContain('q_E04');
    const card = DOMAIN_CARDS.find((c) => c.id === 'E04')!;
    expect([card.single, card.exclusive]).toEqual([false, ['not_sure']]);
  });

  it('Zoll: Anmeldung und Vertretung fragen ihr Land getrennt, Ausfuhr und Einfuhr fuer sich', () => {
    const both = log([qAnswerId('GX_clearance', 'customs_declarations'), qAnswerId('GX_clearance', 'customs_representation'),
      qAnswerId('GX_declaration_direction', 'export')]);
    expect(both).toEqual(['q_G01', 'q_G03', 'q_GX_clearance', 'q_GX_declaration_direction', 'q_GL_declarations_export', 'q_GX_representation_direction', 'q_GL_customs_representation']);
    const twoWays = log([qAnswerId('GX_clearance', 'customs_declarations'), qAnswerId('GX_declaration_direction', 'export'), qAnswerId('GX_declaration_direction', 'import')]);
    expect(twoWays).toContain('q_GL_declarations_export');
    expect(twoWays).toContain('q_GL_declarations_import');
    expect(twoWays).not.toContain('q_GL_customs_representation');
    // Die Richtung der Vertretung wird eigens gefragt, nicht aus der Anmeldung uebernommen.
    expect(twoWays).not.toContain('q_GX_representation_direction');
    const rep = DOMAIN_CARDS.find((c) => c.id === 'GX_representation_direction')!;
    expect([rep.single, rep.options, rep.exclusive]).toEqual([false, ['export', 'import', 'not_sure'], ['not_sure']]);
    // Richtung offen: ein Land fuer die Anmeldung, ohne Richtung zu unterstellen.
    expect(log([qAnswerId('GX_clearance', 'customs_declarations'), qAnswerId('GX_declaration_direction', 'not_sure')])).toContain('q_GL_customs_declarations');
    // Leistung selbst offen: die gemeinsame Laenderfrage bleibt.
    expect(log([qAnswerId('GX_clearance', 'not_sure')])).toEqual(['q_G01', 'q_G03', 'q_GX_clearance', 'q_GL_customs_clearance']);
  });

  it('"Gleiche Laender uebernehmen" gibt es nur neben der Zollanmeldung', () => {
    const card = DOMAIN_CARDS.find((c) => c.id === 'GL_customs_representation')!;
    expect(offeredOptions(card, new Set([qAnswerId('GX_clearance', 'customs_representation')]))).toEqual(['not_sure']);
    expect(offeredOptions(card, new Set([qAnswerId('GX_clearance', 'customs_representation'), qAnswerId('GX_clearance', 'customs_declarations')]))).toEqual(['same_countries', 'not_sure']);
    // Die Antwort schliesst eigene Laender aus und laesst sich wieder abwaehlen.
    expect(card.exclusive).toContain('same_countries');
  });

  it('die neuen Karten tragen Texte in allen vier Sprachen', () => {
    for (const lang of ['en', 'de', 'es', 'tr']) {
      const w = JSON.parse(readFileSync(resolve(__dirname, `../../../public/locales/${lang}/home.json`), 'utf8')).wizard;
      for (const id of ['E04', 'E09', 'E13', 'EX_report_scope', 'GX_declaration_direction', 'GX_representation_direction']) {
        expect(w.steps[`q_${id}`].title, `${lang} ${id}`).toBeTruthy();
        for (const o of DOMAIN_CARDS.find((c) => c.id === id)!.options) expect(w.cards[`q_${id}_${o}`]?.title, `${lang} ${id} ${o}`).toBeTruthy();
      }
      expect(w.cards.q_GL_same_countries?.title, lang).toBeTruthy();
    }
  });
});

describe('Testfragen (Fachpruefung 22.12.2026)', () => {
  const groups = new Set([qAnswerId('D01', 'policies_and_agreements'), qAnswerId('D02', 'customers_or_potential_customers')]);
  it('normale Konten und Gaeste sehen DX_transfer und EX_check_scope nicht', () => {
    enableTestCards(() => false);
    expect(domainStepsFor('data-privacy', groups)).not.toContain('q_DX_transfer');
    expect(domainStepsFor('product-packaging', new Set([qAnswerId('E06', 'check_requirements')]))).not.toContain('q_EX_check_scope');
  });
  it('im Testmodus folgen sie auf ihre Ausgangsfrage', () => {
    enableTestCards(() => true);
    try {
      const steps = domainStepsFor('data-privacy', groups);
      expect(steps.indexOf('q_DX_transfer')).toBeGreaterThan(steps.indexOf('q_D04'));
      expect(domainStepsFor('product-packaging', new Set([qAnswerId('E06', 'check_requirements')]))).toContain('q_EX_check_scope');
      expect(domainStepsFor('data-privacy', new Set([qAnswerId('D01', 'privacy_review_and_advice'), qAnswerId('D12', 'using_data_across_countries')]))).toContain('q_DX_transfer');
    } finally { enableTestCards(() => false); }
  });
});
