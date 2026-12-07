import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RowQuestions, RowAnswersContext, firstRowsFor } from './RowQuestions';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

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
