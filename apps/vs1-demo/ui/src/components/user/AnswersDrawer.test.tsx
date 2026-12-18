import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AnswersDrawer } from './AnswersDrawer';
import type { SearchProfile } from '../wizard/WizardContext';

// ─── Antworten-Schublade v1a (Canvas-Wahl 1B · 2A · 3C · 4A · 5A · 6C) ───────
// t() liefert den Schluessel (mit Interpolation angehaengt), damit die Tests
// den Copy-Platz pruefen, nicht eine Sprache.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts && typeof opts.answer === 'string' ? `${key}|${opts.answer}` : key,
    i18n: { resolvedLanguage: 'en' },
  }),
}));
// Die Laenderliste bringt Fokusfalle und Katalog mit; hier zaehlt nur, ob sie aufgeht.
vi.mock('../home/MarketsDrawer', () => ({
  WizardDrawerLayer: ({ marketsOpen }: { marketsOpen: boolean }) => (marketsOpen ? <div>country-list-open</div> : null),
  COUNTRY_INFO: {},
}));
const updateSessionAnswers = vi.hoisted(() => vi.fn());
vi.mock('../../api/sessions', () => ({ updateSessionAnswers: (...a: unknown[]) => updateSessionAnswers(...a) }));

const BASE: Partial<SearchProfile> = {
  country: 'DE', markets: ['DE', 'IT'], categories: ['tax-vat', 'product-packaging'],
  businessType: 'ecommerce', businessTypeNote: 'D2C e-commerce',
  details: { situation: 'existing', offering: ['physical'], establishment: ['DE'], stock: ['not-sure'], eprProducts: ['other'], packaging: ['shipping'] },
};

const setup = (profile: Partial<SearchProfile> = BASE) => {
  const onSaved = vi.fn();
  render(<AnswersDrawer open onClose={() => {}} sessionId="s1" sessionLabel="Shop" profile={profile} onSaved={onSaved} />);
  return { onSaved };
};
const step = (title: string) => screen.getByText(title).closest('section') as HTMLElement;
const openStep = (title: string) => fireEvent.click(screen.getByText(title).closest('button') as HTMLElement);
const option = (key: string) => screen.getAllByRole('checkbox').concat(screen.queryAllByRole('radio'))
  .find((b) => b.textContent?.includes(`wizard.cards.${key}.title`)) as HTMLElement;

beforeEach(() => { updateSessionAnswers.mockReset(); updateSessionAnswers.mockResolvedValue(undefined); });

describe('AnswersDrawer · v1a', () => {
  it('1B · 2A: groups like the wizard rail, conditional steps only when they apply', () => {
    setup();
    expect(screen.getByText('wizard.rail.business')).toBeInTheDocument();
    expect(screen.getByText('answersDrawer.steps.stock')).toBeInTheDocument();
    expect(screen.getByText('answersDrawer.steps.eprProducts')).toBeInTheDocument();
    // Ohne physische Produkte und ohne EPR-Bereich: weder Lager noch EPR.
    setup({ ...BASE, categories: ['tax-vat'], details: { ...BASE.details!, offering: ['services'] } });
    expect(screen.getAllByText('answersDrawer.steps.stock')).toHaveLength(1);
    expect(screen.getAllByText('answersDrawer.steps.eprProducts')).toHaveLength(1);
  });

  it('5A: a collapsed "Not sure" reads as still open, muted', () => {
    setup();
    const chip = step('answersDrawer.steps.stock').querySelector('.bg-surface-tertiary');
    expect(chip?.textContent).toBe('wizard.review.notSure');
  });

  it('4A: Not sure replaces the other answers of the step, like the wizard', () => {
    setup();
    openStep('answersDrawer.steps.offering');
    fireEvent.click(option('offServices'));
    expect(option('offPhysical')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(option('notSure'));
    expect(option('notSure')).toHaveAttribute('aria-checked', 'true');
    expect(option('offPhysical')).toHaveAttribute('aria-checked', 'false');
    expect(option('offServices')).toHaveAttribute('aria-checked', 'false');
  });

  it('3C: the establishment step offers the wizard\'s country list', () => {
    setup();
    openStep('answersDrawer.steps.establishment');
    fireEvent.click(screen.getByRole('button', { name: 'answersDrawer.otherCountry' }));
    expect(screen.getByText('country-list-open')).toBeInTheDocument();
  });

  it('Escape in the country list leaves the drawer and its unsaved changes open', () => {
    const onClose = vi.fn();
    render(<AnswersDrawer open onClose={onClose} sessionId="s1" sessionLabel="Shop" profile={BASE} onSaved={() => {}} />);
    openStep('answersDrawer.steps.establishment');
    fireEvent.click(screen.getByRole('button', { name: 'answersDrawer.otherCountry' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('6C: dropping physical products names the stock answer before saving, and saving drops it', async () => {
    setup();
    expect(screen.queryByText(/answersDrawer\.removes\.stock/)).not.toBeInTheDocument();
    openStep('answersDrawer.steps.offering');
    fireEvent.click(option('offPhysical'));
    fireEvent.click(option('offServices'));
    expect(screen.queryByText('answersDrawer.steps.stock')).not.toBeInTheDocument();
    expect(screen.getByText('answersDrawer.removes.stock|wizard.cards.notSure.title')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'answersDrawer.save' }));
    await waitFor(() => expect(updateSessionAnswers).toHaveBeenCalledTimes(1));
    const saved = updateSessionAnswers.mock.calls[0][1] as SearchProfile;
    expect(saved.details).toMatchObject({ offering: ['services'], stock: [], establishment: ['DE'] });
    expect(saved.markets).toEqual(['DE', 'IT']);
  });

  it('saves a changed establishment into details', async () => {
    setup();
    openStep('answersDrawer.steps.establishment');
    fireEvent.click(screen.getAllByRole('checkbox').find((b) => b.textContent?.includes('wizard.cards.italy.title')) as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'answersDrawer.save' }));
    await waitFor(() => expect(updateSessionAnswers).toHaveBeenCalled());
    expect((updateSessionAnswers.mock.calls[0][1] as SearchProfile).details?.establishment).toEqual(['DE', 'IT']);
  });

  it('an older profile without details opens cleanly and keeps markets and areas required', async () => {
    setup({ country: 'DE', markets: ['DE'], categories: ['tax-vat'], businessTypeNote: 'D2C e-commerce' });
    expect(step('answersDrawer.steps.situation').textContent).toContain('answersDrawer.none');
    openStep('wizard.review.domains');
    fireEvent.click(screen.getAllByRole('checkbox').find((b) => b.textContent?.includes('wizard.cards.vatTax.title')) as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'answersDrawer.save' }));
    expect(updateSessionAnswers).not.toHaveBeenCalled();
  });
});

