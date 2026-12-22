import {
  House, ReceiptEuro, Link2, TrendingUp, Building2, Star, Gauge, ShieldCheck, List, FileText, Briefcase, KeyRound,
} from 'lucide-react';
import { fetchArea, type InboxKind, type TodayArea } from '../../api/adminCockpit';
import type { CockpitStrings } from '../../pages/admin/cockpit/strings';

// ─── Navigation des Admin-Cockpits ───────────────────────────────────────────
// EINE Liste für beide Hüllen: die Web-Hülle (AdminShell) und die Mac-App
// (apps/admin-desktop). Das Web muss als Ausweichweg dieselben Bereiche zeigen
// wie die App (Festlegung 21.12.2026) — ein Punkt, der hier steht, steht in
// beiden, einer, der fehlt, fehlt in beiden.

export type NavKey = keyof CockpitStrings;
export interface NavDef { to: string; label: NavKey; icon: typeof House; counts?: InboxKind[] }

export const ADMIN_NAV: { group: NavKey | null; items: NavDef[] }[] = [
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
export function loadToday(): Promise<TodayArea> {
  if (!todayCache || Date.now() - todayCache.at > 60_000) {
    const p = fetchArea('today').then((r) => r.data);
    todayCache = { at: Date.now(), p };
    p.catch(() => { todayCache = null; });
  }
  return todayCache.p;
}
/** Nur für Tests. */
export function resetAdminShellCache() { todayCache = null; }

/** Zähler eines Menüpunkts aus dem Eingang; undefined heißt "nichts offen" oder "nicht geladen". */
export function navCount(today: TodayArea | null, it: NavDef): string | undefined {
  if (!today) return undefined;
  const n = it.to === ''
    ? today.inbox.length
    : (it.counts ?? []).reduce((sum, k) => sum + (today.inbox.find((i) => i.kind === k)?.count ?? 0), 0);
  return n ? String(n) : undefined;
}

export const isNavActive = (pathname: string, to: string) =>
  to ? pathname.includes(`/admin/${to}`) : /\/admin\/?$/.test(pathname);
