import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RowQuestions, RouteQuestions, RowAnswersContext, firstRowsFor } from './RowQuestions';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: { country?: string }) => (o?.country ? `${k}(${o.country})` : k), i18n: { language: 'en' } }) }));

const rows = [
  { title: 'LUCID', rowKey: 'prod-epr@DE', ask: ['product_packaging', 'shipping_packaging'] },
  { title: 'System', rowKey: 'prod-epr-system@DE', ask: ['product_packaging', 'packaging_types'], answered: ['direct_sales'] },
];
const setup = (row: (typeof rows)[number], save = vi.fn().mockResolvedValue(undefined), inputs: Record<string, string> = {}) => {
  render(
    <RowAnswersContext.Provider value={{ inputs, save, firstRowFor: firstRowsFor(rows) }}>
      <RowQuestions row={row} />
    </RowAnswersContext.Provider>,
  );
  return save;
};
const opt = (k: string, v: string) => screen.getByText(`rowAsk.q.${k}.opt.${v}`).closest('button') as HTMLElement;

describe('RowQuestions', () => {
  it('shows each question only at the first row that asks it', () => {
    setup(rows[1]);
    expect(screen.queryByTestId('row-question-product_packaging')).toBeNull();
    expect(screen.getByTestId('row-question-packaging_types')).toBeInTheDocument();
  });

  it('asks one question at a time', () => {
    setup(rows[0]);
    expect(screen.getByTestId('row-question-product_packaging')).toBeInTheDocument();
    expect(screen.queryByTestId('row-question-shipping_packaging')).toBeNull();
  });

  it('renders nothing without the page context (PDF, stories)', () => {
    const { container } = render(<RowQuestions row={rows[0]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('multi-select: "not sure" replaces the other answers; saves the picked values in the order of the options', async () => {
    const save = setup(rows[0]);
    fireEvent.click(opt('product_packaging', 'not_sure'));
    fireEvent.click(opt('product_packaging', 'german_supplier'));
    fireEvent.click(opt('product_packaging', 'own_packaging'));
    expect(opt('product_packaging', 'not_sure')).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'rowAsk.save' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('epr-de.product_packaging', 'own_packaging,german_supplier'));
  });

  it('nothing picked: the save button stays disabled', () => {
    setup(rows[0]);
    expect(screen.getByRole('button', { name: 'rowAsk.save' })).toBeDisabled();
  });

  it('a failed save says so and keeps the answer', async () => {
    setup(rows[0], vi.fn().mockRejectedValue(new Error('offline')));
    fireEvent.click(opt('product_packaging', 'imported'));
    fireEvent.click(screen.getByRole('button', { name: 'rowAsk.save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('rowAsk.error');
    expect(opt('product_packaging', 'imported')).toHaveAttribute('aria-checked', 'true');
  });

  it('a given answer stays visible and can be changed', () => {
    setup(rows[1], undefined, { 'epr-de.direct_sales': 'reseller' });
    expect(screen.getByTestId('row-answer-direct_sales')).toHaveTextContent('rowAsk.q.direct_sales.opt.reseller');
    fireEvent.click(screen.getByRole('button', { name: 'rowAsk.change' }));
    expect(opt('direct_sales', 'reseller')).toHaveAttribute('aria-checked', 'true');
    // Einfachauswahl: die neue Antwort ersetzt die alte.
    fireEvent.click(opt('direct_sales', 'direct'));
    expect(opt('direct_sales', 'reseller')).toHaveAttribute('aria-checked', 'false');
  });
});

// Vorgaben der Mitgruenderin, 08. und 09.12.2026: der Versandweg je Markt,
// sichtbar ueber den Abschnitten und unabhaengig von den Zeilen.
describe('RouteQuestions · confirm the shipping route per market', () => {
  const mount = (route: { ask: string[]; answered: string[] }, inputs: Record<string, string> = {}, save = vi.fn().mockResolvedValue(undefined)) => {
    render(
      <RowAnswersContext.Provider value={{ inputs, save, firstRowFor: {} }}>
        <RouteQuestions route={route} />
      </RowAnswersContext.Provider>,
    );
    return save;
  };
  it('shows one visible prompt per market, whatever rows the map has', () => {
    mount({ ask: ['FR', 'DE'], answered: [] });
    expect(screen.getByTestId('route-ask-FR')).toHaveTextContent('route.confirm(France)');
    expect(screen.getByTestId('route-ask-DE')).toHaveTextContent('route.confirm(Germany)');
  });
  it('the prompt opens the question with the four answers in the agreed order and saves under the route key', async () => {
    const save = mount({ ask: ['FR'], answered: [] });
    fireEvent.click(screen.getByRole('button', { name: 'route.confirm(France)' }));
    const q = screen.getByTestId('row-question-ships_from@FR');
    expect([...q.querySelectorAll('[role="radio"]')].map((b) => b.textContent)).toEqual(
      ['eu_stock', 'non_eu', 'both', 'not_sure'].map((v) => `rowAsk.q.ships_from.opt.${v}`));
    fireEvent.click(screen.getByText('rowAsk.q.ships_from.opt.both').closest('button') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'rowAsk.save' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('vat-route.ships_from@FR', 'both'));
  });
  it('"not sure" stays recognizably open; a settled answer does not say so', () => {
    mount({ ask: [], answered: ['FR', 'DE'] }, { 'vat-route.ships_from@FR': 'not_sure', 'vat-route.ships_from@DE': 'eu_stock' });
    expect(screen.getByTestId('route-open-FR')).toHaveTextContent('route.stillOpen(France)');
    expect(screen.queryByTestId('route-open-DE')).toBeNull();
    expect(screen.getByTestId('row-answer-ships_from@DE')).toHaveTextContent('rowAsk.q.ships_from.opt.eu_stock');
  });
  it('renders nothing when no rule in effect reads the route, or without the page context', () => {
    mount({ ask: [], answered: [] });
    expect(screen.queryByTestId('route-questions')).toBeNull();
    const { container } = render(<RouteQuestions route={{ ask: ['FR'], answered: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
