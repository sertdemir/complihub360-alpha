import { Table, THead, TBody, TR, TH, TD } from '../../../components/ui/Table';
import { AreaPage, Empty, Kpi, Meter, MissingNote, Panel, fmtInt, fmtPct, missingReason } from './kit';
import { useCockpitStrings } from './strings';

// ─── Leads & Matching (Variante 2c) ──────────────────────────────────────────
// Belastete Leads (Ledger, kind=charge) der letzten 30 Tage, was daraus wurde,
// und die Matrix Rechtsgebiet × Land. Abwanderung hat keine Messgrundlage und
// steht deshalb als "Quelle fehlt" — keine geschätzte Quote.

export function LeadsPage() {
  const { t } = useCockpitStrings();
  return (
    <AreaPage area="leads" title={t('leadsTitle')} subtitle={t('leadsSub')}>
      {(d, { lang }) => {
        const max = Math.max(1, ...(d.matrix?.cells.flat() ?? [0]));
        return (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi label={t('leads30')} value={fmtInt(d.leads30, lang)} sub={`${t('last30')} · ${t('vsPrev', { n: fmtInt(d.leadsPrev30, lang) })}`} />
              <Kpi label={t('proposalRate')} value={fmtPct(d.proposalRate, lang)} sub={t('last30')} />
              <Kpi label={t('heldRate')} value={fmtPct(d.heldRate, lang)} />
              <Kpi label={t('refundRate')} value={fmtPct(d.refundRate, lang)} sub={t('last30')} />
            </div>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <Panel title={t('matrix')} className="xl:col-span-2">
                {!d.matrix ? <Empty>—</Empty> : d.matrix.areas.length === 0 ? <Empty>{t('noLeads')}</Empty> : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-separate border-spacing-1 text-[12px]">
                      <thead>
                        <tr>
                          <th className="text-left font-medium text-fg-tertiary" />
                          {d.matrix.countries.map((c) => <th key={c} className="px-1 text-center font-semibold text-fg-secondary">{c}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {d.matrix.areas.map((a, i) => (
                          <tr key={a.code}>
                            <th scope="row" className="whitespace-nowrap pr-2 text-left font-medium text-fg-secondary">{a.label}</th>
                            {d.matrix!.cells[i].map((v, j) => (
                              <td key={j} className="h-9 min-w-[44px] rounded-[6px] text-center tabular-nums text-fg"
                                style={{ backgroundColor: v ? `rgb(var(--heat, 0 77 64) / ${0.08 + (v / max) * 0.6})` : undefined }}>
                                <span className={v / max > 0.6 ? 'font-semibold text-white' : ''}>{v || ''}</span>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
              <div className="space-y-4">
                <Panel title={t('topProviders')}>
                  {!d.topProviders ? <Empty>—</Empty> : d.topProviders.length === 0 ? <Empty>{t('noLeads')}</Empty> : (
                    <Table density="compact">
                      <THead><TR><TH>{t('provider')}</TH><TH numeric>{t('leads30')}</TH></TR></THead>
                      <TBody>
                        {d.topProviders.map((p) => (
                          <TR key={p.provider_key}>
                            <TD>
                              {p.provider_key}
                              <Meter value={p.leads / (d.topProviders![0].leads || 1)} className="mt-1" />
                            </TD>
                            <TD numeric>{p.leads}</TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  )}
                </Panel>
                {d.missing.map((m) => <MissingNote key={m.key} t={t} label={t('leakage')} reason={missingReason(m, t)} />)}
              </div>
            </div>
          </div>
        );
      }}
    </AreaPage>
  );
}
