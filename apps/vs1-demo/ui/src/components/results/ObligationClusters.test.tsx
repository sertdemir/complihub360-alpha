import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ObligationClusters, settledByWizard, splitRows, type ClusterRow } from './ObligationClusters';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      typeof opts?.count === 'number' ? `${key}#${opts.count}` : key,
  }),
}));

const row = (over: Partial<ClusterRow>): ClusterRow => ({
  title: 'Row', severity: 'high', market: 'DE', due: 'ongoing', dueSub: '',
  evidence: 'likely', supports: [], decides: [], ...over,
});

// ─── F1 · Canvas 1C · 2B · 4A (23.10.2026) ───────────────────────────────────
describe('ObligationClusters', () => {
  const rows = [
    row({ title: 'Privacy', evidence: 'confirmed', supports: ['online_sales', 'consumer_sales', 'eu_market'] }),
    row({ title: 'VAT', evidence: 'likely', supports: ['online_sales'], decides: ['establishment'] }),
    row({ title: 'WEEE', evidence: 'open', decides: ['electronics'] }),
  ];

  it('orders the cards by evidence and keeps the open one collapsed', () => {
    render(<ObligationClusters rows={rows} />);
    const toggles = screen.getAllByRole('button', { expanded: true }).concat(screen.getAllByRole('button', { expanded: false }));
    expect(toggles.length).toBeGreaterThan(0);
    expect(screen.getByTestId('cluster-confirmed')).toBeInTheDocument();
    expect(screen.getByText('Privacy')).toBeInTheDocument();
    expect(screen.queryByText('WEEE')).not.toBeInTheDocument();
    const openCard = screen.getByTestId('cluster-open');
    fireEvent.click(within(openCard).getByRole('button', { name: /clusters\.open\.title/ }));
    expect(screen.getByText('WEEE')).toBeInTheDocument();
  });

  it('leaves out a stage without obligations', () => {
    render(<ObligationClusters rows={[rows[1]]} />);
    expect(screen.queryByTestId('cluster-confirmed')).not.toBeInTheDocument();
    expect(screen.getByTestId('cluster-likely')).toBeInTheDocument();
  });

  it('explains what supports a duty and what still decides (2B)', () => {
    render(<ObligationClusters rows={rows} />);
    const vat = screen.getByText('VAT').closest('[data-testid="obligation-row"]') as HTMLElement;
    const toggle = within(vat).getByRole('button', { name: /why\.toggle/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(vat).getByText(/why\.fact\.online_sales/)).toBeInTheDocument();
    expect(within(vat).getByText(/why\.ask\.establishment/)).toBeInTheDocument();
  });

  it('says plainly when only the chosen area put a duty on the map', () => {
    const area = row({ title: 'EPR', evidence: 'open', supports: ['eu_market'], decides: ['physical_goods'] });
    render(<ObligationClusters rows={[area]} />);
    fireEvent.click(screen.getByRole('button', { name: /why\.toggle/ }));
    expect(screen.getByText('why.onlyArea')).toBeInTheDocument();
  });

  it('counts only what an answer in today\'s wizard can settle (5B)', () => {
    expect(settledByWizard(rows)).toBe(0);
    expect(settledByWizard([row({ evidence: 'open', decides: ['consumer_sales', 'physical_goods'] }), row({ evidence: 'open', decides: ['electronics'] })])).toBe(1);
  });

  // 24.10.2026 (nach D1): der volle Wizard klaert mehr — aber nur, was der
  // Knopf erreicht, und gezaehlt wird die eine Antwort, die am meisten klaert.
  const physical = row({ evidence: 'likely', decides: ['physical_goods'] });
  const weee = row({ evidence: 'open', decides: ['electronics'] });
  const battery = row({ evidence: 'open', decides: ['batteries'] });
  const seat = row({ evidence: 'open', decides: ['established_in_market'] });
  const consumer = row({ evidence: 'likely', decides: ['consumer_sales'] });

  it('the answers drawer (saved risk map) keeps today\'s set', () => {
    expect(settledByWizard([physical, weee, seat, consumer], { fullWizard: false, profile: { categories: ['product-packaging'] } })).toBe(1);
  });

  it('the full wizard settles offering, seat and EPR facts', () => {
    const profile = { categories: ['product-packaging'] };
    expect(settledByWizard([physical], { fullWizard: true, profile })).toBe(1);
    expect(settledByWizard([seat], { fullWizard: true, profile })).toBe(1);
    // Elektronik und Batterien sind EINE Frage (EPR 1/2): beide zaehlen zusammen.
    expect(settledByWizard([weee, battery, physical], { fullWizard: true, profile })).toBe(2);
  });

  it('counts the best single answer, never the sum over questions', () => {
    expect(settledByWizard([physical, seat, consumer], { fullWizard: true, profile: {} })).toBe(1);
  });

  it('EPR facts only count when the wizard asks them (EPR & Packaging chosen)', () => {
    expect(settledByWizard([weee, battery], { fullWizard: true, profile: { categories: ['environment'] } })).toBe(0);
  });

  it('an answered seat is not promised again', () => {
    expect(settledByWizard([seat], { fullWizard: true, profile: { details: { establishment: ['DE'] } } })).toBe(0);
  });
});

describe('ObligationClusters · only open duties', () => {
  it('opens the card when it is the only one, so the page is never blank', () => {
    render(<ObligationClusters rows={[row({ title: 'WEEE', evidence: 'open' })]} />);
    expect(screen.getByText('WEEE')).toBeInTheDocument();
  });
});

// ─── Variante 1 (25.10.2026): Bereiche, die die Engine auffuellt ─────────────
describe('ObligationClusters · outside the chosen areas', () => {
  it('tags the row and does not claim the user chose the area', () => {
    render(<ObligationClusters rows={[
      row({ title: 'Privacy', evidence: 'likely', outside: true }),
      row({ title: 'VAT', evidence: 'likely' }),
    ]} />);
    // Die Zeile aus dem nicht gewaehlten Bereich steht hinter "See more checks".
    expect(screen.queryByText('Privacy')).toBeNull();
    fireEvent.click(screen.getByTestId('more-checks'));
    const privacy = screen.getByText('Privacy').closest('[data-testid="obligation-row"]') as HTMLElement;
    const vat = screen.getByText('VAT').closest('[data-testid="obligation-row"]') as HTMLElement;
    expect(within(privacy).getByText('outsideTag')).toBeInTheDocument();
    expect(within(vat).queryByText('outsideTag')).not.toBeInTheDocument();
    fireEvent.click(within(privacy).getByRole('button', { name: /why\.toggle/ }));
    expect(within(privacy).getByText('why.outside')).toBeInTheDocument();
    expect(within(privacy).getByText('why.nothingYet')).toBeInTheDocument();
    expect(within(privacy).queryByText('why.onlyArea')).not.toBeInTheDocument();
    fireEvent.click(within(vat).getByRole('button', { name: /why\.toggle/ }));
    expect(within(vat).getByText('why.onlyArea')).toBeInTheDocument();
  });
});

// ─── Beta-QA 29.11.2026: Sitzland und fehlende Abdeckung ─────────────────────
describe('ObligationClusters · seat and missing coverage', () => {
  it('a seat row is tagged without opening it, and says why in its explanation', () => {
    render(<ObligationClusters rows={[
      row({ title: 'Corporate tax', market: 'UK', evidence: 'confirmed', supports: ['established_in_market'], seat: true }),
      row({ title: 'VAT', market: 'DE', evidence: 'confirmed', supports: ['online_sales'] }),
    ]} />);
    const [corp, vat] = screen.getAllByTestId('obligation-row');
    expect(within(corp).getByTestId('row-seat')).toHaveTextContent('seatTag');
    expect(within(vat).queryByTestId('row-seat')).toBeNull();
    fireEvent.click(within(corp).getByRole('button', { name: /why\.toggle/ }));
    expect(within(corp).getByTestId('why-seat')).toHaveTextContent('why.seat');
  });

  it('a row without a source states the missing coverage — not as a question to the user', () => {
    render(<ObligationClusters rows={[row({ title: 'Batteries', market: 'US', evidence: 'open', noSource: true, law: 'No named source yet' })]} />);
    const [r] = screen.getAllByTestId('obligation-row');
    fireEvent.click(within(r).getByRole('button', { name: /why\.toggle/ }));
    expect(within(r).getByTestId('why-no-coverage')).toHaveTextContent('why.noCoverage');
    expect(within(r).queryByText(/why\.decides/)).toBeNull();
  });
});

// ─── Entscheidung 30.11.2026: Wichtiges zuerst, der Rest hinter "See more checks" ─
describe('ObligationClusters · See more checks', () => {
  const many = (n: number, over: Partial<ClusterRow> = {}) => Array.from({ length: n }, (_, i) => row({ title: `Row ${i}`, rowKey: `k${i}-${over.outside ? 'o' : 'c'}`, evidence: 'likely', ...over }));

  it('rows from chosen areas come first; the others wait behind the button', () => {
    expect(splitRows([...many(2), ...many(7, { outside: true })])).toMatchObject({ first: { length: 2 }, more: { length: 7 } });
    // Kein gewaehlter Bereich in dieser Gruppe: die ersten Zeilen stehen da.
    expect(splitRows(many(8, { outside: true }))).toMatchObject({ first: { length: 5 }, more: { length: 3 } });
    // Gar kein Bereich gewaehlt und eine lange Liste: ebenfalls die ersten.
    expect(splitRows(many(12))).toMatchObject({ first: { length: 5 }, more: { length: 7 } });
    // Eine kurze Liste bleibt ganz.
    expect(splitRows(many(6))).toMatchObject({ first: { length: 6 }, more: { length: 0 } });
  });

  it('the button names how many more there are and shows them on click', () => {
    render(<ObligationClusters rows={[...many(2), ...many(4, { outside: true })]} />);
    expect(screen.getAllByTestId('obligation-row')).toHaveLength(2);
    const more = screen.getByTestId('more-checks');
    expect(more).toHaveTextContent('moreChecks.show#4');
    fireEvent.click(more);
    expect(screen.getAllByTestId('obligation-row')).toHaveLength(6);
    expect(more).toHaveTextContent('moreChecks.hide');
  });
});
