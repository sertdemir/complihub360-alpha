import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { runReadinessCheck } from '@ui/api/adminCockpit';
import { useFocusTrap } from '@ui/hooks/useFocusTrap';
import { useCockpitStrings } from '@ui/pages/admin/cockpit/strings';
import { cn } from '@ui/lib/utils';
import { LOOKS, useLook } from '../appearance';
import { ENVS, ENV_KEYS, SITES, currentEnv, isConfigured } from '../env';
import { openInBrowser } from '../native';
import { useAppStrings } from '../strings';
import { NAV_ITEMS, pathOf, signOut, switchEnv, usePalette } from './controls';

interface Command { id: string; label: string; meta: string; run: () => void }

/** Treffer am Wortanfang vor Treffern mitten im Wort. */
export function rank(list: Command[], q: string): Command[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return list;
  const score = (c: Command) => { const l = c.label.toLowerCase(); return l.startsWith(needle) ? 0 : l.includes(` ${needle}`) ? 1 : l.includes(needle) ? 2 : 9; };
  return list.map((c) => [score(c), c] as const).filter(([s]) => s < 9).sort((x, y) => x[0] - y[0]).map(([, c]) => c);
}

export function Palette() {
  const { open, setOpen } = usePalette();
  return open ? <Body close={() => setOpen(false)} /> : null;
}

function Body({ close }: { close: () => void }) {
  const { t, lang } = useCockpitStrings();
  const { a } = useAppStrings();
  const navigate = useNavigate();
  const { setLook } = useLook();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const ref = useFocusTrap<HTMLDivElement>(true);

  const all = useMemo<Command[]>(() => [
    ...NAV_ITEMS.map((it, i) => ({ id: `nav-${it.to}`, label: t(it.label), meta: i < 9 ? `⌘${i + 1}` : a('area'), run: () => navigate(pathOf(lang, it.to)) })),
    // Nach der Prüfung neu laden, damit System den frischen Stand zeigt. Schlägt
    // sie fehl, führt der Weg trotzdem dorthin: die Seite zeigt den letzten Stand.
    { id: 'check', label: a('checkNow'), meta: a('actions'), run: () => { void runReadinessCheck().catch(() => undefined).then(() => navigate(pathOf(lang, 'system'), { state: { checked: Date.now() } })); } },
    ...LOOKS.map((l) => ({ id: `look-${l}`, label: a('lookTo', { v: a(l) }), meta: a('look'), run: () => setLook(l) })),
    ...ENV_KEYS.filter((k) => k !== currentEnv.key && isConfigured(k)).map((k) => ({ id: `env-${k}`, label: a('envTo', { v: ENVS[k].label }), meta: a('env'), run: () => void switchEnv(k) })),
    ...ENV_KEYS.map((k) => ({ id: `site-${k}`, label: a('siteTo', { v: ENVS[k].label }), meta: a('browser'), run: () => openInBrowser(SITES[k]) })),
    { id: 'reload', label: a('reload'), meta: '⌘R', run: () => window.location.reload() },
    { id: 'out', label: a('signOut'), meta: a('actions'), run: () => void signOut(navigate, lang) },
  ], [a, t, lang, navigate, setLook]);
  const hits = rank(all, q);
  useEffect(() => { setAt(0); }, [q]);
  useEffect(() => { document.getElementById(`cmd-${hits[at]?.id}`)?.scrollIntoView({ block: 'nearest' }); });
  const run = (c?: Command) => { if (c) { close(); c.run(); } };

  return (
    <div className="holo-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={a('commands')} tabIndex={-1} className="holo-glass mt-[12vh] w-[640px] max-w-[92vw] self-start overflow-hidden"
        onKeyDown={(e) => {
          if (e.key === 'Escape') close();
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(i + 1, hits.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(i - 1, 0)); }
          if (e.key === 'Enter') { e.preventDefault(); run(hits[at]); }
        }}>
        <label className="flex items-center gap-3 border-b border-stroke px-4 py-3.5">
          <Search size={16} className="text-fg-tertiary" aria-hidden="true" />
          <input autoFocus role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-activedescendant={hits[at] ? `cmd-${hits[at].id}` : undefined} aria-label={a('typeHere')} placeholder={a('typeHere')} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 border-0 bg-transparent text-[17px] text-fg outline-none placeholder:text-fg-tertiary" />
          <kbd className="text-[11px] text-fg-tertiary">esc</kbd>
        </label>
        <ul id="cmd-list" role="listbox" aria-label={a('commands')} className="max-h-[46vh] overflow-y-auto p-2">
          {hits.map((c, i) => (
            <li key={c.id} id={`cmd-${c.id}`} role="option" aria-selected={i === at} onMouseMove={() => setAt(i)} onClick={() => run(c)} className={cn('flex cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-[13px] text-fg', i === at && 'bg-surface-tertiary')}>
              <span>{c.label}</span><span className="text-[11px] text-fg-tertiary">{i === at ? '↵' : c.meta}</span>
            </li>
          ))}
          {hits.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-fg-tertiary">{a('noHit')}</li>}
        </ul>
      </div>
    </div>
  );
}
