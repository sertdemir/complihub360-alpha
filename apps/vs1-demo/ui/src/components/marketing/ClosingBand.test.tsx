import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ClosingBand, RINGS, STEP_SECONDS } from './ClosingBand';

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

  it('lets a wave appear at the source and leave at the edge without a jump', () => {
    expect(RINGS[0].from.opacity).toBe(0);
    expect(RINGS[RINGS.length - 1].to.opacity).toBe(0);
    // Each wave ends exactly where the next one starts, so the loop is seamless.
    for (let k = 0; k < RINGS.length - 1; k++) expect(RINGS[k].to).toEqual(RINGS[k + 1].from);
    // Slow on purpose: a wave needs several seconds for one step.
    expect(STEP_SECONDS).toBeGreaterThanOrEqual(6);
  });

  it('draws the horizon as decoration only, one ring per entry', () => {
    render(<ClosingBand title="Titel" as="h2" primary={{ label: 'Weiter', onClick: () => {} }} />);
    const rings = screen.getAllByTestId('closing-ring');
    expect(rings).toHaveLength(RINGS.length);
    expect(rings[0].closest('[aria-hidden="true"]')).toBeTruthy();
    expect(screen.getByTestId('closing-source')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});
