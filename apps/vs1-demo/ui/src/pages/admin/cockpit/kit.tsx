import { WORKSPACE_CARD } from '../../../components/ui/Card';
import { PageHeader, SECTION_TITLE } from '../../../components/ui/PageHeader';
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, CircleDashed } from 'lucide-react';
import { AdminShell } from '../../../components/admin/AdminShell';
import { Banner } from '../../../components/ui/Banner';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { FailureNote } from '../../../components/ui/FailureNote';
import { Skeleton } from '../../../components/ui/Skeleton';
import { referenceOf } from '../../../api/client';
import { fetchArea, type AreaMap, type AreaName, type AreaResponse } from '../../../api/adminCockpit';
import { cn } from '../../../lib/utils';
import { useCockpitStrings, type CockpitStrings, type Lang } from './strings';

// ─── Bausteine des Admin-Cockpits ─────────────────────────────────────────────
// Jede Bereichsseite: AreaPage lädt GET /admin/areas/:area und zeigt erst
// Lade-, dann Fehler- oder Datenzustand. Es gibt KEINEN Rückfall auf
// Demo-Daten: ein Admin, der eine erfundene Zahl für echt hält, trifft eine
// falsche Entscheidung. Demo-Daten gibt es nur im Mock-Modus (mock/adminCockpitDemo.ts).

export type T = (k: keyof CockpitStrings, vars?: Record<string, string | number>) => string;

