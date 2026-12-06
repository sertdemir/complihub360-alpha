import { Badge } from '../../../components/ui/Badge';
import { Table, THead, TBody, TR, TH, TD } from '../../../components/ui/Table';
import { AreaPage, BarChart, Empty, Kpi, Meter, MissingNote, Panel, fmtInt, fmtPct, relTime } from './kit';
import { useCockpitStrings, type CockpitStrings } from './strings';

// ─── Nachfrage (Variante 3a) ─────────────────────────────────────────────────
// Sitzungen, der Weg durch den Wizard (nur Belegtes: Start, Bereich gewählt,
// Ergebnis, Termin) und Marktanfragen für Märkte ohne Angebot.

export function DemandPage() {
  const { t } = useCockpitStrings();
  return (
    <AreaPage area="demand" title={t('demandTitle')} subtitle={t('demandSub')}>
      {(d, { lang }) => {
        const start = d.funnel?.[0]?.count ?? 0;
        const reqTotal = d.marketRequests?.reduce((s, r) => s + r.requests, 0) ?? null;
        const reqOpen = d.marketRequests?.reduce((s, r) => s + r.open, 0) ?? null;
        return (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi label={t('sessions7')} value={fmtInt(d.sessions7, lang)} sub={`${t('last7')} · ${t('vsPrev', { n: fmtInt(d.sessionsPrev7, lang) })}`} />
              <Kpi label={t('f_result')} value={d.funnel ? fmtPct(start ? d.funnel[2].count / start : null, lang) : '—'} sub={t('last30')} />
              <Kpi label={t('f_booked')} value={d.funnel ? fmtInt(d.funnel[3].count, lang) : '—'} sub={t('last30')} />
              <Kpi label={t('marketRequests')} value={fmtInt(reqTotal, lang)} sub={reqOpen !== null ? `${fmtInt(reqOpen, lang)} ${t('openReq')}` : undefined} />
            </div>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <Panel title={t('funnel')} aside={<span className="text-[12px] text-fg-tertiary">{t('last30')}</span>}>
                {!d.funnel ? <Empty>—</Empty> : (
                  <ol className="space-y-3">
                    {d.funnel.map((s) => (
                      <li key={s.key}>
                        <div className="mb-1 flex items-baseline justify-between text-[13px]">
                          <span className="text-fg-secondary">{t(`f_${s.key}` as keyof CockpitStrings)}</span>
                          <span className="tabular-nums text-fg"><strong>{fmtInt(s.count, lang)}</strong> <span className="text-fg-tertiary">{fmtPct(start ? s.count / start : null, lang)}</span></span>
                        </div>
                        <Meter value={start ? s.count / start : 0} />
                      </li>
                    ))}
                  </ol>
                )}
                {d.missing.map((m) => <MissingNote key={m.key} t={t} className="mt-4" label={t('funnel')} reason={m.reason} />)}
              </Panel>
              <Panel title={t('sessionsPerDay')}>
                {!d.series ? <Empty>—</Empty> : (
                  <BarChart labels={d.series.dates.map((x) => x.slice(8, 10))} stacks={d.series.sessions.map((v) => [v])} colors={['bg-petrol-500 dark:bg-petrol-300']} height={150} />
                )}
                {d.topMarkets && d.topMarkets.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    <span className="mr-1 text-[12px] text-fg-tertiary">{t('topMarkets')}:</span>
                    {d.topMarkets.map((m) => <Badge key={m.market} tone="neutral" appearance="soft" size="sm">{m.market} · {fmtInt(m.sessions, lang)}</Badge>)}
                  </div>
                )}
              </Panel>
            </div>
            <Panel title={t('marketRequests')}>
              {!d.marketRequests ? <Empty>—</Empty> : d.marketRequests.length === 0 ? <Empty>{t('noRequests')}</Empty> : (
                <Table density="compact">
                  <THead><TR><TH>{t('market')}</TH><TH numeric>{t('requests')}</TH><TH numeric>{t('notify')}</TH><TH numeric>{t('openReq')}</TH><TH>{t('domains')}</TH><TH>{t('since')}</TH></TR></THead>
                  <TBody>
                    {d.marketRequests.map((r) => (
                      <TR key={r.market}>
                        <TD bold>{r.market}</TD>
                        <TD numeric>{r.requests}</TD>
                        <TD numeric>{r.notify}</TD>
                        <TD numeric>{r.open}</TD>
                        <TD className="text-fg-secondary">{r.domains.join(', ') || '—'}</TD>
                        <TD className="text-fg-tertiary">{relTime(r.oldest, t)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </Panel>
          </div>
        );
      }}
    </AreaPage>
  );
}
