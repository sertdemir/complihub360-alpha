import { inApp, keychainStorage } from './native';

// ─── Umgebung: Staging, Beta, Live ───────────────────────────────────────────
// Muss als ERSTES geladen werden (main.tsx): Der Web-Code liest seine Adresse
// beim Laden aus __C360_ENV__ (siehe `define` in vite.config.ts). Ein Wechsel
// lädt die App deshalb neu, statt halb umzuschalten.

export type EnvKey = 'staging' | 'beta' | 'live';
export interface DesktopEnv { key: EnvKey; label: string; apiUrl: string; supabaseUrl: string; supabaseAnonKey: string }

const E = import.meta.env;
const url = (v: string | undefined) => (v ?? '').trim().replace(/\/+$/, '');
export const ENVS: Record<EnvKey, DesktopEnv> = {
  staging: { key: 'staging', label: 'Staging', apiUrl: url(E.VITE_DESKTOP_STAGING_API_URL), supabaseUrl: url(E.VITE_DESKTOP_STAGING_SUPABASE_URL), supabaseAnonKey: E.VITE_DESKTOP_STAGING_SUPABASE_ANON_KEY ?? '' },
  beta: { key: 'beta', label: 'Beta', apiUrl: url(E.VITE_DESKTOP_BETA_API_URL), supabaseUrl: url(E.VITE_DESKTOP_BETA_SUPABASE_URL), supabaseAnonKey: E.VITE_DESKTOP_BETA_SUPABASE_ANON_KEY ?? '' },
  live: { key: 'live', label: 'Live', apiUrl: url(E.VITE_DESKTOP_LIVE_API_URL), supabaseUrl: url(E.VITE_DESKTOP_LIVE_SUPABASE_URL), supabaseAnonKey: E.VITE_DESKTOP_LIVE_SUPABASE_ANON_KEY ?? '' },
};
export const ENV_KEYS = Object.keys(ENVS) as EnvKey[];

/** Die Website je Umgebung, zum Öffnen im Browser. Geht auch dort, wo die App selbst noch nicht eingerichtet ist. */
export const SITES: Record<EnvKey, string> = {
  staging: 'https://staging.complihub360.com',
  beta: 'https://beta.complihub360.com',
  live: 'https://complihub360.com',
};

/** Nur `vite dev` mit VITE_MOCK_API=1: Demo-Daten, keine echte Umgebung. */
export const isMock = Boolean(E.DEV) && E.VITE_MOCK_API === '1';
export const isConfigured = (k: EnvKey) => isMock || Boolean(ENVS[k].apiUrl && ENVS[k].supabaseUrl && ENVS[k].supabaseAnonKey);

const KEY = 'c360-desktop-env';
function stored(): EnvKey {
  try {
    const v = localStorage.getItem(KEY) as EnvKey | null;
    return v && v in ENVS ? v : 'staging';
  } catch { return 'staging'; }
}
export const currentEnv: DesktopEnv = ENVS[stored()];

export function storeEnv(k: EnvKey) {
  localStorage.setItem(KEY, k);
}

const g = globalThis as Record<string, unknown>;
g.__C360_ENV__ = isMock ? { ...currentEnv, apiUrl: '', supabaseUrl: '', supabaseAnonKey: '' } : currentEnv;
if (inApp) g.__C360_AUTH_STORAGE__ = keychainStorage(currentEnv.key);
document.documentElement.dataset.env = currentEnv.key;
