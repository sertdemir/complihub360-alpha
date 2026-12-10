import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DOMAIN_CARDS, answeredDomainSteps, domainStepsFor, openDomainSteps, qAnswerId } from './wizardDomainCards';
import { buildProfile, flowFor, pagesFor, selectionFromProfile } from './AnimatedWizard';

const bank = JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/wizard/CompliHub360_Wizard_Question_Bank_v1.0_2026-10-20.json'), 'utf8')) as {
  groups: Array<{ id: string; cards: Array<{ id: string; options: string[]; mode: string }> }>;
};
const bankCard = (id: string) => bank.groups.flatMap((g) => g.cards.map((c) => ({ ...c, group: g.id }))).find((c) => c.id === id)!;
const en = JSON.parse(readFileSync(resolve(__dirname, '../../../public/locales/en/home.json'), 'utf8')).wizard as {
  steps: Record<string, { title: string }>; cards: Record<string, { title: string }>;
};
const extras = { establishment: [], planned: [], check: [], expand: [], stock: [], plannedStock: [] };

describe('domain cards · Question Bank v1.0', () => {
  it('every card exists in the Question Bank, in its group, with the same mode', () => {
    for (const c of DOMAIN_CARDS) {
      const b = bankCard(c.id);
      expect(b, c.id).toBeTruthy();
      expect(b.group, c.id).toBe(c.area);
      expect(b.mode === 'Choose one', c.id).toBe(c.single);
    }
  });

  it('keeps the number and order of answers (R02 opens "More product types")', () => {
    for (const c of DOMAIN_CARDS) {
      const b = bankCard(c.id);
      if (c.id === 'R02') { expect(c.options).toHaveLength(12); continue; }
      expect(c.options, c.id).toHaveLength(b.options.length);
    }
  });

  it('has a question text and a text for every answer', () => {
    for (const c of DOMAIN_CARDS) {
      expect(en.steps[`q_${c.id}`]?.title, c.id).toBeTruthy();
      for (const o of c.options) expect(en.cards[`q_${c.id}_${o}`]?.title, `${c.id}/${o}`).toBeTruthy();
    }
  });

  it('a follow-up points at an earlier card of the same area and at answers that exist', () => {
    const seen = new Map<string, (typeof DOMAIN_CARDS)[number]>();
    for (const c of DOMAIN_CARDS) {
      if (c.when) {
        const src = seen.get(c.when.card);
        expect(src?.area, c.id).toBe(c.area);
        for (const o of c.when.any) expect(src!.options, `${c.id} → ${o}`).toContain(o);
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
    expect(domainStepsFor('logistics-customs', new Set([qAnswerId('G01', 'warehousing_fulfillment')]))).toEqual(['q_G01', 'q_G06']);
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
