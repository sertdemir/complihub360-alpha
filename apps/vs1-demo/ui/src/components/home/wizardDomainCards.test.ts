import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DOMAIN_CARDS, answeredDomainSteps, conditionsOf, domainStepsFor, openDomainSteps, qAnswerId, selectionOfDomainAnswers } from './wizardDomainCards';
import { buildProfile, flowFor, pagesFor, selectionFromProfile } from './AnimatedWizard';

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
      const b = bankCard(c.copy ?? c.id);
      expect(b, c.id).toBeTruthy();
      expect(b.group, c.id).toBe(c.area);
      expect(b.mode === 'Choose one', c.id).toBe(c.single);
    }
  });

  it('keeps the number and order of answers (R02 opens "More product types")', () => {
    for (const c of DOMAIN_CARDS) {
      const b = bankCard(c.copy ?? c.id);
      if (c.id === 'R02') { expect(c.options).toHaveLength(12); continue; }
      // J03 je Rechtsthema: eine Teilmenge der Antworten, in derselben Reihenfolge.
      if (c.copy) { expect(c.options.length, c.id).toBeLessThanOrEqual(b.options.length); continue; }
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
    expect(ids('corporate-structure', [qAnswerId('C01', 'new_company_formation'), qAnswerId('C05', 'companies_or_organizations')])).toContain('q_C06');
    expect(ids('corporate-structure', [qAnswerId('C01', 'new_company_formation'), qAnswerId('C05', 'not_decided_yet')])).not.toContain('q_C06');
    expect(ids('tax-vat', [qAnswerId('T01', 'tax_registration'), qAnswerId('T03', 'vat_gst')])).not.toContain('q_T10');
    expect(ids('tax-vat', [qAnswerId('T01', 'tax_registration'), qAnswerId('T03', 'business_income_tax')])).toContain('q_T10');
  });

  it('a follow-up points at an earlier card of the same area and at answers that exist', () => {
    const seen = new Map<string, (typeof DOMAIN_CARDS)[number]>();
    for (const c of DOMAIN_CARDS) {
      for (const w of conditionsOf(c)) {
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
    expect(domainStepsFor('tax-vat', sel)).toEqual(['q_T01', 'q_T03', 'q_T05']);
  });

  it('"Not sure" on the service question opens no follow-up', () => {
    expect(domainStepsFor('tax-vat', new Set([qAnswerId('T01', 'not_sure')]))).toEqual(['q_T01']);
  });

  it('a second-level follow-up needs its own source question to be asked', () => {
    // H08 haengt an H07, H07 an "Safety data sheets / hazard labels" in H03.
    const orphan = new Set([qAnswerId('H07', 'both')]);
    expect(domainStepsFor('environment', orphan)).toEqual(['q_H01', 'q_H03']);
    const full = new Set([qAnswerId('H03', 'safety_data_sheets_hazard_labels'), qAnswerId('H07', 'both')]);
    expect(domainStepsFor('environment', full)).toEqual(['q_H01', 'q_H03', 'q_H07', 'q_H08']);
  });

  it('warehousing and customs are asked separately (G06 only with warehousing)', () => {
    expect(domainStepsFor('logistics-customs', new Set([qAnswerId('G01', 'customs_clearance')]))).toEqual(['q_G01', 'q_G03']);
    expect(domainStepsFor('logistics-customs', new Set([qAnswerId('G01', 'warehousing_fulfillment')]))).toEqual(['q_G01', 'q_G06', 'q_G08']);
  });
});

describe('domain cards · J03 per legal topic', () => {
  const J = (t: string) => `q_J03_${t}`;
  const all = ['advice_or_review', 'prepare_or_update_documents', 'applications_or_registrations', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'];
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
      expect(c.options, c.id).toEqual(expect.arrayContaining(['advice_or_review', 'change_provider_take_over_existing', 'not_sure']));
    }
  });

  it('asks the action once per chosen topic, after the topic\'s own question', () => {
    const sel = new Set([qAnswerId('J01', 'contracts_and_agreements'), qAnswerId('J01', 'business_disputes_or_claims')]);
    expect(domainStepsFor('legal-advisory', sel)).toEqual([
      'q_J01', 'q_J06', J('contracts_and_agreements'), 'q_J08', 'q_J09', J('business_disputes_or_claims'),
    ]);
  });

  it('notary asks J13 only, and "Not sure" in J01 asks no action at all', () => {
    expect(domainStepsFor('legal-advisory', new Set([qAnswerId('J01', 'notary_services_and_document_authentication')]))).toEqual(['q_J01', 'q_J13']);
    expect(domainStepsFor('legal-advisory', new Set([qAnswerId('J01', 'not_sure')]))).toEqual(['q_J01']);
  });

  it('stores the action per topic', () => {
    const answers = {
      J01: ['contracts_and_agreements', 'business_disputes_or_claims'],
      J03_contracts_and_agreements: ['ongoing_legal_support'],
      J03_business_disputes_or_claims: ['help_with_a_dispute_or'],
    };
    expect(answeredDomainSteps(['legal-advisory'], answers)).toEqual([{
      area: 'legal-advisory',
      cards: [
        { id: 'J01', options: ['contracts_and_agreements', 'business_disputes_or_claims'] },
        { id: 'J03_contracts_and_agreements', options: ['ongoing_legal_support'] },
        { id: 'J03_business_disputes_or_claims', options: ['help_with_a_dispute_or'] },
      ],
    }]);
  });

  it('carries an answer saved before the split to each chosen topic that allows it', () => {
    const sel = selectionOfDomainAnswers({
      J01: ['contracts_and_agreements', 'business_disputes_or_claims', 'notary_services_and_document_authentication'],
      J03: ['ongoing_legal_support', 'advice_or_review'],
    });
    expect(sel.has(qAnswerId('J03_contracts_and_agreements', 'ongoing_legal_support'))).toBe(true);
    expect(sel.has(qAnswerId('J03_contracts_and_agreements', 'advice_or_review'))).toBe(true);
    // Geschaeftliche Streitfaelle kennen keine laufende Betreuung.
    expect(sel.has(qAnswerId('J03_business_disputes_or_claims', 'ongoing_legal_support'))).toBe(false);
    expect(sel.has(qAnswerId('J03_business_disputes_or_claims', 'advice_or_review'))).toBe(true);
    expect([...sel].some((id) => id.startsWith('q_J03_notary'))).toBe(false);
  });

  it('a topic\'s own answer wins over the answer saved before the split', () => {
    const sel = selectionOfDomainAnswers({
      J01: ['contracts_and_agreements'], J03: ['advice_or_review'], J03_contracts_and_agreements: ['prepare_or_update_documents'],
    });
    expect(sel.has(qAnswerId('J03_contracts_and_agreements', 'advice_or_review'))).toBe(false);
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
    expect(openDomainSteps(['tax-vat'], answers)).toEqual([{ area: 'tax-vat', open: ['q_T05'] }]);
    expect(openDomainSteps(['tax-vat'], { ...answers, T05: ['not_sure'] })).toEqual([]);
  });

  it('lists what was answered, per area, and ignores unknown answers', () => {
    expect(answeredDomainSteps(['tax-vat', 'environment'], { T01: ['tax_registration', 'nonsense'], X99: ['a'] })).toEqual([
      { area: 'tax-vat', cards: [{ id: 'T01', options: ['tax_registration'] }] },
    ]);
  });
});