// ─── Strecken im Editor (Befund der Fachpruefung, 14.12.2026) ────────────────
describe('AnswersDrawer · gespeicherte Strecken', () => {
  const ROUTES: Partial<SearchProfile> = {
    country: 'DE', markets: ['DE', 'UK', 'US'], categories: ['logistics-customs'],
    businessType: 'ecommerce', businessTypeNote: 'D2C e-commerce',
    details: {
      situation: 'existing', offering: ['physical'], establishment: ['DE'], stock: ['DE'], eprProducts: [], packaging: [],
      domainAnswers: { G01: ['shipping_freight'], G04: ['both'], G02_parcel: ['@DE>UK'], G02_freight: ['@DE>US'] },
    },
  };
  const sectionOf = (k: string) => document.getElementById(`answers-${k}`) as HTMLElement;
  const open = (k: string) => fireEvent.click(sectionOf(k).querySelector('button') as HTMLElement);
  const saved = () => ((updateSessionAnswers.mock.calls[0][1] as SearchProfile).details as { domainAnswers: Record<string, string[]> }).domainAnswers;

  it('zeigt beide gespeicherten Paare, zugeklappt und aufgeklappt, nicht "nichts gewaehlt"', () => {
    setup(ROUTES);
    for (const k of ['q_G02_parcel', 'q_G02_freight']) expect(sectionOf(k).textContent).not.toContain('answersDrawer.none');
    open('q_G02_parcel');
    expect(sectionOf('q_G02_parcel').querySelectorAll('[data-testid="route-row"]')).toHaveLength(1);
    expect(sectionOf('q_G02_parcel').textContent).toContain('United Kingdom');
  });

  it('eine Strecke entfernen und speichern: die andere Versandart bleibt unveraendert', async () => {
    setup(ROUTES);
    open('q_G02_parcel');
    fireEvent.click(sectionOf('q_G02_parcel').querySelector('[data-testid="route-row"] button') as HTMLElement);
    expect(sectionOf('q_G02_parcel').querySelectorAll('[data-testid="route-row"]')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'answersDrawer.save' }));
    await waitFor(() => expect(updateSessionAnswers).toHaveBeenCalled());
    expect(saved().G02_parcel ?? []).toEqual([]);
    expect(saved().G02_freight).toEqual(['@DE>US']);
  });

  it('"Discard" laesst beide Paare unveraendert', () => {
    setup(ROUTES);
    open('q_G02_parcel');
    fireEvent.click(sectionOf('q_G02_parcel').querySelector('[data-testid="route-row"] button') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'answersDrawer.discard' }));
    open('q_G02_parcel');
    expect(sectionOf('q_G02_parcel').querySelectorAll('[data-testid="route-row"]')).toHaveLength(1);
    open('q_G02_freight');
    expect(sectionOf('q_G02_freight').querySelectorAll('[data-testid="route-row"]')).toHaveLength(1);
    expect(updateSessionAnswers).not.toHaveBeenCalled();
  });

  it('ohne Aenderung bleibt "Speichern" aus: das Oeffnen allein aendert nichts', () => {
    setup(ROUTES);
    open('q_G02_parcel');
    expect((screen.getByRole('button', { name: 'answersDrawer.save' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

// ─── Antwort mit Bedingung im Editor (Befund der Fachpruefung, 18.12.2026) ───
describe('AnswersDrawer · Antwort mit Bedingung', () => {
  const EPR: Partial<SearchProfile> = {
    country: 'FR', markets: ['DE', 'FR'], categories: ['product-packaging'],
    businessType: 'ecommerce', businessTypeNote: 'D2C e-commerce',
    details: {
      situation: 'existing', offering: ['physical'], establishment: ['FR'], stock: ['FR'], eprProducts: ['other'], packaging: ['shipping'],
      domainAnswers: { E06: ['reporting_and_fees'], E05: ['@DE', '@FR'], E09: ['quote_packaging_system_participation_de'] },
    },
  };
  const sectionOf = (k: string) => document.getElementById(`answers-${k}`) as HTMLElement;

  it('zeigt die Bezeichnung statt der Id, zugeklappt und aufgeklappt', () => {
    setup(EPR);
    expect(sectionOf('q_E09').textContent).toContain('wizard.cards.q_E09_quote_packaging_system_participation_de.title');
    expect(sectionOf('q_E09').textContent).not.toContain('q_E09:quote_packaging_system_participation_de');
    fireEvent.click(sectionOf('q_E09').querySelector('button') as HTMLElement);
    expect(sectionOf('q_E09').textContent).not.toContain('q_E09:quote_packaging_system_participation_de');
  });
});
