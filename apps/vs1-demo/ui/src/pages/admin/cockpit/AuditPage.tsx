import { PAGE_SUB, PAGE_TITLE } from '../../../components/ui/PageHeader';
import { useCallback, useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { AdminShell } from '../../../components/admin/AdminShell';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { FailureNote } from '../../../components/ui/FailureNote';
import { Input } from '../../../components/ui/Input';
import { Table, THead, TBody, TR, TH, TD } from '../../../components/ui/Table';
import { referenceOf } from '../../../api/client';
import { fetchAudit, type AuditEvent } from '../../../api/adminCockpit';
import { Empty, Panel, fmtDateTime } from './kit';
import { useCockpitStrings, type CockpitStrings } from './strings';

// ─── Audit (Variante 8b) ─────────────────────────────────────────────────────
// Ersetzt die Fixture-Seite /admin/events: GET /admin/audit mit Suche über den
// Ereignistyp, Zeitraum, Seiten und CSV-Export der geladenen Zeilen. Der
// Server gibt nur die freigegebenen Payload-Felder heraus (feedEvent) — der
// Export kann deshalb keine Mailadresse oder Freitexte enthalten.

type AreaKey = 'a_money' | 'a_leads' | 'a_provider' | 'a_ai' | 'a_system' | 'a_booking' | 'a_other';
const AREA_TONE: Record<AreaKey, BadgeTone> = { a_money: 'accent', a_leads: 'brand', a_provider: 'info', a_ai: 'success', a_system: 'warning', a_booking: 'neutral', a_other: 'neutral' };

export function areaOf(type: string): AreaKey {
  if (/fail|error|blocked|invalid|watcher|dependency/i.test(type)) return 'a_system';
  if (/invoice|payment|charge|credit|subscription|billing|stripe|operating_cost/i.test(type)) return 'a_money';
  if (/^lead|proposal|outclick/i.test(type)) return 'a_leads';
  if (/assistant|ai_|retention|redact|privacy|consent/i.test(type)) return 'a_ai';
  if (/booking|scheduling|appointment|no_show|attendance|dispute|calendar/i.test(type)) return 'a_booking';
  if (/provider|verification|enforcement|evidence|agreement|application/i.test(type)) return 'a_provider';
  return 'a_other';
}

const objectOf = (p: Record<string, unknown>) => String(p.providerKey ?? p.provider_key ?? p.status ?? p.kind ?? p.stage ?? p.reason ?? '') || '—';

export function toCsv(rows: AuditEvent[], areaLabel: (k: AreaKey) => string): string {
  const esc = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  // Führende =,+,-,@ machen eine Zelle in Tabellenprogrammen zur Formel.
  const safe = (v: string) => esc(/^[=+\-@]/.test(v) ? `'${v}` : v);
  const head = ['time', 'area', 'event', 'object', 'correlation_id'];
  return [head.join(','), ...rows.map((r) => [r.created_at ?? '', areaLabel(areaOf(r.type)), r.type, objectOf(r.payload), r.correlation_id ?? ''].map(safe).join(','))].join('\n');
}

export function AuditPage() {
  const { t, lang } = useCockpitStrings();
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState<AuditEvent[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async (before?: string) => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetchAudit({ q: q.trim() || undefined, from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined, to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined, before, limit: 50 });
      setRows((prev) => (before ? [...prev, ...r.events] : r.events));
      setNext(r.nextBefore);
    } catch (e) {
      setError(e);
      if (!before) setRows([]);
    } finally {
      setLoading(false);
    }
  }, [q, from, to]);

  // Suche entprellt; Zeitraum sofort.
  useEffect(() => {
    const h = setTimeout(() => { void load(); }, 300);
    return () => clearTimeout(h);
  }, [load]);

  const exportCsv = () => {
    const blob = new Blob([toCsv(rows, (k) => t(k as keyof CockpitStrings))], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `complihub360-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminShell>
      <div className="mx-auto max-w-[1140px] space-y-5">
        <header>
          <h1 className={PAGE_TITLE}>{t('auditTitle')}</h1>
          <p className={PAGE_SUB}>{t('auditSub')}</p>
        </header>
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[220px] flex-1 text-[12px] text-fg-secondary">
            <span className="sr-only">{t('search')}</span>
            <Input inputSize="sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} leftIcon={<Search size={14} aria-hidden="true" />} />
          </label>
          <label className="space-y-1 text-[12px] text-fg-secondary">{t('from')}
            <Input type="date" inputSize="sm" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="space-y-1 text-[12px] text-fg-secondary">{t('to')}
            <Input type="date" inputSize="sm" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <Button variant="secondary" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
            <Download size={14} aria-hidden="true" /><span className="ml-1.5">{t('exportCsv')}</span>
          </Button>
        </div>
        {error ? (
          <FailureNote heading={t('failedHeading')} message={t('failedMessage')} reference={referenceOf(error)} className="max-w-2xl" />
        ) : null}
        <Panel>
          {rows.length === 0 && !loading ? <Empty>{t('noEvents')}</Empty> : (
            <Table density="compact">
              <THead><TR><TH>{t('time')}</TH><TH>{t('area')}</TH><TH>{t('event')}</TH><TH>{t('object')}</TH><TH>{t('correlation')}</TH></TR></THead>
              <TBody>
                {rows.map((r, i) => {
                  const area = areaOf(r.type);
                  return (
                    <TR key={r.id ?? `${r.type}-${i}`}>
                      <TD className="whitespace-nowrap tabular-nums text-fg-secondary">{fmtDateTime(r.created_at, lang)}</TD>
                      <TD><Badge tone={AREA_TONE[area]} appearance="soft" size="xs">{t(area)}</Badge></TD>
                      <TD className="font-mono text-[12px]">{r.type}</TD>
                      <TD>{objectOf(r.payload)}</TD>
                      <TD className="font-mono text-[11px] text-fg-tertiary">{r.correlation_id ?? '—'}</TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          )}
          {next && (
            <div className="mt-3 flex justify-center">
              <Button variant="ghost" size="sm" disabled={loading} onClick={() => void load(next)}>{loading ? t('loading') : t('more')}</Button>
            </div>
          )}
        </Panel>
      </div>
    </AdminShell>
  );
}
