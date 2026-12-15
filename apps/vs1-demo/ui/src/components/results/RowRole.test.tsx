import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RowRoleContext, RowRoleNote, type RowRole } from './RowRole';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }));

// Vorgabe der Mitgruenderin (15.12.2026): an der LUCID-Zeile dieselbe Antwort
// wie im Wizard oder genau diese Frage; keine zweite Frage, und aus der Rolle
// allein folgt keine Pflicht.
const setup = (role: RowRole | null, rowKey = 'prod-epr@DE') =>
  render(<RowRoleContext.Provider value={role}><RowRoleNote rowKey={rowKey} /></RowRoleContext.Provider>);

describe('RowRoleNote', () => {
  it('zeigt die Antwort aus dem Wizard und oeffnet zum Aendern dieselbe Frage', () => {
    const onEdit = vi.fn();
    setup({ rowKey: 'prod-epr@DE', values: ['sell_under_our_own_brand', 'not_sure'], onEdit });
    const note = screen.getByTestId('row-role');
    expect(note).toHaveTextContent('home:wizard.cards.q_E04_sell_under_our_own_brand.title');
    expect(note).toHaveTextContent('rowRole.note');
    fireEvent.click(screen.getByText('rowRole.change'));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('bietet ohne Antwort die Wizard-Frage an, statt selbst zu fragen', () => {
    const onEdit = vi.fn();
    setup({ rowKey: 'prod-epr@DE', values: [], onEdit });
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(screen.getByText('rowRole.ask'));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('steht nur an der einen Zeile und nicht ohne Antwort und ohne Frage', () => {
    setup({ rowKey: 'prod-epr@DE', values: ['manufacture_products'] }, 'prod-epr-system@DE');
    expect(screen.queryByTestId('row-role')).toBeNull();
    setup({ rowKey: 'prod-epr@DE', values: [] });
    expect(screen.queryByTestId('row-role')).toBeNull();
    setup(null);
    expect(screen.queryByTestId('row-role')).toBeNull();
  });

  it('zeigt eine Antwort auch ohne Aendern-Link, wenn die Frage gerade nicht gestellt wird', () => {
    setup({ rowKey: 'prod-epr@DE', values: ['manufacture_products'] });
    expect(screen.getByTestId('row-role')).toBeInTheDocument();
    expect(screen.queryByText('rowRole.change')).toBeNull();
  });
});
