import { PAGE_SUB, PAGE_TITLE } from '../../../components/ui/PageHeader';
import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download, Search } from 'lucide-react';
import { AdminShell } from '../../../components/admin/AdminShell';
import { Badge, FilterChip, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { FailureNote } from '../../../components/ui/FailureNote';
import { Input } from '../../../components/ui/Input';
import { Table, THead, TBody, TR, TH, TD } from '../../../components/ui/Table';
import { referenceOf } from '../../../api/client';
import { fetchAudit, type AuditEvent } from '../../../api/adminCockpit';
import { Empty, Panel, fmtDateTime, type T } from './kit';
import { useCockpitStrings, type CockpitStrings, type Lang } from './strings';

// ─── Audit (Variante 8b) ─────────────────────────────────────────────────────
// Ersetzt die Fixture-Seite /admin/events: GET /admin/audit mit Suche über den
// Ereignistyp, Zeitraum, Seiten und CSV-Export der geladenen Zeilen. Der
// Server gibt nur die freigegebenen Payload-Felder heraus (feedEvent) — der
// Export kann deshalb keine Mailadresse oder Freitexte enthalten.

type AreaKey = 'a_money' | 'a_leads' | 'a_provider' | 'a_ai' | 'a_system' | 'a_booking' | 'a_other';
const AREA_TONE: Record<AreaKey, BadgeTone> = { a_money: 'accent', a_leads: 'brand', a_provider: 'info', a_ai: 'success', a_system: 'warning', a_booking: 'neutral', a_other: 'neutral' };

const AREAS = Object.keys(AREA_TONE) as AreaKey[];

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

/** Ein Ereignis im Detail: nur, was der Server ohnehin freigegeben hat (feedEvent). */
function EventDetail({ row, t, lang }: { row: AuditEvent; t: T; lang: Lang }) {
  const [copy, setCopy] = useState<'idle' | 'ok' | 'failed'>('idle');
  const area = areaOf(row.type);
  const provider = row.payload.providerKey ?? row.payload.provider_key;
  const id = row.correlation_id;
  const onCopy = async () => {
    if (!id) return;
    try { await navigator.clipboard.writeText(id); setCopy('ok'); } catch { setCopy('failed'); }
  };
  const fields: Array<[string, React.ReactNode]> = [
    [t('time'), fmtDateTime(row.created_at, lang)],
    [t('area'), <Badge key="a" tone={AREA_TONE[area]} appearance="soft" size="xs">{t(area)}</Badge>],
    provider ? [t('provider'), String(provider)] : [t('object'), objectOf(row.payload)],
    [t('state'), row.payload.status ? String(row.payload.status) : '—'],
  ];
  return (
    <>
      <p className="break-all font-mono text-[13px] font-medium text-fg">{row.type}</p>
      <dl className="mt-3 space-y-2.5">
        {fields.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4 text-[13px]">
            <dt className="text-fg-secondary">{k}</dt><dd className="min-w-0 break-words text-right text-fg">{v}</dd>
          </div>
        ))}
        <div className="border-t border-stroke-subtle pt-3">
          <dt className="text-[12px] text-fg-secondary">{t('correlation')}</dt>
          <dd className="mt-1 flex items-center justify-between gap-2">
            <span className="min-w-0 select-all break-all font-mono text-[12px] text-fg">{id ?? '—'}</span>
            {id && (
              <Button size="sm" variant="secondary" onClick={() => void onCopy()} aria-label={`${t('copy')}: ${t('correlation')}`}>
                {copy === 'ok' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span className="ml-1.5">{copy === 'ok' ? t('copied') : t('copy')}</span>
              </Button>
            )}
          </dd>
        </div>
      </dl>
      <p role="status" className={copy === 'failed' ? 'mt-2 text-[12px] text-fg-error' : 'sr-only'}>{copy === 'failed' ? t('copyFailed') : copy === 'ok' ? t('copied') : ''}</p>
    </>
  );
}

