import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { RegisterPage } from './RegisterPage';

// ─── Registrierung · Regel V2 (11.10.2026) ───────────────────────────────────
// "Weiter" blieb in Schritt 1 grau, bis alles stimmte. Jetzt bleibt er aktiv,
// der Klick nennt an jedem Feld und gesammelt am Knopf, was fehlt, und der
// Fokus geht aufs erste fehlerhafte Feld.

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    // Mit Werten: der Schluessel und dahinter die eingesetzten Werte, damit ein
    // Test sehen kann, was hineingereicht wurde.
    t: (key: string, values?: Record<string, unknown>) => (values ? `${key}(${Object.values(values).join(',')})` : key),
    i18n: { resolvedLanguage: 'en' },
  }),
  Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}));
// Der Fuss laedt die i18n-Konfiguration (Sprachwahl) — hier ohne Belang.
vi.mock('../../components/auth/SystemFooter', () => ({ SystemFooter: () => null }));
vi.mock('../../lib/supabase', () => ({
  getSupabase: vi.fn().mockResolvedValue(null),
  isSupabaseConfigured: false,
  isDemoLoginEnabled: false,
  isGoogleLoginEnabled: false,
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/en/register']}>
      <RegisterPage />
    </MemoryRouter>,
  );
}

describe('RegisterPage · Schritt 1 (V2)', () => {
  it('Knopf aktiv; der Klick zeigt die Zusammenfassung und setzt den Fokus aufs erste Feld', () => {
    renderPage();
    const weiter = screen.getByRole('button', { name: /register\.next/ });
    expect(weiter).toBeEnabled();
    fireEvent.click(weiter);

    const summary = screen.getByRole('alert');
    expect(summary).toHaveTextContent('common:states.formErrorSummary.heading');
    for (const msg of ['common:contactSend.field.name', 'login.validation.invalidEmail', 'reset.errors.tooShort']) {
      expect(summary).toHaveTextContent(msg);
    }
    expect(screen.getByLabelText('register.nameLabel')).toHaveFocus();
    expect(screen.getByLabelText('register.passwordLabel')).toHaveAttribute('aria-describedby', 'reg-password-error');
    // Keine Checkbox mehr: zugestimmt wird im Schritt nach dem ersten Anmelden.
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByText(/register\.betaNote/)).toBeInTheDocument();
    // Noch in Schritt 1.
    expect(screen.getByText('register.stepTitles.account')).toBeInTheDocument();
  });

  it('nach dem ersten Versuch laufen die Meldungen mit; alles korrekt fuehrt zu Schritt 2', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /register\.next/ }));

    fireEvent.change(screen.getByLabelText('register.nameLabel'), { target: { value: 'Anna Berg' } });
    fireEvent.change(screen.getByLabelText('register.emailLabel'), { target: { value: 'anna@firma.de' } });
    expect(screen.getByRole('alert')).not.toHaveTextContent('common:contactSend.field.name');
    fireEvent.change(screen.getByLabelText('register.passwordLabel'), { target: { value: 'langes-passwort' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /register\.next/ }));
    // AnimatePresence (mode="wait") tauscht den Schritt erst nach dem Ausblenden.
    expect(await screen.findByText('register.stepTitles.company')).toBeInTheDocument();
  });
});

// ─── Linke Spalte in der Beta (Wahl 1C · 2B · 3B, 28.11.2026) ────────────────
// Die Spalte verspricht nur, was die Beta-Vereinbarung haelt, und sagt, dass
// Schritt 2 und 3 freiwillig sind.
describe('RegisterPage · linke Spalte', () => {
  async function zuSchritt2() {
    fireEvent.change(screen.getByLabelText('register.nameLabel'), { target: { value: 'Anna Berg' } });
    fireEvent.change(screen.getByLabelText('register.emailLabel'), { target: { value: 'anna@firma.de' } });
    fireEvent.change(screen.getByLabelText('register.passwordLabel'), { target: { value: 'langes-passwort' } });
    fireEvent.click(screen.getByRole('button', { name: /register\.next/ }));
    await screen.findByText('register.stepTitles.company');
  }

  it('Schritt 1: drei Zusagen und der Hinweis zu den Testkonten, kein Satz zu Schritt 2 oder 3', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('register.left.title');
    for (const i of [0, 1, 2]) expect(screen.getByText(`register.left.promises.${i}`)).toBeInTheDocument();
    expect(screen.getByText('register.left.goodToKnow')).toBeInTheDocument();
    expect(screen.queryByText(/register\.left\.optional/)).not.toBeInTheDocument();
  });

  it('Schritt 2: sagt, dass der Schritt freiwillig ist; Zusagen und Hinweis stehen nur in Schritt 1', async () => {
    renderPage();
    await zuSchritt2();
    expect(screen.getByText(/^register\.left\.optional2/)).toBeInTheDocument();
    expect(screen.queryByText('register.left.promises.0')).not.toBeInTheDocument();
    expect(screen.queryByText('register.left.goodToKnow')).not.toBeInTheDocument();
  });

  it('Schritt 3: der Satz nennt den Knopf mit dem Text, den der Knopf traegt', async () => {
    renderPage();
    await zuSchritt2();
    fireEvent.click(screen.getByRole('button', { name: /register\.next/ }));
    await screen.findByText('register.stepTitles.needs');
    expect(screen.getByText('register.left.optional3(register.createAccount)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /register\.createAccount/ })).toBeInTheDocument();
  });
});
