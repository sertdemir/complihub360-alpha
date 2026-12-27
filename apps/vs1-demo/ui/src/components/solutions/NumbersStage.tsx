import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useInViewOnce } from '../../lib/useInViewOnce';

// ─── NumbersStage · "Eine Zahl tritt ins Licht" ──────────────────────────────
// Canvas "Über Sie · Zahlen" · Variante B (user choice 2026-12-27): the four
// figures no longer stand side by side in a ruled row. One stands large in
// front, the others wait blurred behind it, and they take turns. The list on
// the left names all four at any moment, so nothing is ever hidden behind the
// motion — the stage only decides which one is in focus.
//
// The numbers are promises and measured shares, not forecasts, and they are
// shown as they are: no counting up, no growing bars.
//
// The stage exists from 1024px and with motion allowed. Below that, and with
// reduced motion, the four figures stand as a plain grid.

export interface NumberItem {
  value: string;
  label: string;
}

const DWELL_MS = 3500;

/** Where figure `i` stands while `active` is in front: 0 front, 1…n-1 behind. */
export function depthSlot(i: number, active: number, count: number): number {
  return (((i - active) % count) + count) % count;
}

const SLOT = [
  { x: 0, y: 0, z: 0, opacity: 1, blur: 0 },
  { x: 380, y: -46, z: -300, opacity: 0.4, blur: 2.5 },
  { x: 500, y: 70, z: -520, opacity: 0.24, blur: 4 },
  { x: 400, y: 150, z: -420, opacity: 0.3, blur: 3.5 },
];

export function NumbersStage({ items, note }: { items: NumberItem[]; note?: string }) {
  const reduced = useReducedMotion() ?? false;
  const [ref, inView] = useInViewOnce<HTMLDivElement>('-100px');
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (reduced || !inView || held) return;
    const id = window.setInterval(() => setActive((a) => (a + 1) % items.length), DWELL_MS);
    return () => window.clearInterval(id);
  }, [reduced, inView, held, items.length]);

  const grid = (
    <div
      className={`mt-8 grid grid-cols-2 gap-x-6 gap-y-7 tablet:grid-cols-4 ${reduced ? '' : 'desktop-s:hidden'}`}
    >
      {items.map((s) => (
        <div key={s.label} className="min-w-0 border-l-2 border-brand-accent/60 pl-4">
          <p className="font-ui text-[2rem] font-bold leading-none tabular-nums text-fg">{s.value}</p>
          <p className="mt-2 text-body-xs leading-snug text-fg-tertiary">{s.label}</p>
        </div>
      ))}
    </div>
  );

  return (
    <div ref={ref}>
      {grid}
      {!reduced && (
        <div
          className="mt-6 hidden items-center gap-10 desktop-s:flex"
          onMouseEnter={() => setHeld(true)}
          onMouseLeave={() => setHeld(false)}
        >
          <ul className="w-[340px] shrink-0">
            {items.map((s, i) => (
              <li key={s.label}>
                <button
                  type="button"
                  onClick={() => {
                    setHeld(true);
                    setActive(i);
                  }}
                  aria-pressed={active === i}
                  className={`group flex w-full items-baseline gap-4 py-2.5 text-left transition-colors ${
                    active === i ? 'text-fg' : 'text-fg-tertiary hover:text-fg-secondary'
                  }`}
                >
                  <span className="w-[4.25rem] shrink-0 font-ui text-body-md font-bold tabular-nums">{s.value}</span>
                  <span className="relative pb-1 text-body-sm leading-snug">
                    {s.label}
                    <span
                      aria-hidden
                      className={`absolute inset-x-0 bottom-0 h-0.5 origin-left bg-brand-accent transition-transform duration-500 ${
                        active === i ? 'scale-x-100' : 'scale-x-0'
                      }`}
                    />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div
            aria-hidden
            data-testid="numbers-stage"
            className="relative h-[250px] min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,#000_78%,transparent)]"
            style={{ perspective: '1000px', perspectiveOrigin: '30% 55%' }}
          >
            <div className="absolute bottom-4 left-0 h-[70px] w-[420px] rounded-[50%] bg-gradient-stage opacity-90" />
            {items.map((s, i) => {
              const slot = SLOT[depthSlot(i, active, items.length) % SLOT.length];
              return (
                <motion.div
                  key={s.label}
                  className="absolute left-6 top-9"
                  initial={false}
                  animate={{
                    x: slot.x,
                    y: slot.y,
                    z: slot.z,
                    opacity: slot.opacity,
                    filter: `blur(${slot.blur}px)`,
                  }}
                  transition={{ duration: 0.9, ease: [0.65, 0, 0.35, 1] }}
                >
                  <p className="whitespace-nowrap font-ui text-[6.5rem] font-bold leading-none tabular-nums tracking-tight text-fg">
                    {s.value}
                  </p>
                  {/* Only the figure in focus carries its label: four labels at
                      four depths were clutter, and the list names them all. */}
                  <p
                    className={`mt-3 max-w-[300px] text-body font-semibold leading-snug text-fg-secondary transition-opacity duration-500 ${
                      slot === SLOT[0] ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    {s.label}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
      {note && <p className="mt-6 text-body-xs text-fg-tertiary">{note}</p>}
    </div>
  );
}
