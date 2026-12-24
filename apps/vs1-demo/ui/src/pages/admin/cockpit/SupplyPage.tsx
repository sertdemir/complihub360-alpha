import { Badge } from '../../../components/ui/Badge';
import { Table, THead, TBody, TR, TH, TD } from '../../../components/ui/Table';
import { cn } from '../../../lib/utils';
import { AreaPage, Empty, Kpi, Panel, fmtDate, fmtInt } from './kit';
import { useCockpitStrings, type CockpitStrings } from './strings';

// ─── Angebot (Mischung 4a + 4c) ──────────────────────────────────────────────
// Pipeline vom Antrag bis live, Abdeckung × Nachfrage mit goldenem Rahmen, wo
// Nachfrage keine freigegebene Abdeckung findet, und ablaufende Nachweise.
// Gold hier als Hairline-Kante (Markenakzent), nicht als Statusfarbe.

export function SupplyPage() {
  const { t } = useCockpitStrings();
  return (
    <AreaPage area="supply" title={t('supplyTitle')} subtitle={t('supplySub')}>
      {(d, { lang }) => {
        const maxDemand = Math.max(1, ...(d.coverage?.demand.flat() ?? [0]));
        return (
          <div className="space-y-5">
            <Panel title={t('pipeline')}>
              {!d.pipeline ? <Empty>—</Empty> : (
                <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {d.pipeline.map((s, i) => (
                    <li key={s.key} className={cn('rounded-[10px] border p-3', s.key === 'live' ? 'border-petrol-300 bg-petrol-50 dark:border-petrol-400 dark:bg-petrol-700/30' : 'border-stroke bg-surface-secondary/50')}>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-tertiary">{i + 1} · {t(`p_${s.key}` as keyof CockpitStrings)}</p>
                      <p className="mt-1 text-[24px] font-semibold tabular-nums text-fg">{fmtInt(s.count, lang)}</p>
                    </li>
                  ))}
                </ol>
              )}
              {d.providers && (
                <p className="mt-3 text-[12px] text-fg-tertiary">
                  {t('providersLive')}: {d.providers.live} · {t('p_onboarding')}: {d.providers.onboarding} · {t('paused')}: {d.providers.paused} · {t('suspended')}: {d.providers.suspended}
                </p>
              )}
            </Panel>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <Panel title={t('coverage')} className="xl:col-span-2" aside={<span className="hidden text-[11px] text-fg-tertiary md:inline">{t('coverageLegend')}</span>}>
                {!d.coverage ? <Empty>—</Empty> : d.coverage.areas.length === 0 ? <Empty>{t('none')}</Empty> : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-separate border-spacing-1 text-[12px]">
                      <thead>
                        <tr>
                          <th />
                          {d.coverage.countries.map((c) => <th key={c} className="px-1 text-center font-semibold text-fg-secondary">{c}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {d.coverage.areas.map((a, i) => (
                          <tr key={a}>
                            <th scope="row" className="whitespace-nowrap pr-2 text-left font-medium text-fg-secondary">{a}</th>
                            {d.coverage!.countries.map((c, j) => {
                              const supply = d.coverage!.supply[i][j];
                              const demand = d.coverage!.demand[i][j];
                              const gap = supply === 0 && demand > 0;
                              return (
                                <td key={c} title={`${t('coverage')}: ${supply} · ${demand}`}
                                  className={cn('h-9 min-w-[44px] rounded-[6px] text-center tabular-nums', gap ? 'ring-2 ring-inset ring-gold-500 text-fg-accent-strong' : 'text-fg')}
                                  style={{ backgroundColor: demand ? `rgb(var(--heat, 0 77 64) / ${0.05 + (demand / maxDemand) * 0.35})` : undefined }}>
                                  {gap ? <span className="sr-only">{t('gap')}</span> : null}{supply || (demand ? '0' : '')}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
              <Panel title={t('expiring')}>
                {!d.expiringEvidence ? <Empty>—</Empty> : d.expiringEvidence.length === 0 ? <Empty>{t('noExpiring')}</Empty> : (
                  <Table density="compact">
                    <THead><TR><TH>{t('provider')}</TH><TH>{t('evidence')}</TH><TH>{t('expires')}</TH></TR></THead>
                    <TBody>
                      {d.expiringEvidence.map((e) => (
                        <TR key={`${e.provider_key}-${e.evidence_type}-${e.expires_at}`}>
                          <TD>{e.provider_key}</TD>
                          <TD className="text-fg-secondary">{e.evidence_type}</TD>
                          <TD>{fmtDate(e.expires_at, lang)} <Badge tone={e.days <= 14 ? 'warning' : 'neutral'} appearance="soft" size="xs">{t('inDays', { n: e.days })}</Badge></TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                )}
              </Panel>
            </div>
            {d.applicationsWaiting !== null && <Kpi label={t('ib_applications')} value={fmtInt(d.applicationsWaiting, lang)} className="max-w-xs" />}
          </div>
        );
      }}
    </AreaPage>
  );
}
