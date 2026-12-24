import { useState } from 'react';
import { Activity } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Table, THead, TBody, TR, TH, TD } from '../../../components/ui/Table';
import { cn } from '../../../lib/utils';
import { runReadinessCheck, type SystemArea } from '../../../api/adminCockpit';
import { AreaPage, Empty, Kpi, MissingNote, Panel, StateBadge, fmtDateTime, fmtInt, relTime, missingReason, type T } from './kit';
import { useCockpitStrings, type CockpitStrings } from './strings';

// ─── System & Fehler (Variante 6b) ───────────────────────────────────────────
// Je Dienst ein 24-Stunden-Streifen aus dependency_checks (stündlich), dazu
// der aktuelle Stand, Wächter, Schema und Fehlerereignisse. Eine Stunde ohne
// Eintrag bleibt grau — "nicht geprüft" ist etwas anderes als "ok".

const CELL: Record<string, string> = {
  ok: 'bg-success-500', degraded: 'bg-warning-500', down: 'bg-error-500', misconfigured: 'bg-error-500',
  rejected: 'bg-error-500', unreachable: 'bg-error-500', error: 'bg-error-500', not_configured: 'bg-neutral-300 dark:bg-neutral-600',
};

function Strip({ name, history, t }: { name: string; history: NonNullable<SystemArea['history']>; t: T }) {
  const now = Date.now();
  // 24 Stundenfächer, ältestes zuerst; je Fach der schlechteste Zustand.
  const rank = (s: string) => ({ ok: 0, not_configured: 1, degraded: 2, misconfigured: 3, rejected: 3, error: 3, unreachable: 4, down: 4 } as Record<string, number>)[s] ?? 4;
  const slots = Array.from({ length: 24 }, (_, i) => {
    const from = now - (24 - i) * 3_600_000;
    const to = from + 3_600_000;
    const hits = history.filter((h) => { const at = Date.parse(h.checked_at); return at >= from && at < to; })
      .map((h) => h.checks.find((c) => c.name === name)?.state).filter((s): s is string => !!s);
    return hits.length ? hits.sort((a, b) => rank(b) - rank(a))[0] : null;
  });
  return (
    <div className="flex gap-[3px]" aria-label={`${t(`d_${name}` as keyof CockpitStrings)} · ${t('last24')}`}>
      {slots.map((s, i) => (
        <span key={i} title={s ? t(`s_${s}` as keyof CockpitStrings) : t('notMeasured')}
          className={cn('h-6 flex-1 rounded-[3px]', s ? CELL[s] ?? 'bg-error-500' : 'bg-surface-tertiary')} />
      ))}
    </div>
  );
}

/** Prüft alle Anbindungen sofort und lädt den Bereich danach neu. */
function CheckNow({ t, reload, loading }: { t: T; reload: () => void; loading: boolean }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const run = async () => {
    setState('busy');
    try { await runReadinessCheck(); setState('done'); reload(); } catch { setState('failed'); }
  };
  return (
    <>
      <span role="status" className={cn('max-w-[280px] text-[12px]', state === 'failed' ? 'text-fg-error' : 'text-fg-tertiary')}>
        {state === 'done' ? t('checkDone') : state === 'failed' ? t('checkFailed') : ''}
      </span>
      <Button size="sm" onClick={() => void run()} disabled={state === 'busy' || loading}>
        <Activity size={14} aria-hidden="true" /><span className="ml-1.5">{state === 'busy' ? t('checking') : t('checkNow')}</span>
      </Button>
    </>
  );
}

export function SystemPage() {
  const { t } = useCockpitStrings();
  return (
    <AreaPage area="system" title={t('systemTitle')} subtitle={t('systemSub')}
      actions={({ reload, loading }) => <CheckNow t={t} reload={reload} loading={loading} />}>
      {(d, { lang }) => {
        const names = d.current?.checks.map((c) => c.name) ?? [...new Set(d.history?.flatMap((h) => h.checks.map((c) => c.name)) ?? [])];
        const schemaText = !d.schema ? '—' : d.schema.state === 'behind' ? t('schema_behind', { n: d.schema.missing }) : t(d.schema.state === 'current' ? 'schema_current' : 'schema_unknown');
        return (
          <div className="space-y-5">
            <Panel title={t('last24')} aside={d.current && <span className="text-[12px] text-fg-tertiary">{t('checkedAgo', { ago: relTime(d.current.checkedAt, t) })}</span>}>
              {names.length === 0 ? <Empty>—</Empty> : (
                <div className="space-y-2.5">
                  {names.map((n) => {
                    const cur = d.current?.checks.find((c) => c.name === n);
                    return (
                      <div key={n} className="grid grid-cols-[140px_1fr_auto] items-center gap-3 lg:grid-cols-[170px_1fr_150px]">
                        <span className="text-[13px] font-medium text-fg">{t(`d_${n}` as keyof CockpitStrings)}</span>
                        {d.history ? <Strip name={n} history={d.history} t={t} /> : <span className="text-[12px] text-fg-tertiary">—</span>}
                        <span className="flex items-center justify-end gap-2">
                          {cur && <span className="hidden text-[11px] tabular-nums text-fg-tertiary sm:inline">{cur.ms} ms</span>}
                          {cur ? <StateBadge state={cur.state} t={t} /> : <span className="text-[12px] text-fg-tertiary">—</span>}
                        </span>
                      </div>
                    );
                  })}
                  {d.history && d.history.length === 0 && <p className="text-[12px] text-fg-tertiary">{t('noHistory')}</p>}
                </div>
              )}
            </Panel>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi label={t('watchers')}
                tone={d.watchers && d.watchers.failed24 > 0 ? 'warning' : 'neutral'}
                value={d.watchers ? (d.watchers.enabled ? fmtInt(d.watchers.runs24, lang) : t('disabled')) : '—'}
                sub={d.watchers ? <>
                  {t('runs24')} · {d.watchers.failed24} {t('failed')}<br />
                  {t('lastRun')}: {relTime(d.watchers.lastRanAt, t)} · <Badge tone={d.watchers.shadow ? 'neutral' : 'success'} appearance="soft" size="xs">{d.watchers.shadow ? t('shadow') : t('live')}</Badge>
                </> : undefined} />
              <Kpi label={t('schema')} value={schemaText} tone={d.schema?.state === 'behind' ? 'warning' : 'neutral'} />
              <Kpi label={t('build')} value={d.build.env ?? '—'} sub={`${t('commit')}: ${d.build.commit ?? '—'}`} />
              <Kpi label={t('errors7')} value={fmtInt(d.errors7 ? d.errors7.reduce((s, e) => s + e.count, 0) : null, lang)} />
            </div>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <Panel title={t('errors7')} className="xl:col-span-2">
                {!d.errors7 ? <Empty>—</Empty> : d.errors7.length === 0 ? <Empty>{t('noErrors')}</Empty> : (
                  <Table density="compact">
                    <THead><TR><TH>{t('event')}</TH><TH numeric>#</TH><TH>{t('time')}</TH></TR></THead>
                    <TBody>
                      {d.errors7.map((e) => (
                        <TR key={e.type}><TD className="font-mono text-[12px]">{e.type}</TD><TD numeric>{e.count}</TD><TD className="text-fg-tertiary">{fmtDateTime(e.last, lang)}</TD></TR>
                      ))}
                    </TBody>
                  </Table>
                )}
              </Panel>
              <div className="space-y-4">
                {d.missing.map((m) => <MissingNote key={m.key} t={t} label={t(m.key)} reason={missingReason(m, t)} />)}
              </div>
            </div>
          </div>
        );
      }}
    </AreaPage>
  );
}