export function AuditPage() {
  const { t, lang } = useCockpitStrings();
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState<AuditEvent[]>([]);
  const [area, setArea] = useState<AreaKey | null>(null);
  const [picked, setPicked] = useState<AuditEvent | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async (before?: string) => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetchAudit({ q: q.trim() || undefined, from: from ? new Date(`${from}T00:00:00Z`).toISOString() : undefined, to: to ? new Date(Date.parse(`${to}T00:00:00Z`) + 86_400_000).toISOString() : undefined, before, limit: 50 });
      setRows((prev) => (before ? [...prev, ...r.events] : r.events));
      setNext(r.nextBefore);
    } catch (e) {
      setError(e);
      if (!before) setRows([]);
    } finally {
      setLoading(false);
    }
  }, [q, from, to]);

  // `to` ist beim Server ausschließend: der Folgetag 00:00 UTC schließt den ganzen Tag ein.
  // Suche entprellt; Zeitraum sofort.
  useEffect(() => {
    const h = setTimeout(() => { void load(); }, 300);
    return () => clearTimeout(h);
  }, [load]);

  // Der Server filtert nur nach Ereignistyp und Zeit. Der Bereich ist eine
  // Ableitung aus dem Typ (areaOf) und gilt deshalb für die geladenen Zeilen.
  const visible = area ? rows.filter((r) => areaOf(r.type) === area) : rows;
  const selected = picked && visible.includes(picked) ? picked : null;

  const exportCsv = () => {
    const blob = new Blob([toCsv(visible, (k) => t(k as keyof CockpitStrings))], { type: 'text/csv;charset=utf-8' });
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
          <p className={PAGE_SUB}>{t('auditSub')} {t('utcNote')}.</p>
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
          <Button variant="secondary" size="sm" onClick={exportCsv} disabled={visible.length === 0}>
            <Download size={14} aria-hidden="true" /><span className="ml-1.5">{t('exportCsv')}</span>
          </Button>
        </div>
        <div>
          <div role="group" aria-label={t('area')} className="flex flex-wrap gap-2">
            <FilterChip size="sm" selected={area === null} onClick={() => setArea(null)}>{t('allAreas')}</FilterChip>
            {AREAS.map((k) => <FilterChip key={k} size="sm" selected={area === k} onClick={() => setArea(k)}>{t(k)}</FilterChip>)}
          </div>
          {area && next && <p className="mt-2 text-[12px] text-fg-tertiary">{t('filterScope', { n: rows.length })}</p>}
        </div>
        {error ? (
          <FailureNote heading={t('failedHeading')} message={t('failedMessage')} reference={referenceOf(error)} className="max-w-2xl" />
        ) : null}
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Panel>
          {visible.length === 0 && !loading ? <Empty>{t(rows.length ? 'noEventsArea' : 'noEvents')}</Empty> : (
            <Table density="compact">
              <THead><TR><TH>{t('time')}</TH><TH>{t('area')}</TH><TH>{t('event')}</TH><TH>{t('object')}</TH></TR></THead>
              <TBody>
                {visible.map((r, i) => {
                  const rowArea = areaOf(r.type);
                  return (
                    <TR key={r.id ?? `${r.type}-${i}`} selected={r === selected} className="cursor-pointer" onClick={() => setPicked(r)}>
                      <TD className="whitespace-nowrap tabular-nums text-fg-secondary">{fmtDateTime(r.created_at, lang)}</TD>
                      <TD><Badge tone={AREA_TONE[rowArea]} appearance="soft" size="xs">{t(rowArea)}</Badge></TD>
                      <TD>
                        <button type="button" aria-pressed={r === selected} className="rounded-sm text-left font-mono text-[12px] focus:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus">{r.type}</button>
                      </TD>
                      <TD>{objectOf(r.payload)}</TD>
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
        <Panel title={t('details')} className="order-first xl:sticky xl:top-4 xl:order-none">
          {selected ? <EventDetail key={selected.id ?? `${selected.type}-${selected.created_at}`} row={selected} t={t} lang={lang} /> : <p className="text-[13px] text-fg-tertiary">{t('pickEvent')}</p>}
        </Panel>
        </div>
      </div>
    </AdminShell>
  );
}
