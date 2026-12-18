import { render, screen } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';

// ─── /search als ehrliche Bruecke (Canvas A1 · B3 · C2 · D2) ─────────────────
// Gegenprobe: nichts von der alten Platzhalter-Antwort (feste Quellen, feste
// Pflichten mit Risikostufe, Vorschau-Badge) darf auf irgendeinem Weg erscheinen.

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'query' in o ? `${k}|${o.query}` : k), i18n: { resolvedLanguage: 'de' } }),
}));

import { SearchResultPage } from './SearchResultPage';

function WizardProbe() {
  const state = useLocation().state as { freeText?: unknown } | null;
  return <pre data-testid="wizard-state">{JSON.stringify(state?.freeText ?? null)}</pre>;
}
const at = (url: string) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/:locale/search" element={<SearchResultPage />} />
      <Route path="/:locale/wizard" element={<WizardProbe />} />
    </Routes>
  </MemoryRouter>,
);
const OLD = [/UStG §18i/, /2006\/112/, /VerpackG/, /search\.obligations/, /search\.previewBadge/, /search\.answerEyebrow/, /search\.sev\./];

describe('Suchseite', () => {
  it('unklare Frage: Ueberschrift, Grenze benannt, Weg zum Menschen, Bruecke', () => {
    at('/de/search?q=Wie%20fange%20ich%20an%3F');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('search.answerTitleFor|Wie fange ich an?');
    expect(screen.getByText('search.noAnswerTitle')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'search.humanLink' }).getAttribute('href')).toBe('/de/contact?lane=support');
    expect(screen.getByRole('button', { name: /search\.bridgeCta/ })).toBeInTheDocument();
    for (const re of OLD) expect(screen.queryByText(re)).not.toBeInTheDocument();
  });

  it('passender Bereich nach Stichwort, mit Link und Hinweis', () => {
    at('/de/search?q=Brauche%20ich%20eine%20Cookie-Einwilligung%3F');
    expect(screen.getByText('search.areasTitleOne')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /register\.domains\.dataPrivacy/ });
    expect(link.getAttribute('href')).toBe('/de/compliance/data-privacy');
    expect(screen.getByText('search.areasNote')).toBeInTheDocument();
  });

  it('ohne Treffer kein Bereichs-Block; ohne Frage traegt der Hinweis die h1', () => {
    at('/de/search?q=Hallo');
    expect(screen.queryByTestId('search-areas')).not.toBeInTheDocument();
    at('/de/search');
    expect(screen.getAllByRole('heading', { level: 1 }).some((h) => h.textContent === 'search.noAnswerTitle')).toBe(true);
  });

  // Auftrag der Fachpruefung, 18.12.2026: erst eine kurze Antwort, dann der
  // passende naechste Schritt in den bestehenden Wizard.
  it('verstandene Frage: Antwort, "What we understood", Weg in den Wizard mit Frage und Verstandenem', () => {
    const q = 'Our accountant stopped doing our Dutch VAT returns. Can someone take over?';
    at(`/de/search?q=${encodeURIComponent(q)}`);
    expect(screen.getByTestId('free-text-answer')).toBeInTheDocument();
    expect(screen.getByText(/freeText\.body\.takeoverIn/)).toBeInTheDocument();
    expect(screen.getByText('freeText.understood')).toBeInTheDocument();
    expect(screen.queryByText('search.noAnswerTitle')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /freeText\.ctaService/ }));
    const passed = JSON.parse(screen.getByTestId('wizard-state').textContent ?? 'null');
    expect(passed.question).toBe(q);
    expect(passed.intent).toMatchObject({ area: 'tax-vat', countries: ['NL'], context: ['changing_providers'] });
    expect(passed.intent.service.key).toBe('vat_returns');
  });

  it('"Edit my question" setzt den Fokus ins Eingabefeld', () => {
    at('/de/search?q=Dutch%20VAT%20returns');
    fireEvent.click(screen.getByRole('button', { name: 'freeText.edit' }));
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
  });
});