export function useArea<A extends AreaName>(area: A) {
  const [res, setRes] = useState<AreaResponse<AreaMap[A]> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchArea(area)
      .then((r) => { if (!cancelled) setRes(r); })
      .catch((e) => { if (!cancelled) { setError(e); setRes(null); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [area, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { res, error, loading, reload };
}

// ── Formate ──────────────────────────────────────────────────────────────────
// Tagesgrenze ist überall UTC: der Server zählt Tage und Monate in UTC, also
// zeigt und filtert die Oberfläche auch so (Hinweis `utcNote`).

export const fmtInt = (n: number | null | undefined, lang: Lang) => (n === null || n === undefined ? '—' : n.toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB'));
export const fmtPct = (r: number | null | undefined, lang: Lang) => (r === null || r === undefined ? '—' : `${Math.round(r * 100).toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB')} %`);
export function fmtMoney(cents: number | null | undefined, lang: Lang, currency = 'EUR'): string {
  if (cents === null || cents === undefined) return '—';
  return new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-GB', { style: 'currency', currency, maximumFractionDigits: Math.abs(cents) >= 100_000 ? 0 : 2 }).format(cents / 100);
}
export function fmtDate(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
}
export function fmtDateTime(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
}
export function relTime(iso: string | null | undefined, t: T, now = Date.now()): string {
  if (!iso) return '—';
  const ms = now - Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  if (ms < 0) return t('inDays', { n: Math.ceil(-ms / 86_400_000) });
  const min = Math.floor(ms / 60_000);
  if (min < 1) return t('justNow');
  if (min < 60) return t('minAgo', { n: min });
  const h = Math.floor(min / 60);
  if (h < 48) return t('hAgo', { n: h });
  return t('dAgo', { n: Math.floor(h / 24) });
}
/** Grund einer fehlenden Quelle in der Sprache der Oberfläche; neue Schlüssel zeigen den Text des Servers. */
export function missingReason(m: { key: string; reason: string } | undefined, t: T): string {
  if (!m) return '';
  const k = `mr_${m.key}` as keyof CockpitStrings;
  const own = t(k);
  return own === m.key ? m.reason : own;
}
export const monthLabel = (key: string, lang: Lang) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { month: 'short', timeZone: 'UTC' });

// ── Seite ────────────────────────────────────────────────────────────────────

export function AreaPage<A extends AreaName>({ area, title, subtitle, children, actions }: {
  area: A; title: string; subtitle: string; actions?: React.ReactNode | ((ctx: { reload: () => void; loading: boolean }) => React.ReactNode);
  children: (data: AreaMap[A], ctx: { t: T; lang: Lang; reload: () => void; generatedAt: string }) => React.ReactNode;
}) {
  const { t, lang } = useCockpitStrings();
  const { res, error, loading, reload } = useArea(area);
  return (
    <AdminShell>
      <div className="mx-auto max-w-[1140px] space-y-5">
        <PageHeader
          title={title}
          subtitle={subtitle}
          actions={
            <>
              {typeof actions === 'function' ? actions({ reload, loading }) : actions}
              {res && <span className="text-[12px] text-fg-tertiary">{t('updated', { ago: relTime(res.generatedAt, t) })} · {t('utcNote')}</span>}
              <Button variant="ghost" size="sm" onClick={reload} disabled={loading} aria-label={t('reload')}>
                <RefreshCw size={14} className={cn(loading && 'animate-spin')} aria-hidden="true" />
                <span className="ml-1.5">{t('reload')}</span>
              </Button>
            </>
          }
        />
        {error && !loading ? (
          <FailureNote heading={t('failedHeading')} message={t('failedMessage')} reference={referenceOf(error)} className="max-w-2xl" />
        ) : !res ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label={t('loading')}>
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rect" height={104} className="rounded-xl" />)}
            <Skeleton variant="rect" height={260} className="rounded-xl md:col-span-2 xl:col-span-4" />
          </div>
        ) : (
          <>
            {res.unavailable.length > 0 && <Banner status="warning" title={t('unavailable', { list: res.unavailable.join(', ') })} />}
            {res.truncated.length > 0 && <Banner status="info" title={t('truncated', { list: res.truncated.join(', ') })} />}
            {children(res.data, { t, lang, reload, generatedAt: res.generatedAt })}
          </>
        )}
      </div>
    </AdminShell>
  );
}

// ── Flächen ──────────────────────────────────────────────────────────────────
// Seit 06.12.2026 (Canvas-Wahl 3B) dieselbe Karte wie bei Nutzer und Anbieter:
// WORKSPACE_CARD (Radius 10, Rand subtil, Schatten) auf dem Gradient der Hülle.
// Vorher eine eigene Karte mit Radius 12 und vollem Rand auf Weiß.

/** Abschnittstitel: derselbe wie im Nutzer- und Anbieter-Bereich (components/ui/PageHeader). */
export { SECTION_TITLE };

export function Panel({ title, aside, children, className }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn(WORKSPACE_CARD, 'p-4 lg:p-5', className)}>
      {(title || aside) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className={SECTION_TITLE}>{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Kpi({ label, value, sub, tone = 'neutral', className }: { label: string; value: string; sub?: React.ReactNode; tone?: 'neutral' | 'warning' | 'error' | 'success'; className?: string }) {
  return (
    <div className={cn(WORKSPACE_CARD, 'p-4', tone === 'warning' && 'border-warning-500/40', tone === 'error' && 'border-error-500/40', className)}>
      {/* Kennzahlen sind UI und stehen in Inter (Compass metric/tile) — ohne font-sans
          faellt ein <p> auf Inclusive Sans. */}
      <p className="font-sans text-[12px] font-medium text-fg-secondary">{label}</p>
      <p className="mt-1.5 font-sans text-[26px] font-semibold leading-none tracking-[-0.01em] text-fg tabular-nums">{value}</p>
      {sub && <div className="mt-2 text-[12px] text-fg-tertiary">{sub}</div>}
    </div>
  );
}

/** "Quelle fehlt": was nicht gemessen wird, mit Grund — nie eine Platzhalterzahl. */
export function MissingNote({ label, reason, t, className }: { label: string; reason: string; t: T; className?: string }) {
  return (
    <div className={cn('rounded-xl border border-dashed border-stroke-strong bg-surface-secondary/50 p-4', className)}>
      <div className="flex items-center gap-2">
        <CircleDashed size={14} className="text-fg-tertiary" aria-hidden="true" />
        <p className="text-[13px] font-semibold text-fg">{label}</p>
        <Badge tone="neutral" appearance="outline" size="xs">{t('sourceMissing')}</Badge>
      </div>
      <p className="mt-1.5 text-[12px] leading-relaxed text-fg-secondary">{reason}</p>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-[13px] text-fg-tertiary">{children}</p>;
}

export function StateBadge({ state, t }: { state: string; t: T }) {
  const tone: BadgeTone = state === 'ok' ? 'success' : state === 'degraded' ? 'warning' : state === 'not_configured' ? 'neutral' : 'error';
  const key = `s_${state}` as keyof CockpitStrings;
  return <Badge tone={tone} appearance="soft" size="sm" dot>{t(key)}</Badge>;
}

/** Senkrechte Balken; `stacks` je Spalte, Farben als Tailwind-Klassen. */
export function BarChart({ labels, stacks, colors, height = 160, format }: {
  labels: string[]; stacks: number[][]; colors: string[]; height?: number; format?: (v: number) => string;
}) {
  const totals = stacks.map((s) => s.reduce((a, b) => a + b, 0));
  const max = Math.max(1, ...totals);
  return (
    <div className="flex items-end gap-2" style={{ height: height + 22 }}>
      {stacks.map((s, i) => (
        <div key={labels[i]} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <div className="flex w-full max-w-[56px] flex-col-reverse overflow-hidden rounded-t-[6px]" style={{ height: (totals[i] / max) * height }} title={format ? format(totals[i]) : String(totals[i])}>
            {s.map((v, j) => v > 0 && <div key={j} className={colors[j]} style={{ height: `${(v / (totals[i] || 1)) * 100}%` }} />)}
          </div>
          <span className="text-[11px] text-fg-tertiary">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: Array<{ label: string; color: string; muted?: boolean }> }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {items.map((it) => (
        <span key={it.label} className={cn('inline-flex items-center gap-1.5 text-[12px]', it.muted ? 'text-fg-tertiary' : 'text-fg-secondary')}>
          <span className={cn('h-2.5 w-2.5 rounded-[3px]', it.color, it.muted && 'opacity-40')} aria-hidden="true" />{it.label}
        </span>
      ))}
    </div>
  );
}

/** Waagrechter Anteil (0..1). */
export function Meter({ value, className, tone = 'brand' }: { value: number; className?: string; tone?: 'brand' | 'warning' | 'error' }) {
  const fill = tone === 'error' ? 'bg-error-500' : tone === 'warning' ? 'bg-warning-500' : 'bg-petrol-500 dark:bg-petrol-300';
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-surface-tertiary', className)}>
      <div className={cn('h-full rounded-full', fill)} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

/** Schwellen für Budgets: ab 80 % Warnung, ab 100 % Fehler. Eine Stelle für Ring und Balken. */
export const budgetTone = (value: number): 'brand' | 'warning' | 'error' => (value >= 1 ? 'error' : value >= 0.8 ? 'warning' : 'brand');

/** Anteil als Ring. Über 100 % bleibt der Ring voll, die Zahl in der Mitte sagt den echten Wert. */
export function Ring({ value, label, tone = 'brand', size = 96 }: { value: number; label: string; tone?: 'brand' | 'warning' | 'error'; size?: number }) {
  const r = 42;
  const len = 2 * Math.PI * r;
  const stroke = tone === 'error' ? 'stroke-error-500' : tone === 'warning' ? 'stroke-warning-500' : 'stroke-petrol-500 dark:stroke-petrol-300';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className="stroke-surface-tertiary" />
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className={stroke} strokeDasharray={`${Math.max(0, Math.min(1, value)) * len} ${len}`} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-sans text-[18px] font-semibold tabular-nums text-fg">{label}</span>
    </div>
  );
}
