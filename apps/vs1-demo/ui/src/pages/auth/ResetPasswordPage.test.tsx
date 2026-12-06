import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { ResetPasswordPage } from './ResetPasswordPage';

// ─── Neues Passwort festlegen · Wahl 2A (06.12.2026) ─────────────────────────
// Die Seite stand fest dunkel unter dem Marketing-Header und hatte keine H1;
// der Umschalter zeigte im offenen Zustand nur ein Icon und hatte damit
// keinen Namen. Jetzt: dieselbe Huelle wie die Anmeldung.

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'en' } }),
  Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}));
vi.mock('../../components/auth/SystemFooter', () => ({ SystemFooter: () => null }));
vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn().mockResolvedValue(null), isSupabaseConfigured: false }));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/en/reset-password']}>
      <ResetPasswordPage />
    </MemoryRouter>,
  );
}

describe('ResetPasswordPage', () => {
  it('hat genau eine H1 (das Narrativ) und den Formulartitel als H2', () => {
    renderPage();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('reset.left.title');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('reset.title');
  });

  it('folgt dem Theme: keine fest dunkle Flaeche mehr', () => {
    const { container } = renderPage();
    expect(container.innerHTML).not.toMatch(/bg-\[#0b1620\]|bg-\[#0a1019\]|text-white/);
    expect(container.firstElementChild).toHaveClass('bg-surface');
  });

  it('der Umschalter traegt in beiden Zustaenden ein Wort und zeigt beide Felder', () => {
    renderPage();
    const toggle = screen.getByRole('button', { name: 'reset.show' });
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'login.hide' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('reset.newPasswordLabel')).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('reset.confirmPasswordLabel')).toHaveAttribute('type', 'text');
  });

  it('Absenden ohne Angaben: Satz am Feld, Zusammenfassung, Fokus im ersten Feld', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /reset\.submit/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('reset.errors.tooShort');
    expect(screen.getByLabelText('reset.newPasswordLabel')).toHaveAttribute('aria-describedby', 'reset-password-error');
    expect(screen.getByLabelText('reset.newPasswordLabel')).toHaveFocus();
  });

  it('fuehrt zurueck zur Anmeldung', () => {
    renderPage();
    expect(screen.getByRole('link', { name: 'login.backToSignIn' })).toHaveAttribute('href', '/en/login');
  });
});
