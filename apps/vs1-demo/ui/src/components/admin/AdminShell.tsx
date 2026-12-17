import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  House, ReceiptEuro, Link2, TrendingUp, Building2, Star, Gauge, ShieldCheck, List, FileText, Briefcase, KeyRound,
} from 'lucide-react';
import { Sidebar, SidebarGroup, NavItem } from '../ui/AppShell';
import { WorkspaceMobileBar, type WorkspaceNavGroup } from '../ui/WorkspaceMobileBar';
import { Logo } from '../ui/Logo';
import { ThemeToggle } from '../ui/ThemeToggle';
import { cn } from '../../lib/utils';
import { Avatar } from '../ui/Avatar';
import { AccountBlock, ROLE_TAG } from '../ui/AccountBlock';
import { useAuthStore } from '../../store/useAuthStore';
import { fetchArea, type InboxKind, type TodayArea } from '../../api/adminCockpit';
import { useCockpitStrings, type CockpitStrings } from '../../pages/admin/cockpit/strings';
import { relTime } from '../../pages/admin/cockpit/kit';

// ─── AdminShell ───────────────────────────────────────────────────────────────
// Der Rahmen des Admin-Cockpits (Figma-Seite "🛠 Admin Cockpit", Navigation B,
// abgenommen 06.12.2026): Heute oben, darunter Geschäft / Betrieb / Verwaltung.
// "Heute" ersetzt Overview und Founder Cockpit.
//
// Zähler und Systemzeile kommen aus GET /admin/areas/today — dieselbe Quelle
// wie der Eingang auf "Heute". Bis 2026-11-29 stand im Kopf ein fest
// verdrahtetes "All systems up"; das kam raus, weil nichts es maß. Die
// Systemzeile im Footer ist sein Nachfolger mit echtem Signal: ok/gesamt aus
// der Abhängigkeitsprüfung, und "nicht geprüft", wenn sie fehlt — nie grün
// ohne Messung.

type NavKey = keyof CockpitStrings;
interface NavDef { to: string; label: NavKey; icon: typeof House; counts?: InboxKind[] }

const NAV: { group: NavKey | null; items: NavDef[] }[] = [
  { group: null, items: [{ to: '', label: 'navToday', icon: House }] },
  {
    group: 'navBusiness',
    items: [
      { to: 'finance', label: 'navFinance', icon: ReceiptEuro, counts: ['invoices_overdue'] },
      { to: 'leads', label: 'navLeads', icon: Link2 },
      { to: 'demand', label: 'navDemand', icon: TrendingUp },
      { to: 'supply', label: 'navSupply', icon: Building2, counts: ['evidence_expiring'] },
    ],
  },
  {
    group: 'navOps',
    items: [
      { to: 'quality', label: 'navQuality', icon: Star, counts: ['disputes'] },
      { to: 'system', label: 'navSystem', icon: Gauge, counts: ['system_failing', 'watchers_silent'] },
      { to: 'privacy', label: 'navPrivacy', icon: ShieldCheck },
      { to: 'audit', label: 'navAudit', icon: List },
    ],
  },
  {
    group: 'navAdmin',
    items: [
      { to: 'applications', label: 'navApplications', icon: FileText, counts: ['applications'] },
      { to: 'providers', label: 'navProviders', icon: Briefcase, counts: ['provider_attention', 'evidence_submitted'] },
      { to: 'api-access', label: 'navApi', icon: KeyRound },
    ],
  },
];

