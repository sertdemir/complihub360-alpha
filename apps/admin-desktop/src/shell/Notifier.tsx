import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchArea, type TodayArea } from '@ui/api/adminCockpit';
import { Button } from '@ui/components/ui/Button';
import { useCockpitStrings, type CockpitStrings } from '@ui/pages/admin/cockpit/strings';
import { currentEnv } from '../env';
import { notify, setBadge } from '../native';
import { countsOf, newItems, type Counts } from '../news';
import { useAppStrings } from '../strings';
import { pathOf } from './controls';

const KEY = `c360-desktop-seen-${currentEnv.key}`;
const EVERY_MS = 60_000;
const readSeen = (): Counts | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Counts | null; } catch { return null; } };

/** Fragt den Eingang jede Minute ab, meldet Neues und hält die Zahl am Symbol aktuell. */
export function Notifier() {
  const { t, lang } = useCockpitStrings();
  const { a } = useAppStrings();
  const navigate = useNavigate();
  const [banner, setBanner] = useState<TodayArea['inbox']>([]);
  const labels = useRef(t);
  labels.current = t;

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      let d: TodayArea;
      // Nicht erreichbar: nichts melden und den letzten Stand behalten. Die
      // Seiten selbst sagen, dass die Daten fehlen.
      try { d = (await fetchArea('today')).data; } catch { return; }
      if (stop) return;
      const fresh = newItems(readSeen(), d);
      // Unvollständiger Eingang: eine fehlende Quelle sähe beim nächsten Mal wie "neu" aus.
      if (!d.incomplete) localStorage.setItem(KEY, JSON.stringify(countsOf(d)));
      void setBadge(d.inbox.length);
      if (!fresh.length) return;
      setBanner(fresh);
      if (!document.hasFocus()) for (const i of fresh) void notify(`${labels.current(`ib_${i.kind}` as keyof CockpitStrings)} · ${currentEnv.label}`, i.detail ?? String(i.count));
    };
    void tick();
    const h = setInterval(() => void tick(), EVERY_MS);
    return () => { stop = true; clearInterval(h); };
  }, []);

  if (!banner.length) return null;
  return (
    <div role="status" className="fixed right-5 top-16 z-[90] w-[380px] space-y-3">
      {banner.map((i) => {
        const dismiss = () => setBanner((b) => b.filter((x) => x.kind !== i.kind));
        return (
          <div key={i.kind} className="holo-glass p-4">
            <p className="flex justify-between gap-3 text-[13px] font-semibold text-fg"><span>{t(`ib_${i.kind}` as keyof CockpitStrings)} · {currentEnv.label}</span><span className="text-[11px] font-normal text-fg-tertiary">{a('now')}</span></p>
            <p className="mt-1 text-[12px] text-fg-secondary">{i.detail ?? i.count}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => { dismiss(); navigate(pathOf(lang, i.to)); }}>{a('open')}</Button>
              <Button size="sm" variant="secondary" onClick={dismiss}>{a('later')}</Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
