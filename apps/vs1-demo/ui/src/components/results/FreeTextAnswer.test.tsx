import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { WhatYouAsked } from './FreeTextAnswer';
import { readFreeText } from '../../lib/freeTextIntent';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { resolvedLanguage: 'en' } }),
}));

// "What you asked" (Fachpruefung, 18.12.2026): Frage und erste Orientierung als
// zwei getrennte Texte; ohne Freitext entfaellt der Abschnitt.
describe('WhatYouAsked', () => {
  it('zeigt Frage und Orientierung getrennt, mit Hinweis auf die bestaetigten Antworten', () => {
    const question = 'Our accountant stopped doing our Dutch VAT returns. Can someone take over?';
    render(<WhatYouAsked record={{ question, intent: readFreeText(question) }} />);
    expect(screen.getByTestId('what-you-asked-question')).toHaveTextContent(question);
    expect(screen.getByText(/freeText\.body\.takeoverIn/)).toBeInTheDocument();
    expect(screen.getByText('freeText.askedNote')).toBeInTheDocument();
  });
  it('ohne Freitext kein (leerer) Abschnitt', () => {
    const { container } = render(<WhatYouAsked record={null} />);
    expect(container).toBeEmptyDOMElement();
    const { container: c2 } = render(<WhatYouAsked record={{ question: '  ', intent: readFreeText('') }} />);
    expect(c2).toBeEmptyDOMElement();
  });
});
