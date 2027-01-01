import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ClosingBand, RINGS } from './ClosingBand';

describe('ClosingBand', () => {
  it('shows the title, the lead and both ways in', () => {
    const ask = vi.fn();
    const assess = vi.fn();
    render(
      <ClosingBand
        title="Fangen Sie dort an, wo es für Sie Sinn ergibt."
        lead="Ein paar Fragen, etwa zwei Minuten."
        primary={{ label: 'Bedarf ermitteln', onClick: assess }}
        secondary={{ label: 'Frage stellen', onClick: ask }}
      />,
    );
    expect(screen.getByRole('heading', { level: 3 }).textContent).toContain('Fangen Sie dort an');
    fireEvent.click(screen.getByRole('button', { name: /Frage stellen/ }));
    fireEvent.click(screen.getByRole('button', { name: /Bedarf ermitteln/ }));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(assess).toHaveBeenCalledTimes(1);
  });

  it('draws the horizon as decoration only, one ring per entry', () => {
    render(<ClosingBand title="Titel" as="h2" primary={{ label: 'Weiter', onClick: () => {} }} />);
    const rings = screen.getAllByTestId('closing-ring');
    expect(rings).toHaveLength(RINGS.length);
    expect(rings[0].parentElement?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});
