import { Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@ui/store/useAuthStore';
import { Login } from './Login';
import { Tray } from './Tray';
import { useLook } from './appearance';
import { ENV_KEYS } from './env';
import { onNative } from './native';
import { ROUTES } from './routes';
import { LiveDialog } from './shell/LiveDialog';
import { Notifier } from './shell/Notifier';
import { Palette } from './shell/Palette';
import { NAV_ITEMS, pathOf, switchEnv, usePalette } from './shell/controls';

/** Tastatur: ⌘K, ⌘1–9 Bereiche, ⌃1–3 Umgebung, ⌃⌘M Darstellung, ⌘R neu laden. */
function Shortcuts() {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'de' ? 'de' : 'en';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
      const palette = usePalette.getState();
      let hit = true;
      if (e.metaKey && e.ctrlKey && e.code === 'KeyM') useLook.getState().cycle();
      else if (e.metaKey && !e.ctrlKey && e.code === 'KeyK') palette.setOpen(!palette.open);
      else if (e.metaKey && !e.ctrlKey && e.code === 'KeyR') window.location.reload();
      else if (e.metaKey && !e.ctrlKey && digit) { palette.setOpen(false); navigate(pathOf(lang, NAV_ITEMS[Number(digit) - 1].to)); }
      else if (e.ctrlKey && !e.metaKey && digit && ENV_KEYS[Number(digit) - 1]) void switchEnv(ENV_KEYS[Number(digit) - 1]);
      else hit = false;
      if (hit) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, lang]);
  useEffect(() => onNative<string>('navigate', (to) => navigate(to)), [navigate]);
  return null;
}

function Cockpit() {
  const { loading, role } = useAuthStore();
  const { i18n } = useTranslation();
  const { pathname } = useLocation();
  const lang = i18n.resolvedLanguage === 'de' ? 'de' : 'en';
  if (loading) return <div className="holo-app" aria-busy="true" />;
  if (role !== 'admin') return <Login />;
  return (
    <>
      <Shortcuts />
      <Suspense fallback={<div className="holo-app" aria-busy="true" />}>
        <Routes>
          {ROUTES.map(({ path, Page }) => <Route key={path} path={`/:lang/${path}`} element={<Page />} />)}
          <Route path="*" element={<Navigate to={pathOf(/^\/en\b/.test(pathname) ? 'en' : lang, '')} replace />} />
        </Routes>
      </Suspense>
      <Palette />
      <Notifier />
      <LiveDialog />
    </>
  );
}

export function App() {
  useEffect(() => onNative('env-changed', () => window.location.reload()), []);
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/tray" element={<Tray />} />
        <Route path="*" element={<Cockpit />} />
      </Routes>
    </BrowserRouter>
  );
}
