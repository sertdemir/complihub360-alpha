import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { SearchProfile } from '../wizard/WizardContext';

// ─── Zusatzfragen einer Lagerregel im Lagerschritt (29.11.2026) ───────────────
// Die erste deutsche Regel steht als ENTWURF im Register und stellt im Wizard
// keine Frage. Dieser Test schaltet eine KOPIE frei, um zu pruefen, was der
// Wizard nach einer Freigabe taete: Die Fragen stehen im bestehenden
// Lagerschritt, nur wo sie etwas entscheiden, und die Antwort landet in
// `details.ruleInputs`. Reviewer und Datum sind Platzhalter, keine Freigabe.

vi.mock('@complihub/compliance-engine', async (orig) => {
  const m = await orig<typeof import('@complihub/compliance-engine')>();
  // Die Regel selbst stellt seit Fassung 2 nur noch die Frage zum Versandweg.
  // Die zweite Frage hier ist eine TEST-Angabe: sie prueft, dass der Wizard
  // eine bedingte Frage (`ask_when`) nur stellt, wo sie zutrifft.
  const extra = {
    key: 'marketplace_supplier', question_en: 'For these orders, who is treated as the supplier for VAT?',
    options: [{ value: 'marketplace', label_en: 'The marketplace' }, { value: 'own_business', label_en: 'My business' }, { value: 'not_sure', label_en: 'Not sure or it varies' }],
    ask_when: [{ fact: 'channels', includes: 'marketplaces' }],
  };
  return { ...m, STORAGE_RULES: [{ ...m.DE_VAT_LOCAL_STOCK, required_inputs: [...(m.DE_VAT_LOCAL_STOCK.required_inputs ?? []), extra], review: { status: 'released', reviewer: 'TEST', reviewed_on: '2026-11-29' } }] };
});
vi.mock('./MarketsDrawer', () => ({ WizardDrawerLayer: () => null, COUNTRY_INFO: {} }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => (typeof opts?.defaultValue === 'string' ? (opts.defaultValue as string) : key),
    i18n: { resolvedLanguage: 'en', exists: () => true },
  }),
}));

import { AnimatedWizard, buildProfile, selectionFromProfile, ruleInputsOf, emptyExtras } from './AnimatedWizard';

const SHIP = 'de-vat-local-stock-consumers.ships_from_local_stock';
const MARKETPLACE = 'de-vat-local-stock-consumers.marketplace_supplier';

// US-Haendler, physische Waren, Privatkunden, plant Deutschland als Markt und als Lager.
const profile = (over: Partial<NonNullable<SearchProfile['details']>> = {}): SearchProfile => ({
  country: 'US', markets: ['US'], categories: ['tax-vat'], businessModel: 'other',
  details: {
    situation: 'operating', goals: ['expansion'], offering: ['physical'], customers: 'consumers', channels: ['own-site'], marketsStatus: '',
    establishment: ['US'], plannedEstablishment: [], plannedMarkets: ['DE'], stock: ['US'], plannedStock: ['DE'],
    stockStatus: { US: 'confirmed' }, plannedStockStatus: { DE: 'unconfirmed' }, helpIdentify: false, eprProducts: [], packaging: [], ...over,
  },
} as unknown as SearchProfile);

const open = (p: SearchProfile) => {
  const onComplete = vi.fn();
  render(<AnimatedWizard interactive showHeader={false} onComplete={onComplete} initialProfile={p} initialStep="plannedStock" />);
  return onComplete;
};

describe('Wizard · Zusatzfragen der Lagerregel', () => {
  it('stellt die Frage zum Versandweg im geplanten Lager, wo Deutschland genannt ist — nicht beim heutigen Lager in den USA', () => {
    open(profile());
    const box = screen.getByTestId('storage-questions-plannedStock');
    expect(within(box).getByText('Do you ship orders to consumers in Germany from stock held in Germany?')).toBeInTheDocument();
    expect(within(box).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Yes, we already do', 'Not yet, but we plan to', 'No, and we don’t plan to', 'Not sure']);
    expect(screen.queryByTestId('storage-questions-stock')).toBeNull();
    // Kein Marktplatz: die zweite Frage wird nicht gestellt.
    expect(screen.queryByText('For these orders, who is treated as the supplier for VAT?')).toBeNull();
  });

  it('stellt die Marktplatzfrage nur bei Marktplatzverkaeufen', () => {
    open(profile({ channels: ['own-site', 'marketplaces'] }));
    const box = screen.getByTestId('storage-questions-plannedStock');
    expect(within(box).getByText('For these orders, who is treated as the supplier for VAT?')).toBeInTheDocument();
    expect(within(box).getAllByRole('radio').slice(4).map((r) => r.textContent)).toEqual(['The marketplace', 'My business', 'Not sure or it varies']);
  });

  it('stellt keine Frage, wenn die Regel nicht in Betracht kommt: Sitz in der EU oder keine Kunden in Deutschland', () => {
    open(profile({ establishment: ['FR'] }));
    expect(screen.queryByTestId('storage-questions-plannedStock')).toBeNull();
  });

  it('eine Antwort je Frage, abwaehlbar; keine Antwort ist erlaubt', () => {
    open(profile());
    const radios = () => within(screen.getByTestId('storage-questions-plannedStock')).getAllByRole('radio');
    fireEvent.click(radios()[0]);
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false', 'false']);
    fireEvent.click(radios()[2]);
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true', 'false']);
    fireEvent.click(radios()[2]);
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false', 'false']);
  });
});

describe('Wizard · Antworten der Zusatzfragen im Profil', () => {
  it('landen als ruleInputs in den Details und ueberstehen den Rundweg', () => {
    const sel = new Set(['United States', 'off:physical', 'cu:consumers', 'stock:United States', `rin:${SHIP}=not_sure`, `rin:${MARKETPLACE}=marketplace`]);
    expect(ruleInputsOf(sel)).toEqual({ [SHIP]: 'not_sure', [MARKETPLACE]: 'marketplace' });
    const p = buildProfile(sel, [], emptyExtras());
    expect(p.details?.ruleInputs).toEqual({ [SHIP]: 'not_sure', [MARKETPLACE]: 'marketplace' });
    const back = selectionFromProfile(p);
    expect(back.selected.has(`rin:${SHIP}=not_sure`)).toBe(true);
    expect(buildProfile(back.selected, back.extraMarkets, back.countryExtras).details?.ruleInputs).toEqual(p.details?.ruleInputs);
  });

  it('ohne Antwort gibt es das Feld nicht: nichts wird als "nein" gespeichert', () => {
    const p = buildProfile(new Set(['United States', 'off:physical', 'stock:United States']), [], emptyExtras());
    expect(p.details && 'ruleInputs' in p.details).toBe(false);
  });
});
