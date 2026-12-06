import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AccountBlock, initialsOf } from './AccountBlock';

// Der Kontoblock am Fuß der Seitenleiste, geteilt von Nutzer-, Anbieter- und
// Admin-Hülle (Canvas-Wahl 2B, 06.12.2026).

describe('initialsOf', () => {
  it.each([
    ['Acme GmbH', 'AG'],
    ['Meridian Legal Partners', 'ML'],
    ['Nova', 'N'],
    ['Müller & Söhne', 'MS'],
    ['  baltika-tax  ', 'BT'],
    ['Örtel Steuerberatung', 'ÖS'],
  ])('%s → %s', (name, erwartet) => {
    expect(initialsOf(name)).toBe(erwartet);
  });

  it('ein leerer Name ergibt keine Initialen', () => {
    expect(initialsOf('   ')).toBe('');
  });
});

describe('AccountBlock', () => {
  it('zeigt den Namen und meldet ab', () => {
    const onSignOut = vi.fn();
    render(<AccountBlock name="Acme GmbH" signOutLabel="Abmelden" onSignOut={onSignOut} />);
    expect(screen.getByText('Acme GmbH')).toBeTruthy();
    expect(screen.getByText('AG')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it('kürzt einen langen Namen und nennt ihn im title vollständig', () => {
    const lang = 'Internationale Steuerberatungsgesellschaft Hamburg mbH';
    render(<AccountBlock name={lang} signOutLabel="Abmelden" onSignOut={() => {}} />);
    const zeile = screen.getByText(lang);
    expect(zeile.className).toContain('truncate');
    expect(zeile.getAttribute('title')).toBe(lang);
  });

  it('ohne Namen bleibt "Abmelden" erreichbar und es steht kein erfundener Name', () => {
    const { container } = render(<AccountBlock name={null} signOutLabel="Abmelden" onSignOut={() => {}} />);
    expect(screen.getByRole('button', { name: 'Abmelden' })).toBeTruthy();
    expect(container.querySelectorAll('p')).toHaveLength(0);
  });

  it('nimmt vorgegebene Initialen (Admin: AD)', () => {
    render(<AccountBlock name="Admin" initials="AD" signOutLabel="Abmelden" onSignOut={() => {}} />);
    expect(screen.getByText('AD')).toBeTruthy();
  });

  it('das Ziel "Abmelden" ist mindestens 24 px hoch (WCAG 2.2, 2.5.8)', () => {
    render(<AccountBlock name="Acme GmbH" signOutLabel="Abmelden" onSignOut={() => {}} />);
    expect(screen.getByRole('button', { name: 'Abmelden' }).className).toContain('min-h-6');
  });
});
