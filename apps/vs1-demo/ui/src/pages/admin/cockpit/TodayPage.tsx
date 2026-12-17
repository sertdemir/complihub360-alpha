import { Link, useParams } from 'react-router-dom';
import { ArrowRight, FileCheck2, FileText, Scale, ReceiptEuro, Briefcase, CalendarClock, Globe2, ServerCrash, Timer } from 'lucide-react';
import type { InboxKind } from '../../../api/adminCockpit';
import { toEur } from '../../../api/adminCockpit';
import { Banner } from '../../../components/ui/Banner';
import { AreaPage, Kpi, Panel, SECTION_TITLE, fmtInt, fmtMoney, relTime } from './kit';
import { useCockpitStrings, type CockpitStrings } from './strings';

// ─── Heute ────────────────────────────────────────────────────────────────────
// Ersetzt Overview und Founder Cockpit (Variante 0b): oben der Eingang — nur
// was eine Entscheidung braucht, mit Weg dorthin —, darunter der Puls.

const ICON: Record<InboxKind, typeof FileText> = {
  applications: FileText, disputes: Scale, invoices_overdue: ReceiptEuro, provider_attention: Briefcase,
  evidence_submitted: FileCheck2, evidence_expiring: CalendarClock, market_requests: Globe2, system_failing: ServerCrash, watchers_silent: Timer,
};
// Kein Alarmrot für Geschäftsvorgänge: Rot nur, wenn etwas technisch ausfällt.
const URGENT = new Set<InboxKind>(['system_failing', 'watchers_silent']);

export function TodayPage() {
  const { t } = useCockpitStrings();
  const { lang: locale = 'en' } = useParams();
  return (
    <AreaPage area="today" title={t('todayTitle')} subtitle={t('todaySub')}>
      {(d, { lang }) => {
        // Monatsumsatz in EUR (Lead-Gebühren in USD, Abos in EUR). Fehlt ein
        // Kurs, steht die Summe ohne diese Währung — und das wird gesagt.
        const eur = toEur(d.pulse.revenueMonth, d.pulse.fx);
        return (
          <div className="space-y-5">
            {d.incomplete && <Banner status="warning" title={t('inboxIncomplete')} />}
            <Panel title={t('inbox')} aside={<span className="text-[12px] text-fg-tertiary">{d.inbox.length}</span>}>
              {d.inbox.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-fg-secondary">{t('inboxEmpty')}</p>
              ) : (
                <ul className="divide-y divide-stroke">
                  {d.inbox.map((it) => {
                    const Icon = ICON[it.kind];
                    return (
                      <li key={it.kind}>
                        <Link to={`/${locale}/admin/${it.to}`} className="group flex items-center gap-3 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus">
                          <span className={URGENT.has(it.kind) ? 'flex h-9 w-9 items-center justify-center rounded-[10px] bg-error-bg text-icon-error' : 'flex h-9 w-9 items-center justify-center rounded-[10px] bg-surface-secondary text-fg-secondary'}>
                            <Icon size={16} aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[14px] font-medium text-fg">{t(`ib_${it.kind}` as keyof CockpitStrings)}</span>
                            {it.detail && <span className="block truncate text-[12px] text-fg-tertiary">{it.detail}</span>}
                          </span>
                          <span className="text-[18px] font-semibold tabular-nums text-fg">{fmtInt(it.count, lang)}</span>
                          <ArrowRight size={16} className="text-fg-tertiary transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <div>
              <h2 className={`mb-3 ${SECTION_TITLE}`}>{t('pulse')}</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi
                  label={t('revenueMonth')}
                  value={eur ? fmtMoney(eur.cents, lang) : '—'}
                  tone={eur?.missing.length ? 'warning' : 'neutral'}
                  sub={eur?.missing.length ? t('fxMissing', { list: eur.missing.join(', ') }) : t('thisMonth')}
                />
                <Kpi label={t('leads7')} value={fmtInt(d.pulse.leads7, lang)} sub={t('last7')} />
                <Kpi label={t('demand7')} value={fmtInt(d.pulse.sessions7, lang)} sub={t('last7')} />
                <Kpi
                  label={t('system')}
                  tone={d.pulse.system.ok === false ? 'error' : 'neutral'}
                  value={d.pulse.system.ok === null ? '—' : `${d.pulse.system.checked - d.pulse.system.failing.length}/${d.pulse.system.checked}`}
                  sub={d.pulse.system.ok === null
                    ? t('systemUnknown')
                    : `${d.pulse.system.ok ? t('systemOk') : t('systemFailing', { list: d.pulse.system.failing.join(', ') })} · ${relTime(d.pulse.system.checkedAt, t)}`}
                />
              </div>
            </div>
          </div>
        );
      }}
    </AreaPage>
  );
}
