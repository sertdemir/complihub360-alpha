import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { WhatYouAsked, FreeTextUnderstood } from './FreeTextAnswer';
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
  // Fachpruefung 19.12.2026: Ein genanntes Land steht im Satz, das Thema statt
  // nur des Bereichs; aeltere Eintraege ohne Themen bleiben lesbar.
  it('nennt Thema und Land statt "haengt von Ihren Maerkten ab"', () => {
    const question = 'Are there environmental restrictions on ingredients in our pet food supplement in Germany?';
    render(<WhatYouAsked record={{ question, intent: readFreeText(question) }} />);
    expect(screen.getByText(/freeText\.body\.topicIn/)).toBeInTheDocument();
    expect(screen.queryByText(/freeText\.body\.area /)).toBeNull();
  });
  it('Bereich mit Land: eigener Satz mit Land', () => {
    const question = 'Cookie consent rules in Germany';
    render(<WhatYouAsked record={{ question, intent: readFreeText(question) }} />);
    expect(screen.getByText(/freeText\.body\.areaIn/)).toBeInTheDocument();
  });
  it('gespeicherte Frage ohne Themen (vor dem 19.12.2026) bleibt lesbar', () => {
    const question = 'Brauche ich eine Cookie-Einwilligung?';
    const { topics: _t, topicAnswers: _a, ...old } = readFreeText(question);
    render(<WhatYouAsked record={{ question, intent: old }} />);
    expect(screen.getByText(/freeText\.body\.area /)).toBeInTheDocument();
  });
  // G05 (Fachpruefung 21.12.2026): Herkunft und Ziel getrennt beschriftet.
  it('Route: Satz mit Herkunft und Ziel, Chips mit Rolle', () => {
    const question = 'Goods from the US go to our warehouse in France. We need customs clearance and delivery.';
    const intent = readFreeText(question);
    render(<WhatYouAsked record={{ question, intent }} />);
    expect(screen.getByText(/freeText\.body\.topicRoute/)).toBeInTheDocument();
    expect(screen.getByText(/freeText\.next\.area$/)).toBeInTheDocument();
    render(<FreeTextUnderstood intent={intent} />);
    expect(screen.getByText('freeText.role.origin')).toBeInTheDocument();
    expect(screen.getByText('freeText.role.destination')).toBeInTheDocument();
  });
});
