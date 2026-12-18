import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ProviderStateHead } from './ProviderStates';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: { shown?: number; count?: number }) => (o?.shown !== undefined ? `${key}#${o.shown}/${o.count}` : key),
    i18n: { resolvedLanguage: 'en' },
  }),
}));

// Befund der Fachpruefung auf Beta ef972da2 (18.12.2026): Kopf "1 full match ·
// 3 partial matches", sichtbar drei Karten. Die Differenz steht im Kopf.
describe('ProviderStateHead · sichtbare Treffer', () => {
  const summary = { state: 'confirmed' as const, confirmed: 4, full: 1, partial: 3, options: 1 };
  it('nennt "x von y", wenn weniger Treffer sichtbar sind als gezaehlt', () => {
    render(<ProviderStateHead summary={summary} shownMatches={3} />);
    expect(screen.getByTestId('match-head-shown')).toHaveTextContent('results:partners.shownMatches#3/4');
  });
  it('schweigt, wenn alle Treffer sichtbar sind', () => {
    render(<ProviderStateHead summary={summary} shownMatches={4} />);
    expect(screen.queryByTestId('match-head-shown')).not.toBeInTheDocument();
  });
});
