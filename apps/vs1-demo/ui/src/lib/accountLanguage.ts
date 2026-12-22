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

/** Haengt im Layout der Sprachrouten: meldet die Sprache der Ansicht. */
export function useAccountLanguage(locale: string | undefined): void {
  const user = useAuthStore((s) => s.user);
  useEffect(() => {
    if (!user?.id || !locale) return;
    void reportAccountLanguage(user.id, locale, (user.user_metadata as Record<string, unknown> | undefined)?.locale);
  }, [user?.id, locale, user?.user_metadata]);
}
