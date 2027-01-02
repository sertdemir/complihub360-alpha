import { apiFetch } from '../api/client';

// Eigenes Modul: Anmeldeseite und Markt-Drawer sollen den Auth-Store nicht
// mitladen (er startet Supabase beim Import).
const SUPPORTED = ['en', 'de', 'es', 'tr'];

/**
 * Sprache des Anmeldelinks (Fachpruefung 64007f4b, 24.12.2026): Ein bestehendes
 * Konto bekam den Link in der Sprache der letzten Anmeldung, weil Supabase die
 * Sprache einer abgemeldeten Anforderung nicht uebernimmt. Die API setzt sie
 * unmittelbar vor dem Versand. Wartet hoechstens 1,5 s und scheitert still:
 * der Link geht in jedem Fall raus.
 */
export async function hintSigninLocale(email: string, locale: string): Promise<void> {
  if (!SUPPORTED.includes(locale) || !email) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1500);
  try {
    await apiFetch('/api/v1/auth/signin-locale', { method: 'POST', body: JSON.stringify({ email, locale }), signal: ctrl.signal });
  } catch { /* still: der Link geht trotzdem raus */ }
  finally { clearTimeout(timer); }
}
