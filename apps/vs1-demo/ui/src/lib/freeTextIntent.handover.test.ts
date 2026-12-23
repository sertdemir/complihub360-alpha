import { describe, it, expect } from 'vitest';
import { readFreeText, wizardPrefill } from './freeTextIntent';

// Fachpruefung 23.12.2026: erkannte Detailleistung bis in den Wizard.
describe('Freitext -> Wizard, Detailleistung', () => {
  it('D04: Kundendaten in den USA speichern -> Datentransfer vorbelegt, USA als Datenziel', () => {
    for (const q of ['We want to store customer data in the USA', 'Wir wollen Kundendaten in den USA speichern']) {
      const i = readFreeText(q);
      expect(i.topics).toContain('data_transfer');
      expect(i.countryRoles?.US).toBe('data_destination');
      const pre = wizardPrefill(i).domainAnswers;
      expect(pre.D01).toContain('privacy_review_and_advice');
      expect(pre.D12).toContain('using_data_across_countries');
      expect(pre.DX_transfer).toEqual(['@US']);
    }
  });

  it('R03: Sicherheitsunterlagen + Einfuhranmeldung -> Produktunterlagen und Zollanmeldung (Einfuhr)', () => {
    const pre = wizardPrefill(readFreeText('We need product safety documents and an import declaration for France')).domainAnswers;
    expect(pre.R01).toContain('product_registrations_and_compliance_documents');
    expect(pre.G01).toContain('customs_clearance');
    expect(pre.GX_clearance).toEqual(['customs_declarations']);
    expect(pre.GX_declaration_direction).toEqual(['import']);
  });

  it('Allgemeine Abfertigung bleibt ohne Zollanmeldung', () => {
    const pre = wizardPrefill(readFreeText('We need customs clearance for goods to France')).domainAnswers;
    expect(pre.GX_clearance).toBeUndefined();
  });
});