// Ein Abruf für alle Seiten der Sitzung, 60 s frisch: die Shell steht auf
// jeder Admin-Seite, "Heute" liest viele Quellen.
let todayCache: { at: number; p: Promise<TodayArea> } | null = null;
function loadToday(): Promise<TodayArea> {
  if (!todayCache || Date.now() - todayCache.at > 60_000) {
    const p = fetchArea('today').then((r) => r.data);
    todayCache = { at: Date.now(), p };
    p.catch(() => { todayCache = null; });
  }
  return todayCache.p;
}
/** Nur für Tests. */
export function resetAdminShellCache() { todayCache = null; }

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  const { t } = useCockpitStrings();
  const locale = i18n.resolvedLanguage || 'en';
  const location = useLocation();
  const navigate = useNavigate();
  const base = `/${locale}/admin`;
  const { logout } = useAuthStore();
  const signOut = async () => { await logout(); window.location.href = `/${locale}/login`; };
  const currentLang = i18n.resolvedLanguage === 'de' ? 'de' : 'en';
  const switchLang = (lng: 'de' | 'en') => {
    const parts = location.pathname.split('/');
    if (parts.length > 1 && ['en', 'de', 'es', 'tr'].includes(parts[1])) parts[1] = lng;
    void i18n.changeLanguage(lng);
    navigate(parts.join('/') + location.search + location.hash);
  };

  const [today, setToday] = useState<TodayArea | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadToday().then((d) => { if (!cancelled) setToday(d); }).catch(() => { if (!cancelled) setToday(null); });
    return () => { cancelled = true; };
  }, [location.pathname]);

  const countOf = (it: NavDef): string | undefined => {
    if (!today) return undefined;
    const n = it.to === ''
      ? today.inbox.length
      : (it.counts ?? []).reduce((sum, k) => sum + (today.inbox.find((i) => i.kind === k)?.count ?? 0), 0);
    return n ? String(n) : undefined;
  };
  const isActive = (to: string) =>
    to ? location.pathname.includes(`/admin/${to}`) : /\/admin\/?$/.test(location.pathname);

  const sys = today?.pulse.system;
  const systemLine = !sys || sys.ok === null
    ? <span className="text-fg-tertiary">{t('systemUnknown')}</span>
    : (
      <span className="inline-flex items-center gap-1.5">
        <span className={cn('h-2 w-2 rounded-full', sys.ok ? 'bg-success-500' : 'bg-error-500')} aria-hidden="true" />
        <span className="text-fg-secondary">{t('systemFooter', { ok: sys.checked - sys.failing.length, all: sys.checked })}</span>
        <span className="text-fg-tertiary">· {t('checkedAgo', { ago: relTime(sys.checkedAt, t) })}</span>
      </span>
    );

  // Eine Quelle für beide Schienen: das Mobil-Panel zeigt, was die Sidebar zeigt.
  const mobileGroups: WorkspaceNavGroup[] = NAV.map((g) => ({
    key: g.group ?? 'today',
    label: g.group ? t(g.group) : t('navToday'),
    items: g.items.map((it) => {
      const Icon = it.icon;
      return {
        key: it.label,
        to: it.to ? `${base}/${it.to}` : base,
        label: t(it.label),
        title: t(it.label),
        icon: <Icon size={18} />,
        count: countOf(it),
        active: isActive(it.to),
      };
    }),
  }));

  const langSwitch = (
    <div className="flex items-center overflow-hidden rounded-md border border-stroke text-[11px] font-semibold">
      {(['de', 'en'] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => switchLang(l)}
          className={cn('px-2.5 py-1 transition-colors', currentLang === l ? 'bg-surface-secondary text-fg' : 'text-fg-tertiary hover:text-fg')}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex h-dvh bg-surface text-fg">
      <Sidebar
        className="hidden lg:flex"
        logo={
          <NavLink to={base} className="flex flex-col items-start">
            {/* 32 statt 36 px: die Sidebar ist w-60 (240 px), mit px-4 bleiben
                208 px Spur. Bei 36 px waere das Lockup 177 px breit — es
                passt, fuellt die schmale Spur aber zu 85 %. Bei 32 px sind
                es 157 px, also 75 % und 51 px Reserve.
                Die Bildmarke wird dadurch kleiner, das WORTZEICHEN bleibt
                groesser als vor dem Claim-Wegfall: 16,6 px statt 11,0 px. */}
            <Logo lockup="horizontal" href={null} className="h-[32px] w-auto" />
            {/* Rollenname UNTER dem Logo, wie im Anbieter-Bereich (06.12.2026). */}
            <span className={ROLE_TAG} data-role-tag>Admin</span>
          </NavLink>
        }
        footer={
          <div className="space-y-3 px-1">
          <p className="text-[11px] leading-snug" aria-live="polite">{systemLine}</p>
          {/* Der geteilte Kontoblock. Bis 06.12.2026 stand hier "CompliHub360 Ops"
              statt "Abmelden" — der Admin hatte keinen Weg aus der Sitzung. */}
          <AccountBlock name="Admin" initials="AD" signOutLabel={t('signOut')} onSignOut={signOut} />
          </div>
        }
      >
        {NAV.map((g) => (
          <SidebarGroup key={g.group ?? 'today'} label={g.group ? t(g.group) : undefined}>
            {g.items.map((it) => {
              const path = it.to ? `${base}/${it.to}` : base;
              const Icon = it.icon;
              return (
                <NavLink key={it.label} to={path}>
                  <NavItem icon={<Icon size={16} />} label={t(it.label)} count={countOf(it)} active={isActive(it.to)} />
                </NavLink>
              );
            })}
          </SidebarGroup>
        ))}
      </Sidebar>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Below lg the rail is gone, so the bar carries the navigation: the page
            title IS the switcher. The language pair, the theme and the account
            block sit under the open panel, where there is room for them. */}
        <WorkspaceMobileBar
          groups={mobileGroups}
          homeHref={base}
          fallbackTitle={t('navToday')}
          switchLabel="Go to"
          logo={<Logo lockup="symbol" href={null} />}
          footer={
            <div className="flex items-center gap-2.5 px-4 py-3">
              <Avatar size="md" initials="AD" tone="accent" className="shrink-0" />
              <p className="min-w-0 flex-1 truncate text-body-sm font-semibold text-fg">Admin</p>
              {langSwitch}
              <ThemeToggle size={40} />
              <button type="button" onClick={signOut} className="h-11 rounded-lg px-2 text-[13px] font-medium text-fg-secondary transition-colors hover:text-fg">
                {t('signOut')}
              </button>
            </div>
          }
        />
        {/* 56 px und px-4 wie bei Nutzer und Anbieter (Canvas-Wahl 2B). */}
        <header className="hidden h-14 shrink-0 items-center justify-end gap-3 border-b border-stroke px-4 lg:flex" data-workspace-topbar>
          {langSwitch}
          <ThemeToggle size={34} />
        </header>
        {/* Die Buehne wie im Anbieter-Bereich (Canvas-Wahl 3B): der Gradient
            traegt jede Seite, die Karten liegen darauf. Vorher Weiss. */}
        <main className="flex-1 overflow-y-auto bg-gradient-stage px-4 py-6 lg:px-8 lg:py-7">{children}</main>
      </div>
    </div>
  );
}
