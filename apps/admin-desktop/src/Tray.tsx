import { useCallback, useEffect, useState } from 'react';
import { fetchArea, toEur, type TodayArea } from '@ui/api/adminCockpit';
import { Button } from '@ui/components/ui/Button';
import { useAuthStore } from '@ui/store/useAuthStore';
import { fmtInt, fmtMoney } from '@ui/pages/admin/cockpit/kit';
import { useCockpitStrings, type CockpitStrings } from '@ui/pages/admin/cockpit/strings';
import { ENVS, ENV_KEYS, currentEnv, isConfigured } from './env';
import { nextStep } from './news';
import { onNative, openCockpit } from './native';
import { pathOf, switchEnv } from './shell/controls';
import { Seg } from './shell/Seg';
import { SiteLinks } from './shell/SiteLinks';
import { useAppStrings } from './strings';

/** Fenster unter dem Menüleisten-Symbol (Wahl 11): nächster Schritt, Kennzahlen, Inbox. */
export function Tray() {
  const { t, lang } = useCockpitStrings();
  const { a } = useAppStrings();
  const { loading, role } = useAuthStore();
  const [data, setData] = useState<{ d: TodayArea; at: Date } | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    fetchArea('today').then((r) => { setData({ d: r.data, at: new Date() }); setFailed(false); }).catch(() => { setData(null); setFailed(true); });
  }, []);
  const signedIn = role === 'admin';
  useEffect(() => {
    if (!signedIn) return;
    load();
    return onNative('tray-opened', load);
  }, [signedIn, load]);
  // Die Sitzung entsteht im Hauptfenster. Beim Öffnen neu nachsehen.
  useEffect(() => (signedIn || loading ? undefined : onNative('tray-opened', () => window.location.reload())), [signedIn, loading]);

  const go = (to: string) => void openCockpit(pathOf(lang, to));
  const label = (k: string) => t(`ib_${k}` as keyof CockpitStrings);
  const d = data?.d;
  const next = d ? nextStep(d) : null;
  const eur = d ? toEur(d.pulse.revenueMonth, d.pulse.fx) : null;
  const sys = d?.pulse.system;
  const kpis: Array<[string, string]> = d ? [
    // Fehlt ein Kurs, ist die Summe unvollständig: dann keine Zahl statt einer zu kleinen.
    [t('revenueMonth'), eur && !eur.missing.length ? fmtMoney(eur.cents, lang) : '—'], [t('leads7'), fmtInt(d.pulse.leads7, lang)],
    [a('inbox'), fmtInt(d.inbox.length, lang)], [t('system'), !sys || sys.ok === null ? '—' : `${sys.checked - sys.failing.length}/${sys.checked}`],
  ] : [];

  return (
    <div className="holo-glass holo-tray">
      <div className="flex items-center justify-between gap-3 border-b border-stroke pb-3">
        <span className="text-[14px] font-semibold text-fg">CompliHub360</span>
        <Seg label={a('env')} value={currentEnv.key} onChange={(k) => void switchEnv(k, 'tray')} options={ENV_KEYS.map((k) => ({ key: k, label: ENVS[k].label, disabled: !isConfigured(k), title: isConfigured(k) ? undefined : a('notSetUp') }))} />
      </div>
      {!signedIn && !loading ? <p className="py-6 text-[13px] text-fg-secondary">{a('trayLogin')}</p>
        : failed ? <p role="alert" className="py-6 text-[13px] text-fg-warning">{a('trayFailed')}</p>
          : !d ? <p className="py-6 text-[13px] text-fg-tertiary">{t('loading')}</p> : (
            <>
              <section className="py-4">
                <p className="holo-label">{a('next')}</p>
                {next ? (
                  <>
                    <p className="mt-1.5 text-[15px] font-semibold text-fg">{label(next.kind)}</p>
                    <p className="mt-0.5 text-[12px] text-fg-tertiary">{next.detail ?? next.count}</p>
                    <Button size="sm" className="mt-3" onClick={() => go(next.to)}>{a('open')}</Button>
                  </>
                ) : <p className="mt-1.5 text-[15px] font-semibold text-fg">{a('allClear')}</p>}
              </section>
              <dl className="grid grid-cols-2 gap-y-3 border-y border-stroke py-4">
                {kpis.map(([k, v], i) => <div key={k} className={i % 2 ? 'border-l border-dashed border-stroke pl-4' : ''}><dt className="holo-label">{k}</dt><dd className="holo-num mt-1 text-[20px]">{v}</dd></div>)}
              </dl>
              {d.incomplete && <p className="pt-3 text-[12px] text-fg-warning">{t('inboxIncomplete')}</p>}
              <ul className="divide-y divide-stroke-subtle py-1">
                {d.inbox.slice(0, 5).map((i) => (
                  <li key={i.kind}><button type="button" onClick={() => go(i.to)} className="flex w-full items-center justify-between py-2.5 text-left text-[13px] text-fg hover:text-fg-brand"><span>{label(i.kind)}</span><span className="holo-count">{i.count}</span></button></li>
                ))}
              </ul>
            </>
          )}
      <SiteLinks className="border-t border-stroke py-3" />
      <div className="flex items-center justify-between border-t border-stroke pt-3 text-[11px] text-fg-tertiary">
        <span>{data ? a('updated', { time: data.at.toLocaleTimeString(lang === 'de' ? 'de-DE' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) }) : ''}</span>
        <Button size="sm" variant="secondary" onClick={() => go('')}>{a('openCockpit')}</Button>
      </div>
    </div>
  );
}
