import { useState } from 'react';
import { Button } from '@ui/components/ui/Button';
import { Input } from '@ui/components/ui/Input';
import { getSupabase } from '@ui/lib/supabase';
import { useAuthStore } from '@ui/store/useAuthStore';
import { currentEnv, isConfigured, isMock } from './env';
import { EnvSwitch, TitleBar } from './shell/AdminShell';
import { useAppStrings } from './strings';

/** Anmeldung (Wahl 15A). Ein Konto ohne Admin-Rolle wird sofort wieder abgemeldet. */
export function Login() {
  const { a } = useAppStrings();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = isConfigured(currentEnv.key);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isMock) { useAuthStore.getState().login('admin', 'Admin'); return; }
    setBusy(true);
    setError(null);
    try {
      const sb = await getSupabase();
      if (!sb) { setError(a('offline')); return; }
      const { data, error: failed } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (failed) { setError(a(failed.status === 400 ? 'badLogin' : 'offline')); return; }
      if (data.user?.app_metadata?.role !== 'admin') { await useAuthStore.getState().logout(); setError(a('noAdmin')); }
    } catch { setError(a('offline')); } finally { setBusy(false); }
  };

  return (
    <div className="holo-app">
      <TitleBar title="CompliHub360"><span className="ml-auto" data-tauri-drag-region /><EnvSwitch /></TitleBar>
      <main className="flex flex-1 items-center justify-center p-8">
        <form onSubmit={(e) => void submit(e)} className="w-[360px] space-y-4">
          <div>
            <h1 className="text-[22px] font-semibold text-fg">{a('signInTitle')}</h1>
            <p className="mt-1 text-[13px] text-fg-secondary">{a('signInSub', { env: currentEnv.label })}</p>
          </div>
          {ready ? (
            <>
              <label className="block space-y-1.5 text-[12px] text-fg-secondary">{a('email')}<Input type="email" autoComplete="username" required={!isMock} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <label className="block space-y-1.5 text-[12px] text-fg-secondary">{a('password')}<Input type="password" autoComplete="current-password" required={!isMock} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
              {error && <p role="alert" className="text-[13px] text-fg-error">{error}</p>}
              <Button type="submit" fullWidth disabled={busy}>{busy ? a('signingIn') : a('signIn')}</Button>
              <p className="text-[12px] text-fg-tertiary">{a('keychain')}</p>
            </>
          ) : <p role="alert" className="text-[13px] text-fg-warning">{a('envMissing', { env: currentEnv.label })}</p>}
        </form>
      </main>
    </div>
  );
}
