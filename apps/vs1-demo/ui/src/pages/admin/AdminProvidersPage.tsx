import { PAGE_SUB, PAGE_TITLE } from '../../components/ui/PageHeader';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAdminText, type AdminText, type Tx } from './adminText';
import { useTranslation } from 'react-i18next';
import { Clock, FileCheck2, FileText, PencilLine, RefreshCw } from 'lucide-react';
import { AdminShell } from '../../components/admin/AdminShell';
import { KPICard } from '../../components/ui/Cards';
import { Card } from '../../components/ui/Card';
import { Badge, FilterChip, type BadgeTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Banner } from '../../components/ui/Banner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { fetchQueue, type Queue, type QueueKind, type QueueRow, type Risk } from '../../api/review';
import type { LifecycleStatus } from '../../api/application';
import { ChangeDrawer } from '../../components/admin/ChangeDrawer';

// ─── Admin · Prüf-Queue (Figma "Admin · Prüf-Queue v2", Canvas 6A) ──────────
// Eine Tabelle, nach Risiko und Frist sortiert — die Sortierung macht die API
// (providerReview.ts), die Seite filtert nur. Wie die anderen Admin-Seiten
// kommen die Texte in Deutsch und Englisch aus adminText.ts.

const KIND: Record<QueueKind, { label: AdminText; icon: typeof FileText }> = {
  application: { label: 'Application', icon: FileText },
  reverification: { label: 'Re-verification', icon: RefreshCw },
  change_request: { label: 'Change request', icon: PencilLine },
  expiring_evidence: { label: 'Evidence expiring', icon: Clock },
  // P01: ein eingereichter Nachweis, ueber den noch nicht entschieden ist.
  evidence_submitted: { label: 'Evidence submitted', icon: FileCheck2 },
};
const RISK: Record<Risk, { label: AdminText; tone: BadgeTone; appearance: 'solid' | 'soft' }> = {
  high: { label: 'High', tone: 'error', appearance: 'solid' },
  medium: { label: 'Medium', tone: 'warning', appearance: 'soft' },
  low: { label: 'Low', tone: 'neutral', appearance: 'soft' },
};
export const LIFECYCLE: Record<LifecycleStatus, { label: AdminText; tone: BadgeTone }> = {
  draft: { label: 'Draft', tone: 'neutral' }, submitted: { label: 'Submitted', tone: 'info' }, more_info_required: { label: 'Evidence requested', tone: 'warning' },
  under_verification: { label: 'Under review', tone: 'brand' }, approved_pending_activation: { label: 'Approved · activation pending', tone: 'info' },
  active: { label: 'Active', tone: 'success' }, limited: { label: 'Active (limited)', tone: 'info' }, reverification_due: { label: 'Re-verification due', tone: 'warning' },
  paused: { label: 'Paused', tone: 'neutral' }, suspended: { label: 'Suspended', tone: 'error' }, terminated: { label: 'Closed', tone: 'neutral' },
};
const FILTERS: Array<{ key: 'all' | QueueKind; label: AdminText }> = [
  { key: 'all', label: 'All' }, { key: 'application', label: 'Applications' }, { key: 'reverification', label: 'Re-verification' }, { key: 'change_request', label: 'Changes' }, { key: 'evidence_submitted', label: 'Evidence' }, { key: 'expiring_evidence', label: 'Expiring' },
];

