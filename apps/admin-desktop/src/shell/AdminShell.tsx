import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ADMIN_NAV, isNavActive, loadToday, navCount } from '@ui/components/admin/adminNav';
import type { TodayArea } from '@ui/api/adminCockpit';
import { relTime } from '@ui/pages/admin/cockpit/kit';
import { useCockpitStrings } from '@ui/pages/admin/cockpit/strings';
import { cn } from '@ui/lib/utils';
import { LOOKS, useLook } from '../appearance';
import { ENVS, ENV_KEYS, currentEnv, isConfigured } from '../env';
import { inApp } from '../native';
import { useAppStrings } from '../strings';
import { NAV_ITEMS, pathOf, signOut, switchEnv, usePalette } from './controls';
import { Seg } from './Seg';
import { SiteLinks } from './SiteLinks';

// ─── Hülle der Mac-App ───────────────────────────────────────────────────────
// Ersetzt die Web-Hülle (Tausch in vite.config.ts). Menü, Zähler und
// Systemzeile kommen aus derselben Quelle: components/admin/adminNav.ts.

export { resetAdminShellCache } from '@ui/components/admin/adminNav';

export function TitleBar({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="holo-bar" data-tauri-drag-region>
      {/* In der App zeichnet macOS die Ampel. Im Browser steht hier ein Bild davon. */}
      {inApp ? <span className="w-[62px]" data-tauri-drag-region /> : <span className="holo-lights" aria-hidden="true"><i /><i /><i /></span>}
      <span className="truncate font-semibold text-fg" data-tauri-drag-region>{title}</span>
      {children}
    </header>
  );
}

export function EnvSwitch() {
  const { a } = useAppStrings();
  return (
    <Seg label={a('env')} value={currentEnv.key} onChange={(k) => void switchEnv(k)}
      options={ENV_KEYS.map((k, i) => ({ key: k, label: ENVS[k].label, disabled: !isConfigured(k), title: isConfigured(k) ? `⌃${i + 1}` : `${ENVS[k].label}: ${a('notSetUp')}` }))} />
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const { t, lang } = useCockpitStrings();
  const { a } = useAppStrings();
  const { look, setLook } = useLook();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const openPalette = usePalette((s) => s.setOpen);
  const [today, setToday] = useState<TodayArea | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadToday().then((d) => { if (!cancelled) setToday(d); }).catch(() => { if (!cancelled) setToday(null); });
    return () => { cancelled = true; };
  }, [pathname]);

  const active = [...NAV_ITEMS].reverse().find((it) => isNavActive(pathname, it.to));
  const switchLang = (l: 'de' | 'en') => {
    void i18n.changeLanguage(l);
    navigate(pathname.replace(/^\/\w\w(?=\/)/, `/${l}`) + search);
  };
  const sys = today?.pulse.system;

  return (
    <div className="holo-app">
      <TitleBar title={active ? t(active.label) : t('navToday')}>
        <Seg label={a('look')} value={look} options={LOOKS.map((l) => ({ key: l, label: a(l) }))} onChange={setLook} />
        <span className="ml-auto" data-tauri-drag-region />
        {look === 'dock' && <SiteLinks label={false} />}
        <Seg label="DE / EN" value={lang} options={[{ key: 'de', label: 'DE' }, { key: 'en', label: 'EN' }]} onChange={switchLang} />
        <EnvSwitch />
      </TitleBar>
      <div className="flex min-h-0 flex-1">
        {look !== 'dock' && (
          <nav className="holo-nav" aria-label={t('navToday')}>
            {ADMIN_NAV.map((g) => (
              <div key={g.group ?? 'today'} className="space-y-0.5">
                {g.group && <p className="holo-label px-2.5 pb-1 pt-4">{t(g.group)}</p>}
                {g.items.map((it) => {
                  const n = navCount(today, it);
                  return (
                    <NavLink key={it.label} to={pathOf(lang, it.to)} end={!it.to} className={cn('holo-link', isNavActive(pathname, it.to) && 'on')}>
                      <span>{t(it.label)}</span>{n && <span className="holo-count">{n}</span>}
                    </NavLink>
                  );
                })}
              </div>
            ))}
            <div className="mt-auto space-y-2 border-t border-stroke-subtle px-2.5 pt-3 text-[11px]">
              <SiteLinks className="pb-1" />
              <p aria-live="polite" className="text-fg-tertiary">
                {!sys || sys.ok === null ? t('systemUnknown') : <><span className={cn('mr-1.5 inline-block h-2 w-2 rounded-full', sys.ok ? 'bg-success-500' : 'bg-error-500')} aria-hidden="true" />{t('systemFooter', { ok: sys.checked - sys.failing.length, all: sys.checked })} · {t('checkedAgo', { ago: relTime(sys.checkedAt, t) })}</>}
              </p>
              <p className="flex justify-between text-[12px]"><span className="text-fg">Admin</span><button type="button" className="text-fg-brand hover:underline" onClick={() => void signOut(navigate, lang)}>{t('signOut')}</button></p>
              <button type="button" className="text-fg-tertiary hover:text-fg" onClick={() => openPalette(true)}>{a('hint')}</button>
            </div>
          </nav>
        )}
        <main className={cn('holo-main', look === 'dock' && 'pb-28')}>{children}</main>
      </div>
      {look === 'dock' && (
        <nav className="holo-glass holo-dock" aria-label={t('navToday')}>
          {NAV_ITEMS.map((it) => {
            const Icon = it.icon;
            const n = navCount(today, it);
            return (
              <NavLink key={it.label} to={pathOf(lang, it.to)} end={!it.to} title={t(it.label)} aria-label={n ? `${t(it.label)}, ${n}` : t(it.label)} className={cn(isNavActive(pathname, it.to) && 'on')}>
                <Icon size={18} aria-hidden="true" />{n && <span className="holo-count">{n}</span>}
              </NavLink>
            );
          })}
          <button type="button" onClick={() => openPalette(true)} aria-label={a('commands')}>⌘K</button>
        </nav>
      )}
    </div>
  );
}
