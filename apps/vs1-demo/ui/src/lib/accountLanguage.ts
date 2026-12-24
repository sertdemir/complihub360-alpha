import { useEffect } from 'react';
import { apiFetch } from '../api/client';
import { getSupabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

// Sprache der Benachrichtigungen (Fachpruefung 22.12.2026): Mails, auch der
// Anmeldelink, kamen immer auf Englisch. Massgeblich ist die gewaehlte Sprache
// des Kontos, nicht das Land. Die App meldet sie nach der Anmeldung und bei
// jedem Sprachwechsel an zwei Stellen:
//   - am Konto der API (users.language) fuer die Mails der Plattform
//   - in den Metadaten der Anmeldung (user_metadata.locale) fuer die Vorlagen
//     von Supabase Auth (Anmeldelink, Bestaetigung, Passwort)
// Je Konto und Sprache hoechstens einmal je Browser-Sitzung.

const SUPPORTED = ['en', 'de', 'es', 'tr'];
const sent = new Set<string>();

export async function reportAccountLanguage(userId: string, locale: string, metaLocale: unknown): Promise<void> {
  if (!SUPPORTED.includes(locale)) return;
  const key = `${userId}:${locale}`;
  if (sent.has(key)) return;
  sent.add(key);
  try {
    await apiFetch('/api/v1/me/language', { method: 'PUT', body: JSON.stringify({ language: locale }) });
  } catch { sent.delete(key); }
  if (metaLocale !== locale) {
    try {
      const sb = await getSupabase();
      await sb?.auth.updateUser({ data: { locale } });
    } catch { /* der naechste Seitenwechsel versucht es erneut */ }
  }
}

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

/** Haengt im Layout der Sprachrouten: meldet die Sprache der Ansicht. */
export function useAccountLanguage(locale: string | undefined): void {
  const user = useAuthStore((s) => s.user);
  useEffect(() => {
    if (!user?.id || !locale) return;
    void reportAccountLanguage(user.id, locale, (user.user_metadata as Record<string, unknown> | undefined)?.locale);
  }, [user?.id, locale, user?.user_metadata]);
}
