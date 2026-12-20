import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SourcedAnswer } from './SourcedAnswer';
import { readFreeText } from '../../lib/freeTextIntent';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { resolvedLanguage: 'de' } }),
}));

const calls: Array<Record<string, unknown>> = [];
let failNext = false;
vi.mock('../../lib/eyFacts', () => ({
  fetchEyFacts: async (country: string, keys: string[]) => {
    calls.push({ country_code: country, fact_key: keys });
    if (failNext) { failNext = false; throw new Error('unreachable'); }
    return [
      { fact_key: 'return_periods', value_text: 'Quarterly', source_page: 1868 },
      { fact_key: 'registration_threshold_nonestablished', value_text: 'None', source_page: 1868 },
    ].filter((r) => keys.includes(r.fact_key));
  },
}));

// Fachpruefung 19.12.2026: Antwort mit Fundstelle, in der Testansicht mit
// gewaehlter Quelle und Grund.
describe('SourcedAnswer', () => {
  it('Behoerdenverzeichnis: Kartentext, Fundstelle als Link, Karte im Entwurf', () => {
    render(<SourcedAnswer intent={readFreeText('How do I cancel my VAT registration in the UK?')} />);
    expect(screen.getByTestId('sourced-answer')).toHaveAttribute('data-source', 'registry');
    expect(screen.getByText(/Laut HMRC/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Cancel your registration/ })).toHaveAttribute('href', 'https://www.gov.uk/register-for-vat/cancel-your-registration');
    expect(screen.getByText('freeText.source.preview.draft')).toBeInTheDocument();
    expect(screen.getByText('freeText.source.preview.step.registry_match')).toBeInTheDocument();
  });

  it('EY-Tabelle: fragt nur Land und Schluessel ab, nie den Freitext', async () => {
    const question = 'Who can file our VAT returns in Spain?';
    render(<SourcedAnswer intent={readFreeText(question)} />);
    await waitFor(() => expect(screen.getByTestId('sourced-answer')).toHaveAttribute('data-source', 'ey'));
    expect(screen.getByText('Quarterly')).toBeInTheDocument();
    const q = calls.at(-1)!;
    expect(q.country_code).toBe('ES');
    expect(JSON.stringify(q)).not.toContain('file our');
  });

  it('ohne Quelle: heutige Antwort plus Grenze', () => {
    render(<SourcedAnswer intent={readFreeText('We need to register batteries')} />);
    expect(screen.getByTestId('sourced-answer')).toHaveAttribute('data-source', 'none');
    expect(screen.getByText('freeText.source.noSource')).toBeInTheDocument();
  });

  it('Nichtansaessigkeit genannt: nur der passende Eintrag, "None" in Worten', async () => {
    const q = 'What is the VAT registration threshold in Spain if my business is not established in Spain?';
    render(<SourcedAnswer intent={readFreeText(q)} query={q} />);
    await waitFor(() => expect(screen.getByTestId('sourced-answer')).toHaveAttribute('data-source', 'ey'));
    expect(screen.getByText('freeText.source.valueNone')).toBeInTheDocument();
    expect(screen.queryByText('None')).toBeNull();
    expect(calls.at(-1)!.fact_key).toEqual(['registration_threshold_nonestablished']);
  });

  it('Tabelle nicht erreichbar: ehrlich benannt, nicht "keine Zeile"', async () => {
    failNext = true;
    render(<SourcedAnswer intent={readFreeText('When do I file VAT returns in Spain?')} />);
    await waitFor(() => expect(screen.getByText('freeText.source.preview.step.ey_unavailable')).toBeInTheDocument());
    expect(screen.queryByText('freeText.source.preview.step.ey_no_rows')).toBeNull();
  });

  it('neue Frage: liest nie die Zeilen der vorigen Frage (Fachpruefung 20.12.2026)', async () => {
    const q1 = 'My business is not established in Spain. When do I need to register for VAT in Spain?';
    const { rerender } = render(<SourcedAnswer intent={readFreeText(q1)} query={q1} />);
    await waitFor(() => expect(screen.getByTestId('sourced-answer')).toHaveAttribute('data-source', 'ey'));
    const q2 = 'When do I file VAT returns in Spain?';
    rerender(<SourcedAnswer intent={readFreeText(q2)} query={q2} />);
    expect(screen.queryByText('freeText.source.preview.step.ey_no_rows')).toBeNull();
    await waitFor(() => expect(screen.getByText('Quarterly')).toBeInTheDocument());
  });

  it('US Sales Tax ohne Staat: fragt nach dem Staat, keine Zahl', () => {
    const q = 'What is the economic nexus threshold for US sales tax?';
    render(<SourcedAnswer intent={readFreeText(q)} query={q} />);
    expect(screen.getByText('freeText.source.askState')).toBeInTheDocument();
    expect(screen.getByText('freeText.source.preview.step.us_state_missing')).toBeInTheDocument();
  });
});
