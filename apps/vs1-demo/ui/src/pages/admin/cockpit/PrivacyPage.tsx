import { ArrowRight, Bot, FileLock2, ShieldCheck, Upload } from 'lucide-react';
import { Table, THead, TBody, TR, TH, TD } from '../../../components/ui/Table';
import { AreaPage, BarChart, Empty, Kpi, Legend, Meter, MissingNote, Panel, budgetTone, fmtInt, fmtMoney, fmtPct, missingReason, type T } from './kit';
import { useCockpitStrings } from './strings';

// ─── Privacy & AI (Mischung 7a + 7c) ─────────────────────────────────────────
// Grenzübertritte aus dem Audit-Log (AI-Anfragen mit Schwärzung,
// Kontaktfreigaben, Aufbewahrung), angenommene Vereinbarungen und der Token-Verbrauch aus
// llm_usage. Die Kosten sind eine Schätzung aus konfigurierten Preisen und
// heißen auch so. Das Upload-Gate schreibt noch in keine Tabelle → Quelle fehlt.

// Der feste Weg aus .agents/rules (Privacy): Schwärzung liegt immer vor der AI.
// Bewusst ohne Zahlen — das Upload-Gate zählt noch nicht (siehe MissingNote).
const DATA_PATH = [
  { key: 'dp_upload', icon: Upload }, { key: 'dp_redact', icon: ShieldCheck }, { key: 'dp_vault', icon: FileLock2 }, { key: 'dp_ai', icon: Bot },
] as const;

function DataPath({ t }: { t: T }) {
  return (
    <Panel title={t('dataPath')}>
      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {DATA_PATH.map(({ key, icon: Icon }, i) => (
          <li key={key} className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-secondary text-fg-brand"><Icon size={16} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-fg">{t(key)}</span>
              <span className="block text-[12px] leading-relaxed text-fg-secondary">{t(`${key}_sub`)}</span>
            </span>
            {i < DATA_PATH.length - 1 && <ArrowRight size={14} className="mt-2.5 hidden shrink-0 text-fg-tertiary xl:block" aria-hidden="true" />}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export function PrivacyPage() {
  const { t } = useCockpitStrings();
  return (
    <AreaPage area="privacy" title={t('privacyTitle')} subtitle={t('privacySub')}>
      {(d, { lang }) => {
        const u = d.usage;
        const budgetUse = u && u.budgetCents && u.monthCostCents !== null ? u.monthCostCents / u.budgetCents : null;
        return (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi label={t('aiRequests')} value={fmtInt(d.ai30?.requests ?? null, lang)} sub={d.ai30 ? `${fmtInt(d.ai30.redacted, lang)} ${t('redacted')} (${fmtPct(d.ai30.requests ? d.ai30.redacted / d.ai30.requests : null, lang)})` : undefined} />
              <Kpi label={t('reveals')} value={fmtInt(d.reveals30, lang)} sub={t('last30')} />
              <Kpi label={t('retention')} value={fmtInt(d.retentionDeleted30, lang)} sub={t('last30')} />
              <Kpi label={t('agreements')} value={fmtInt(d.agreements30, lang)} sub={t('last30')} />
            </div>
            <DataPath t={t} />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <Panel title={t('aiPerDay')} className="xl:col-span-2" aside={<Legend items={[{ label: t('aiRequests'), color: 'bg-petrol-500 dark:bg-petrol-300' }, { label: t('redacted'), color: 'bg-gold-500' }]} />}>
                {!d.series ? <Empty>—</Empty> : (
                  <BarChart labels={d.series.dates.map((x) => x.slice(8, 10))}
                    stacks={d.series.requests.map((r, i) => [d.series!.redacted[i], Math.max(0, r - d.series!.redacted[i])])}
                    colors={['bg-gold-500', 'bg-petrol-500 dark:bg-petrol-300']} height={150} />
                )}
              </Panel>
              <div className="space-y-4">
                {d.missing.map((m) => <MissingNote key={m.key} t={t} label={t('uploadGate')} reason={missingReason(m, t)} />)}
              </div>
            </div>
            <Panel title={t('tokenCost')}>
              {!u ? <Empty>—</Empty> : u.calls30 === 0 ? <Empty>{t('noUsage')}</Empty> : (
                <>
                  <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <p className="text-[12px] text-fg-secondary">{t('monthCost')}</p>
                      <p className="mt-1 text-[22px] font-semibold tabular-nums text-fg">
                        {u.priced ? fmtMoney(u.monthCostCents, lang) : '—'}
                        {u.budgetCents !== null && <span className="ml-1 text-[13px] font-normal text-fg-tertiary">/ {fmtMoney(u.budgetCents, lang)} {t('budget')}</span>}
                      </p>
                      {budgetUse !== null && <Meter value={budgetUse} tone={budgetTone(budgetUse)} className="mt-2" />}
                      {!u.priced && <p className="mt-1 text-[12px] text-fg-tertiary">{t('notPriced')}</p>}
                    </div>
                    <div className="text-[12px] text-fg-secondary">
                      <p>{t('calls')}: <strong className="text-fg">{fmtInt(u.calls30, lang)}</strong> · {fmtInt(u.failed30, lang)} {t('failed')}</p>
                      <p>{t('tokensIn')}: {fmtInt(u.promptTokens30, lang)} · {t('tokensOut')}: {fmtInt(u.completionTokens30, lang)}</p>
                      {u.unmetered30 > 0 && <p className="text-fg-tertiary">{t('unmetered', { n: u.unmetered30 })}</p>}
                    </div>
                  </div>
                  <Table density="compact">
                    <THead><TR><TH>{t('model')}</TH><TH numeric>{t('calls')}</TH><TH numeric>{t('tokensIn')}</TH><TH numeric>{t('tokensOut')}</TH><TH numeric>{t('cost')}</TH></TR></THead>
                    <TBody>
                      {u.byModel.map((m) => (
                        <TR key={`${m.model}-${m.operation}`}>
                          <TD><span className="font-mono text-[12px]">{m.model}</span> <span className="text-fg-tertiary">· {m.operation}</span></TD>
                          <TD numeric>{fmtInt(m.calls, lang)}</TD>
                          <TD numeric>{fmtInt(m.promptTokens, lang)}</TD>
                          <TD numeric>{fmtInt(m.completionTokens, lang)}</TD>
                          <TD numeric>{m.costCents === null ? '—' : fmtMoney(m.costCents, lang)}</TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </>
              )}
            </Panel>
          </div>
        );
      }}
    </AreaPage>
  );
}
