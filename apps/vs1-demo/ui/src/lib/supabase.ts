import type { SupabaseClient, SupportedStorage } from '@supabase/supabase-js';
import { readAuthLinkParams, setAuthLinkFailure, stripAuthLinkParams } from './authLink';

// Public, browser-safe Supabase values. The ANON key is designed to be public;
// the SERVICE_ROLE key must NEVER appear in any VITE_ variable.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** True only when real Supabase Auth is configured. Drives the auth strategy. */
export const isSupabaseConfigured = Boolean(url && anonKey);

/** Oeffentliche Tabellen (RLS: SELECT fuer alle) ohne Sitzung lesen: Basis-URL
 *  der REST-Schnittstelle und der oeffentliche Schluessel, oder null. */
export const publicRest = url && anonKey ? { base: `${url.replace(/\/$/, '')}/rest/v1`, key: anonKey } : null;

// Mock-API-Modus (VITE_MOCK_API=1, nur `vite dev`): die Daten kommen aus dem
// eingebauten Datensatz, ein echter Login waere ein Magic-Link ins Leere —
// deshalb schaltet der Mock-Schalter den Demo-Login gleich mit frei.
export const isMockApi = import.meta.env.DEV && import.meta.env.VITE_MOCK_API === '1';

/**
 * Demo login availability — fail-closed. Erlaubt nur:
 *  - mit ausdruecklichem Schalter VITE_DEMO_LOGIN=1 (allein deploy-staging.yml),
 *  - im lokalen Mock,
 *  - im Dev-Server (`vite dev`), solange Supabase nicht konfiguriert ist.
 * Bis 07.10.2026 reichte fehlende Supabase-Konfiguration allein — ein
 * Produktions-Build mit vergessenen VITE_SUPABASE_* zeigte dann den
 * Demo-Login samt `?as=admin`. Jetzt hat ein solcher Build gar keinen Login.
 */
export const isDemoLoginEnabled = resolveDemoLogin({
  dev: Boolean(import.meta.env.DEV),
  supabaseConfigured: isSupabaseConfigured,
  demoFlag: import.meta.env.VITE_DEMO_LOGIN === '1',
  mockApi: isMockApi,
});

/**
 * Google-Login (Beta-Plan 15.10.2026) — fail-closed wie der Demo-Login.
 * Der Knopf erscheint nur mit VITE_AUTH_GOOGLE=1, also erst, wenn im
 * Supabase-Projekt des Builds der Google-Provider samt OAuth-Client steht.
 * Vorher fuehrte er in einen Fehler (Login) bzw. ins Leere (Registrierung).
 */
export const isGoogleLoginEnabled = import.meta.env.VITE_AUTH_GOOGLE === '1';

export function resolveDemoLogin(o: { dev: boolean; supabaseConfigured: boolean; demoFlag: boolean; mockApi: boolean }): boolean {
  return o.demoFlag || o.mockApi || (o.dev && !o.supabaseConfigured);
}

/**
 * The Supabase client, or null when env is not configured.
 *
 * Security model:
 *  - PRODUCTION builds require a configured client; there is NO demo fallback in
 *    prod (see useAuthStore), so auth is fail-closed.
 *  - DEV builds without config fall back to a clearly-labelled local demo login
 *    so the preview keeps working until VITE_SUPABASE_* are supplied.
 */
// @supabase/supabase-js wiegt ~206 kB roh / 60 kB gzip (auth-js, realtime,
// storage, postgrest). Bis 20.08. lag es im Einstiegs-Chunk, weil dieses Modul
// den Client auf Modulebene erzeugte — ein anonymer Besucher auf /de/imprint lud
// den Realtime- und Storage-Client mit. Jetzt kommt er beim ersten Bedarf.
//
// Der Import wird gemerkt, nicht wiederholt: mehrere Aufrufer teilen sich
// EINEN Client, sonst liefen mehrere onAuthStateChange-Abonnements nebeneinander.
let clientPromise: Promise<SupabaseClient | null> | null = null;

/**
 * Der Supabase-Client, oder null wenn die Umgebung ihn nicht konfiguriert.
 * Asynchron, weil das SDK nachgeladen wird — Aufrufer, die vorher `supabase`
 * synchron lasen, muessen awaiten.
 */
/**
 * Loest einen token_hash aus einem Mail-Link ein, bevor irgendwer den Client
 * bekommt. Das SDK kennt diese Parameter nicht von selbst (detectSessionInUrl
 * deckt nur PKCE-Codes und Tokens im Hash ab). Anders als ein PKCE-Code geht
 * der token_hash in jedem Browser — darum steht er in den Mail-Vorlagen.
 * Siehe lib/authLink.ts.
 */
async function redeemTokenHash(client: SupabaseClient): Promise<SupabaseClient> {
  if (typeof window === 'undefined') return client;
  const link = readAuthLinkParams(window.location.search, window.location.hash);
  if (link.kind !== 'token_hash') return client;
  const { error } = await client.auth.verifyOtp({ token_hash: link.tokenHash, type: link.type });
  if (error) setAuthLinkFailure(error.code === 'otp_expired' ? 'expired' : 'invalid');
  window.history.replaceState(window.history.state, '', stripAuthLinkParams(window.location.href));
  return client;
}

/**
 * Eine Hülle (Mac-App) kann die Sitzung selbst verwahren, etwa im
 * macOS-Schlüsselbund, und legt dafür vor dem Start `__C360_AUTH_STORAGE__` ab.
 * Im Browser gibt es das nicht: dort bleibt Supabase bei localStorage.
 */
function hostAuthStorage() {
  const storage = (globalThis as { __C360_AUTH_STORAGE__?: SupportedStorage }).__C360_AUTH_STORAGE__;
  return storage ? { storage } : {};
}

export function getSupabase(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js')
      .then(({ createClient }) =>
        createClient(url as string, anonKey as string, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true, // consume OAuth / PKCE codes from the URL
            flowType: 'pkce',
            ...hostAuthStorage(),
          },
        }),
      )
      .then(redeemTokenHash);
  }
  return clientPromise;
}

if (!isSupabaseConfigured && import.meta.env.DEV) {
  // eslint-disable-next-line no-console
  console.warn(
    '[auth] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not set — using DEV demo auth fallback (NOT secure, dev only).'
  );
}

/** Returns the current access token (JWT) for authenticated API calls, or null. */
export async function getAccessToken(): Promise<string | null> {
  const client = await getSupabase();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}
