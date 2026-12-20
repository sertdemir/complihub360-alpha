import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SourcedAnswer } from './SourcedAnswer';
import { readFreeText } from '../../lib/freeTextIntent';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { resolvedLanguage: 'de' } }),
}));

const calls: Array<Record<string, unknown>> = [];
vi.mock('../../lib/supabase', () => ({
  getSupabase: async () => {
    const q: Record<string, unknown> = {};
    const chain = {
      select: () => chain,
      eq: (k: string, v: unknown) => { q[k] = v; return chain; },
      in: (k: string, v: unknown) => {
        q[k] = v; calls.push(q);
        return Promise.resolve({ data: [
          { fact_key: 'return_periods', value_text: 'Quarterly', source_page: 1868 },
          { fact_key: 'registration_threshold_nonestablished', value_text: 'None', source_page: 1868 },
        ], error: null });
      },
    };
    return { from: () => chain };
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

  it('US Sales Tax ohne Staat: fragt nach dem Staat, keine Zahl', () => {
    const q = 'What is the economic nexus threshold for US sales tax?';
    render(<SourcedAnswer intent={readFreeText(q)} query={q} />);
    expect(screen.getByText('freeText.source.askState')).toBeInTheDocument();
    expect(screen.getByText('freeText.source.preview.step.us_state_missing')).toBeInTheDocument();
  });
});