function relative(iso: string | null, locale: string, tx: Tx): string {
  if (!iso) return '—';
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return iso;
  const diffH = Math.round((d.getTime() - Date.now()) / 3_600_000);
  if (Math.abs(diffH) < 48) return diffH < 0 ? tx('{n} h ago', { n: -diffH }) : tx('in {n} h', { n: diffH });
  return d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function AdminProvidersPage() {
  const { tx } = useAdminText();
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || 'en';
  const base = `/${locale}/admin/providers`;
  const [queue, setQueue] = useState<Queue | null>(null);
  const [error, setError] = useState<AdminText | null>(null);
  const [filter, setFilter] = useState<'all' | QueueKind>('all');
  const [q, setQ] = useState('');
  const load = () => fetchQueue().then(setQueue).catch(() => setError('The queue could not be loaded. The API answers 403 without an admin login.'));
  useEffect(() => { void load(); }, []);
  // Canvas E V1: ein Change request oeffnet den Drawer statt des Dossiers.
  const [change, setChange] = useState<QueueRow | null>(null);

  const rows = useMemo(() => (queue?.rows ?? []).filter((r) => (filter === 'all' || r.kind === filter) && (!q || `${r.provider_name} ${r.provider_key}`.toLowerCase().includes(q.toLowerCase()))), [queue, filter, q]);
  const count = (k: 'all' | QueueKind) => (queue?.rows ?? []).filter((r) => k === 'all' || r.kind === k).length;
  const expiring = (queue?.rows ?? []).filter((r) => r.kind === 'expiring_evidence').length;

  return (
    <AdminShell>
      <div className="mx-auto flex max-w-[1140px] flex-col gap-6">
        <div>
          <h1 className={PAGE_TITLE}>{tx('Review ')}<span className="text-fg-accent-emphasis">{tx('Queue')}</span></h1>
          <p className={PAGE_SUB}>{tx('Applications, re-verifications, change requests, submitted and expiring evidence — sorted by risk, then deadline.')}</p>
        </div>
        {error && <Banner status="warning" title={tx(error)} />}
        {!queue && !error && <div className="grid grid-cols-1 gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rect" height={100} />)}</div>}
        {queue && (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <KPICard label={tx('Open items')} value={queue.counts.total} />
              <KPICard label={tx('High risk')} value={queue.counts.high} />
              <KPICard label={tx('New applications')} value={queue.counts.applications} />
              <KPICard label={tx('Expiring in 30 days')} value={expiring} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {FILTERS.map((f) => <FilterChip key={f.key} selected={filter === f.key} onClick={() => setFilter(f.key)}>{tx(f.label)} · {count(f.key)}</FilterChip>)}
              <Input inputSize="sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Search provider')} className="ml-auto w-[260px]" />
            </div>
            {/* overflow-x-auto statt overflow-hidden: die Tabelle ist breiter als ein
                Telefon, und abgeschnitten waren die hinteren Spalten samt der
                Aktionen nicht erreichbar. */}
            <Card styleVariant="outlined" className="overflow-x-auto p-0">
              {rows.length === 0 ? <EmptyState size="compact" title={tx('Nothing in this view')} description={tx('No open items match the filter.')} /> : (
                <table className="w-full text-[13px]">
                  <thead className="bg-surface-secondary text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-tertiary">
                    <tr>{(['Item', 'Provider', 'Status', 'Detail', 'Since / due', 'Risk', ''] as const).map((h) => <th key={h} className="px-4 py-2.5 text-left font-semibold">{h && tx(h)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {rows.map((r: QueueRow) => {
                      const Icon = KIND[r.kind].icon;
                      const lc = LIFECYCLE[r.lifecycle_status] ?? { label: r.lifecycle_status as AdminText, tone: 'neutral' as BadgeTone };
                      const primary = r.kind === 'evidence_submitted' || (r.kind === 'application' && (r.lifecycle_status === 'submitted' || r.lifecycle_status === 'more_info_required'));
                      return (
                        <tr key={`${r.kind}-${r.provider_key}-${r.ref_id ?? ''}`} className="border-t border-stroke-subtle">
                          <td className="px-4 py-3"><span className="flex items-center gap-2 text-fg"><Icon size={15} className="text-fg-tertiary" />{tx(KIND[r.kind].label)}</span></td>
                          <td className="px-4 py-3"><p className="font-medium text-fg">{r.provider_name}</p><p className="text-[12px] text-fg-tertiary">{r.provider_key}</p></td>
                          <td className="px-4 py-3"><Badge tone={lc.tone} size="sm">{tx(lc.label)}</Badge></td>
                          <td className="px-4 py-3 text-fg-secondary">{r.detail ?? '—'}</td>
                          <td className="px-4 py-3 text-fg-secondary">{r.due_at ? tx('due {when}', { when: relative(r.due_at, locale, tx) }) : relative(r.since, locale, tx)}</td>
                          <td className="px-4 py-3"><Badge tone={RISK[r.risk].tone} appearance={RISK[r.risk].appearance} size="sm">{tx(RISK[r.risk].label)}</Badge></td>
                          <td className="px-4 py-3 text-right">{r.kind === 'change_request' && r.ref_id
                            ? <Button size="sm" variant="primary" onClick={() => setChange(r)}>{tx('Decide')}</Button>
                            : <Link to={`${base}/${r.provider_key}`}><Button size="sm" variant={primary ? 'primary' : 'secondary'}>{primary ? tx('Review') : tx('Open')}</Button></Link>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              <div className="flex items-center justify-between border-t border-stroke-subtle px-4 py-3 text-[12px] text-fg-tertiary">
                <span>{tx('Order: risk, then deadline. High = regulated area or suspension · Medium = new application, change or submitted evidence · Low = expiry.')}</span>
                <span>{tx('{n} items', { n: rows.length })}</span>
              </div>
            </Card>
          </>
        )}
      </div>
      <ChangeDrawer providerKey={change?.provider_key ?? ''} providerName={change?.provider_name ?? ''} changeId={change?.ref_id ?? null} onClose={() => setChange(null)} onDecided={() => void load()} />
    </AdminShell>
  );
}
