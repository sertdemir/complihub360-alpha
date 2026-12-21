import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { PrivacyPage, ImprintPage, CookiePage } from './LegalPages';

// ─── Rechtsseiten · Audit 2026-12 (L6, L9, L10) ──────────────────────────────
// L6: Auf /es und /tr stehen Datenschutz, Impressum und Cookies noch auf
//     Englisch. Die Seite sagt das oben, und der englische Text traegt
//     lang="en", damit Screenreader ihn nicht spanisch vorlesen.
// L9: Das englische Impressum nennt den Verantwortlichen nach § 18 MStV.
// L10: Kein Link mehr zur OS-Plattform, die die EU am 20.07.2025 eingestellt hat.

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'en' } }),
}));
// Die Fusszeile braucht Router, Store und i18n-Konfiguration; hier geht es nur um den Text.
vi.mock('../../components/home/SiteFooter', () => ({ SiteFooter: () => null }));

function renderAt(path: string, page: React.ReactElement) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/:locale/page" element={page} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Rechtsseiten auf ES und TR', () => {
  for (const locale of ['es', 'tr']) {
    for (const [name, page] of [['privacy', <PrivacyPage />], ['imprint', <ImprintPage />], ['cookies', <CookiePage />]] as const) {
      it(`${name} auf /${locale}: Hinweis oben, Abschnittstext mit lang="en"`, () => {
        const { container } = renderAt(`/${locale}/page`, page);
        expect(screen.getByText('englishOnly')).toBeInTheDocument();
        const bodies = container.querySelectorAll('section > div');
        expect(bodies.length).toBeGreaterThan(0);
        bodies.forEach((b) => expect(b).toHaveAttribute('lang', 'en'));
      });
    }
  }

  it('Speicher-Tabelle bleibt in der Sprache der Seite', () => {
    const { container } = renderAt('/es/page', <CookiePage />);
    expect(container.querySelector('table')?.parentElement).toHaveAttribute('lang', 'es');
  });

  it('auf /en und /de kein Hinweis und kein lang-Attribut am Abschnittstext', () => {
    for (const [locale, page] of [['en', <PrivacyPage />], ['de', <PrivacyPage />]] as const) {
      const { container, unmount } = renderAt(`/${locale}/page`, page);
      expect(screen.queryByText('englishOnly')).toBeNull();
      container.querySelectorAll('section > div').forEach((b) => expect(b).not.toHaveAttribute('lang'));
      unmount();
    }
  });
});

describe('Impressum', () => {
  for (const locale of ['de', 'en']) {
    it(`/${locale}: Verantwortlicher nach § 18 MStV, kein Link zur OS-Plattform`, () => {
      const { container } = renderAt(`/${locale}/page`, <ImprintPage />);
      expect(screen.getByText('imprint.headings.responsible')).toBeInTheDocument();
      expect(container.querySelector('a[href*="ec.europa.eu/consumers/odr"]')).toBeNull();
    });
  }
});
