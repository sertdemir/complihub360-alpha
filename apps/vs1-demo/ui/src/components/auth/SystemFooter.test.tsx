import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { SystemFooter } from './SystemFooter';

// ─── Auth-Fussleiste · Wahl 2C (06.12.2026) ──────────────────────────────────
// Auf dem Telefon ein Segment mit ausgeschriebenen Sprachnamen, ab sm die
// Kuerzel-Zeile. Es bleiben dieselben vier Links: der Test haelt fest, dass
// beide Etiketten an EINEM Link haengen (kein zweiter Satz Links fuer das
// Telefon), dass die gewaehlte Sprache markiert ist und dass der leere
// Platzhalter auf dem Telefon keinen Raum nimmt.

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'de' } }),
}));
// i18n/config initialisiert i18next samt HTTP-Backend; die Fussleiste braucht
// daraus nur die Liste der Sprachen.
vi.mock('../../i18n/config', () => ({ supportedLngs: ['en', 'de', 'es', 'tr'] }));

function renderFooter() {
  return render(
    <MemoryRouter initialEntries={['/de/login?next=%2Fdashboard']}>
      <Routes>
        <Route path="/:locale/login" element={<SystemFooter />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('SystemFooter', () => {
  it('fuehrt je Sprache genau einen Link, mit Eigenname und Kuerzel', () => {
    const { container } = renderFooter();
    const links = [...container.querySelectorAll<HTMLAnchorElement>('a[hreflang]')];
    expect(links.map((a) => a.hreflang)).toEqual(['en', 'de', 'es', 'tr']);
    expect(links.map((a) => a.querySelector('.sm\\:hidden')?.textContent)).toEqual(['English', 'Deutsch', 'Español', 'Türkçe']);
    expect(links.map((a) => a.querySelector('.sm\\:inline')?.textContent)).toEqual(['EN', 'DE', 'ES', 'TR']);
    // Der Eigenname ist in seiner Sprache ausgezeichnet, damit ein Screenreader ihn richtig spricht.
    expect(links.map((a) => a.querySelector('.sm\\:hidden')?.getAttribute('lang'))).toEqual(['en', 'de', 'es', 'tr']);
  });

  it('markiert die gewaehlte Sprache und behaelt Pfad und Query beim Wechsel', () => {
    const { container } = renderFooter();
    const current = container.querySelectorAll('a[aria-current="true"]');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAttribute('hreflang', 'de');
    expect(current[0].className).toContain('bg-selected');
    expect(current[0].className).toContain('text-fg-on-selected');
    expect(container.querySelector('a[hreflang="tr"]')).toHaveAttribute('href', '/tr/login?next=%2Fdashboard');
  });

  it('gibt auf dem Telefon jeder Tippflaeche 44 px und laesst den Platzhalter weg', () => {
    const { container } = renderFooter();
    for (const a of container.querySelectorAll('a')) expect(a.className).toContain('min-h-[44px]');
    expect(container.querySelector('span[aria-hidden="true"].hidden.sm\\:block')).not.toBeNull();
    expect(screen.getByText('login.footer.privacy')).toHaveAttribute('href', '/de/privacy');
  });
});
