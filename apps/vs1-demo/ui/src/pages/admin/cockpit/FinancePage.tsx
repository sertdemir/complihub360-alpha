import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  COST_CATEGORIES, addCost, deleteCost, sumAmounts, toEur,
  type Amounts, type CostCategory, type FinanceArea, type Recurrence,
} from '../../../api/adminCockpit';
import { ApiError } from '../../../api/client';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Table, THead, TBody, TR, TH, TD } from '../../../components/ui/Table';
import { AreaPage, BarChart, Empty, Kpi, Legend, MissingNote, Panel, Ring, budgetTone, fmtDate, fmtInt, fmtMoney, fmtPct, missingReason, monthLabel, useArea, type T } from './kit';
import { parseAmount } from './amount';
import { useCockpitStrings, type CockpitStrings, type Lang } from './strings';

// ─── Umsatz & Finanzen (Variante 1a) ─────────────────────────────────────────
// Vier Ströme je Monat; Monitoring-Abos und Affiliate haben (noch) keine
// Quelle und stehen gedämpft mit Grund. Ausgaben von Hand (Festlegung
// 06.12.2026), Leitwährung EUR: Fremdwährungen über ADMIN_FX_TO_EUR — ohne
// Kurs wird nicht still gerechnet, sondern die Lücke genannt.

const STREAM_COLORS = ['bg-gold-500', 'bg-petrol-500 dark:bg-petrol-300', 'bg-neutral-700 dark:bg-neutral-300', 'bg-neutral-300 dark:bg-neutral-600'];

export function FinancePage() {
  const { t } = useCockpitStrings();
  return (
    <AreaPage area="finance" title={t('financeTitle')} subtitle={t('financeSub')}>
      {(d, { lang, reload }) => <Finance d={d} t={t} lang={lang} reload={reload} />}
    </AreaPage>
  );
}

