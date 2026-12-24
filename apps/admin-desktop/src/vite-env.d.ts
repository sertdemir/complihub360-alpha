/// <reference types="vite/client" />
/// <reference types="vitest/globals" />
interface ImportMetaEnv {
  readonly VITE_MOCK_API?: string;
  readonly VITE_DESKTOP_STAGING_API_URL?: string; readonly VITE_DESKTOP_STAGING_SUPABASE_URL?: string; readonly VITE_DESKTOP_STAGING_SUPABASE_ANON_KEY?: string;
  readonly VITE_DESKTOP_BETA_API_URL?: string; readonly VITE_DESKTOP_BETA_SUPABASE_URL?: string; readonly VITE_DESKTOP_BETA_SUPABASE_ANON_KEY?: string;
  readonly VITE_DESKTOP_LIVE_API_URL?: string; readonly VITE_DESKTOP_LIVE_SUPABASE_URL?: string; readonly VITE_DESKTOP_LIVE_SUPABASE_ANON_KEY?: string;
}