function Finance({ d, t, lang, reload }: { d: FinanceArea; t: T; lang: Lang; reload: () => void }) {
  const last = d.months.length - 1;
  const eur = (a: Amounts | null | undefined) => toEur(a, d.fx);
  const revenueMonth = d.revenue.leadFees && d.revenue.partnerSubscriptions ? sumAmounts(d.revenue.leadFees[last], d.revenue.partnerSubscriptions[last]) : null;
  const rev = eur(revenueMonth);
  const exp = eur(d.expenses?.[last]);
  const planned = eur(d.expensesPlanned?.[last]);
  const mrr = eur(d.mrr);
  const fxMissing = [...new Set([...(rev?.missing ?? []), ...(exp?.missing ?? []), ...(planned?.missing ?? []), ...(mrr?.missing ?? [])])];
  const stacks = d.months.map((_, i) => [
    eur(d.revenue.leadFees?.[i])?.cents ?? 0,
    eur(d.revenue.partnerSubscriptions?.[i])?.cents ?? 0,
  ]);
  const missing = (k: string) => missingReason(d.missing.find((m) => m.key === k), t);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={t('revenue')} value={rev ? fmtMoney(rev.cents, lang) : '—'} sub={t('thisMonth')} />
        <Kpi label={t('mrr')} value={mrr ? fmtMoney(mrr.cents, lang) : '—'} sub={d.subscriptions ? `${d.subscriptions.partnerActive} ${t('partnerSubs')} · ${fmtInt(d.subscriptions.partnerPastDue, lang)} ${t('pastDue')}` : undefined} />
        <Kpi label={t('expenses')} value={exp ? fmtMoney(exp.cents, lang) : '—'} sub={`${t('thisMonth')}, ${t('booked')}${planned?.cents ? ` · ${t('plannedMore', { amount: fmtMoney(planned.cents, lang) })}` : ''}`} tone={rev && exp && exp.cents > rev.cents ? 'warning' : 'neutral'} />
        <Kpi label={t('result')} value={rev && exp ? fmtMoney(rev.cents - exp.cents, lang) : '—'} sub={`${t('thisMonth')}${rev && exp && planned?.cents ? ` · ${t('resultPlanned', { amount: fmtMoney(rev.cents - exp.cents - planned.cents, lang) })}` : ''}`} />
      </div>
      {fxMissing.length > 0 && <p className="text-[12px] text-warning-text">{t('fxMissing', { list: fxMissing.join(', ') })}</p>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title={t('revenueByMonth')} className="xl:col-span-2" aside={
          <Legend items={[
            { label: t('streamLead'), color: STREAM_COLORS[0] },
            { label: t('streamPartner'), color: STREAM_COLORS[1] },
            { label: t('streamMonitoring'), color: STREAM_COLORS[2], muted: true },
            { label: t('streamAffiliate'), color: STREAM_COLORS[3], muted: true },
          ]} />
        }>
          {d.revenue.leadFees || d.revenue.partnerSubscriptions
            ? <BarChart labels={d.months.map((m) => monthLabel(m, lang))} stacks={stacks} colors={STREAM_COLORS} height={260} format={(v) => fmtMoney(v, lang)} />
            : <Empty>—</Empty>}
        </Panel>
        <div className="space-y-4">
          <LlmBudget t={t} lang={lang} />
          <MissingNote t={t} label={t('streamMonitoring')} reason={`${missing('monitoring_revenue')}${d.subscriptions?.monitoringActive != null ? ` (${d.subscriptions.monitoringActive} ${t('monitoringSubs')})` : ''}`} />
          <MissingNote t={t} label={t('streamAffiliate')} reason={missing('affiliate')} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Costs d={d} t={t} lang={lang} reload={reload} />
        <Panel title={t('openInvoices')}>
          {!d.openInvoices ? <Empty>—</Empty> : d.openInvoices.length === 0 ? <Empty>{t('invoicesEmpty')}</Empty> : (
            <Table density="compact">
              <THead><TR><TH>{t('invoice')}</TH><TH>{t('provider')}</TH><TH numeric>{t('amount')}</TH><TH>{t('due')}</TH></TR></THead>
              <TBody>
                {d.openInvoices.map((i) => (
                  <TR key={i.invoice_number}>
                    <TD className="font-mono text-[12px]">{i.invoice_number}</TD>
                    <TD>{i.provider_key}</TD>
                    <TD numeric>{fmtMoney(i.amount_cents, lang, i.currency)}</TD>
                    <TD>{fmtDate(i.due_at, lang)} {i.overdue && <Badge tone="warning" appearance="soft" size="xs">{t('overdue')}</Badge>}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Panel>
      </div>
    </div>
  );
}

/**
 * LLM-Budget: dieselbe Quelle wie auf Privacy & AI (Bereich `privacy`), damit
 * beide Seiten nie verschiedene Zahlen zeigen. Fällt sie aus, bleibt der Rest
 * der Finanzseite stehen. Ohne Preis oder Budget steht der Grund, keine 0.
 */
function LlmBudget({ t, lang }: { t: T; lang: Lang }) {
  const { res, loading } = useArea('privacy');
  const u = res?.data.usage;
  const cost = u?.priced ? u.monthCostCents : null;
  const budget = u?.budgetCents ?? null;
  const use = cost !== null && budget ? cost / budget : null;
  const reason = !u ? t('usageUnreadable') : cost === null ? t('notPriced') : t('noBudget');
  return (
    <Panel title={t('llmBudget')}>
      {!res && loading ? <Empty>{t('loading')}</Empty> : use === null || cost === null || budget === null ? (
        <>
          <p className="font-sans text-[22px] font-semibold tabular-nums text-fg">{fmtMoney(cost, lang)}</p>
          <p className="mt-1 text-[12px] leading-relaxed text-fg-secondary">{reason}</p>
        </>
      ) : (
        <div className="flex items-center gap-4">
          <Ring value={use} label={fmtPct(use, lang)} tone={budgetTone(use)} />
          <div className="min-w-0 text-[12px] leading-relaxed text-fg-secondary">
            <p className="font-sans text-[15px] font-semibold tabular-nums text-fg">{fmtMoney(cost, lang)} / {fmtMoney(budget, lang)}</p>
            <p>{cost > budget ? t('budgetOver', { amount: fmtMoney(cost - budget, lang) }) : t('budgetFree', { amount: fmtMoney(budget - cost, lang) })}</p>
            <p className="text-fg-tertiary">{t('budgetEstimate')}</p>
          </div>
        </div>
      )}
    </Panel>
  );
}

function Costs({ d, t, lang, reload }: { d: FinanceArea; t: T; lang: Lang; reload: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [form, setForm] = useState({ booked_on: new Date().toISOString().slice(0, 10), category: 'infrastructure' as CostCategory, vendor: '', note: '', amount: '', recurrence: 'once' as Recurrence });

  const amount = parseAmount(form.amount);
  const amountText = amount.ok ? t('amountRead', { amount: fmtMoney(amount.cents, lang) }) : t(amount.reason === 'ambiguous' ? 'amountAmbiguous' : 'amountInvalid');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vendor.trim()) { setMsg({ tone: 'err', text: t('costInvalid', { field: t('costVendor') }) }); return; }
    if (!amount.ok) { setMsg({ tone: 'err', text: amountText }); return; }
    setBusy(true);
    setMsg(null);
    try {
      await addCost({ booked_on: form.booked_on, category: form.category, vendor: form.vendor.trim(), note: form.note.trim() || null, amount_cents: amount.cents, currency: 'EUR', recurrence: form.recurrence });
      setMsg({ tone: 'ok', text: t('costSaved') });
      setOpen(false);
      setForm((f) => ({ ...f, vendor: '', note: '', amount: '' }));
      reload();
    } catch (err) {
      const field = err instanceof ApiError && typeof err.body.field === "string" ? err.body.field : undefined;
      setMsg({ tone: 'err', text: field ? t('costInvalid', { field }) : t('costFailed') });
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    setBusy(true);
    try { await deleteCost(id); setMsg({ tone: 'ok', text: t('costRemoved') }); reload(); }
    catch { setMsg({ tone: 'err', text: t('costFailed') }); }
    finally { setBusy(false); }
  };

  return (
    <Panel title={t('costsTitle')} aside={!open && <Button size="sm" variant="secondary" onClick={() => setOpen(true)}><Plus size={14} aria-hidden="true" /><span className="ml-1">{t('addCost')}</span></Button>}>
      {msg && <p role="status" className={msg.tone === 'ok' ? 'mb-3 text-[12px] text-fg-success' : 'mb-3 text-[12px] text-fg-error'}>{msg.text}</p>}
      {open && (
        <form onSubmit={submit} className="mb-4 grid grid-cols-1 gap-3 rounded-[10px] border border-stroke bg-surface-secondary/50 p-3 sm:grid-cols-2">
          <label className="space-y-1 text-[12px] text-fg-secondary">{t('costDate')}
            <Input type="date" inputSize="sm" value={form.booked_on} onChange={(e) => setForm({ ...form, booked_on: e.target.value })} required />
          </label>
          <label className="space-y-1 text-[12px] text-fg-secondary">{t('costCategory')}
            <Select inputSize="sm" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as CostCategory })}>
              {COST_CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat_${c}` as keyof CockpitStrings)}</option>)}
            </Select>
          </label>
          <label className="space-y-1 text-[12px] text-fg-secondary">{t('costVendor')}
            <Input inputSize="sm" value={form.vendor} maxLength={120} onChange={(e) => setForm({ ...form, vendor: e.target.value })} required />
          </label>
          <label className="space-y-1 text-[12px] text-fg-secondary">{t('costAmount')}
            <Input inputSize="sm" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder={lang === 'de' ? '0,00' : '0.00'} required aria-describedby="cost-amount-read" />
            {form.amount.trim() && <span id="cost-amount-read" className={amount.ok ? 'block text-fg-tertiary' : 'block text-fg-warning'}>{amountText}</span>}
          </label>
          <label className="space-y-1 text-[12px] text-fg-secondary">{t('costRecurrence')}
            <Select inputSize="sm" value={form.recurrence} onChange={(e) => setForm({ ...form, recurrence: e.target.value as Recurrence })}>
              {(['once', 'monthly', 'yearly'] as const).map((r) => <option key={r} value={r}>{t(`rec_${r}`)}</option>)}
            </Select>
          </label>
          <label className="space-y-1 text-[12px] text-fg-secondary">{t('costNote')}
            <Input inputSize="sm" value={form.note} maxLength={500} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>{t('cancel')}</Button>
            <Button type="submit" size="sm" disabled={busy}>{t('save')}</Button>
          </div>
        </form>
      )}
      {d.costs?.some((c) => c.recurrence !== 'once') && <p className="mb-3 text-[12px] leading-relaxed text-fg-tertiary">{t('plannedHint')}</p>}
      {!d.costs ? <Empty>—</Empty> : d.costs.length === 0 ? <Empty>{t('costsEmpty')}</Empty> : (
        <Table density="compact">
          <THead><TR><TH>{t('costDate')}</TH><TH>{t('costVendor')}</TH><TH>{t('costCategory')}</TH><TH numeric>{t('amount')}</TH><TH><span className="sr-only">{t('remove')}</span></TH></TR></THead>
          <TBody>
            {d.costs.map((c) => (
              <TR key={c.id}>
                <TD>{fmtDate(c.booked_on, lang)}</TD>
                <TD>
                  <span className="text-fg">{c.vendor}</span>
                  {c.note && <span className="block text-[11px] text-fg-tertiary">{c.note}</span>}
                </TD>
                <TD>{t(`cat_${c.category}` as keyof CockpitStrings)}{c.recurrence !== 'once' && <span className="text-fg-tertiary"> · {t(`rec_${c.recurrence}`)}</span>}</TD>
                <TD numeric>{fmtMoney(c.amount_cents, lang, c.currency)}</TD>
                <TD className="text-right">
                  <Button size="sm" variant="ghost" aria-label={`${t('remove')}: ${c.vendor}`} disabled={busy} onClick={() => void remove(c.id)}><Trash2 size={14} aria-hidden="true" /></Button>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Panel>
  );
}
