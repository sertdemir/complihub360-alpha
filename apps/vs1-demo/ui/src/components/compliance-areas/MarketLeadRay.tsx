import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { EASE_OUT } from '../home/HeroMotion';
import { obligationLabel } from '../../lib/obligationText';
import type { MarketObligation, MarketProfile } from '../../lib/marketProfiles';

// ─── /markets/:code · Hero "Vorlauf als Strahl" (Abnahme 2026-12-24) ─────────
// Canvas "Marketing-Heroes" → artboard MarktC → Figma 0tJtkBs5hsgswwBi9m1slJ,
// page "Entwurf · Bereichsseite + Marktseite · Hero", screen 4683:432.
//
// From desktop-m up the market's duties with a lead time stand on a ray that
// runs into the room, shortest lead time in front, at most five. The Schweif
// travels from the origin to the front mark and rests there.
//
// The figure is the duty's LEAD TIME as the engine states it (dueDays). It is
// not a countdown to a calendar date, so the labels say "days lead time" and
// nothing here claims a date. The marks are placed by rank, not to scale:
// two duties with the same lead time must not sit on top of each other.
// prefers-reduced-motion: the finished drawing at once, the Schweif at rest.

const W = 460;
const H = 370;
const ORIGIN: [number, number] = [24, 338];
const RAY_END: [number, number] = [360, 164];
// position on the ray, stem length (negative = label below the ray), type sizes
const SLOTS = [
  { x: 144, y: 276, stem: 90, days: 17, label: 12, right: true },
  { x: 208, y: 243, stem: -40, days: 15, label: 11.5, right: false },
  { x: 251, y: 220, stem: 60, days: 14, label: 11, right: false },
  { x: 281, y: 205, stem: -28, days: 13, label: 11, right: false },
  { x: 306, y: 191, stem: 120, days: 12, label: 10.5, right: false },
];

const START_MS = 500;
const RAY_MS = 700;
const MARK_GAP_MS = 260;
const MARK_MS = 450;
const TRAVEL_MS = 1400;
const LOOP_MS = 7000;
const TAIL_STEPS = 16;
const TAIL_W = 8;
const GOLD = 'rgb(var(--color-bg-accent))';

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

/** The duties that carry a lead time, shortest first, at most five. */
export function leadMarks(profile: MarketProfile): MarketObligation[] {
  return profile.obligations
    .filter((o) => o.dueDays != null)
    .map((o, i) => ({ o, i }))
    .sort((a, b) => (a.o.dueDays as number) - (b.o.dueDays as number) || a.i - b.i)
    .slice(0, SLOTS.length)
    .map(({ o }) => o);
}

export function MarketLeadRay({ profile }: { profile: MarketProfile }) {
  const { t } = useTranslation('common');
  const reduced = useReducedMotion() ?? false;
  const marks = leadMarks(profile);
  const cometStart = START_MS + RAY_MS + marks.length * MARK_GAP_MS + 300;
  const settled = cometStart + TRAVEL_MS;

  const [ms, setMs] = useState(reduced ? settled : 0);
  useEffect(() => {
    if (reduced) {
      setMs(settled);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      setMs(now - t0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, settled, profile.code]);

  if (marks.length < 2) return null;

  const rayP = easeOut(clamp01((ms - START_MS) / RAY_MS));
  const rayLen = Math.hypot(RAY_END[0] - ORIGIN[0], RAY_END[1] - ORIGIN[1]);
  const front = SLOTS[0];
  const dist = Math.hypot(front.x - ORIGIN[0], front.y - ORIGIN[1]);
  const ux = (front.x - ORIGIN[0]) / dist;
  const uy = (front.y - ORIGIN[1]) / dist;

  // The Schweif: travels once, rests, and sets out again every LOOP_MS.
  const cyc = reduced ? TRAVEL_MS : ms < cometStart ? -1 : (ms - cometStart) % LOOP_MS;
  const travel = clamp01(cyc / TRAVEL_MS);
  const along = easeInOut(travel) * dist;
  const speed = Math.sin(Math.PI * travel);
  const tail = Math.min(along + 6, 22 + 96 * speed);
  const cometOpacity =
    cyc < 0 ? 0 : reduced ? 1 : Math.min(clamp01(cyc / 200), clamp01((LOOP_MS - cyc) / 600));
  const quads = [];
  for (let i = 0; i < TAIL_STEPS; i++) {
    const f0 = i / TAIL_STEPS;
    const f1 = (i + 1) / TAIL_STEPS;
    const a0 = along - tail * f0;
    const a1 = along - tail * f1;
    const w0 = (TAIL_W / 2) * Math.pow(1 - f0, 1.7);
    const w1 = (TAIL_W / 2) * Math.pow(1 - f1, 1.7);
    const p = (a: number, w: number) =>
      `${(ORIGIN[0] + ux * a - uy * w).toFixed(1)},${(ORIGIN[1] + uy * a + ux * w).toFixed(1)}`;
    quads.push(
      <polygon
        key={i}
        points={`${p(a0, w0)} ${p(a1, w1)} ${p(a1, -w1)} ${p(a0, -w0)}`}
        fill={GOLD}
        opacity={Math.pow(1 - f0, 1.5) * 0.95}
      />,
    );
  }
  const hx = ORIGIN[0] + ux * along;
  const hy = ORIGIN[1] + uy * along;

  return (
    <div className="hidden w-[460px] shrink-0 text-fg desktop-m:block">
      <motion.p
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: reduced ? 0 : 0.2, duration: reduced ? 0 : 0.5, ease: EASE_OUT }}
        className="text-body-3xs font-bold uppercase tracking-[0.14em] text-fg-tertiary"
      >
        {t('markets.country.hero.leadTitle', 'Lead times of the duties, shortest first')}
      </motion.p>

      <div aria-hidden className="relative mt-2" style={{ width: W, height: H }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full overflow-visible" fill="none">
          <g stroke="currentColor" strokeWidth={1} opacity={0.13 * rayP}>
            <line x1={110} y1={338} x2={372} y2={158} />
            <line x1={24} y1={290} x2={350} y2={150} />
          </g>
          <line
            x1={ORIGIN[0]}
            y1={ORIGIN[1]}
            x2={RAY_END[0]}
            y2={RAY_END[1]}
            stroke="currentColor"
            strokeOpacity={0.5}
            strokeWidth={1}
            strokeDasharray={rayLen}
            strokeDashoffset={rayLen * (1 - rayP)}
          />
          <line
            x1={ORIGIN[0] - 5}
            y1={ORIGIN[1] - 9}
            x2={ORIGIN[0] + 5}
            y2={ORIGIN[1] + 9}
            stroke="currentColor"
            strokeOpacity={0.5 * rayP}
            strokeWidth={1}
          />
          {marks.map((o, i) => {
            const s = SLOTS[i];
            const p = easeOut(clamp01((ms - START_MS - RAY_MS * 0.5 - i * MARK_GAP_MS) / MARK_MS));
            return (
              <g key={o.subdomainId} opacity={clamp01(p * 3)}>
                <line x1={s.x} y1={s.y} x2={s.x} y2={s.y - s.stem * p} stroke="currentColor" strokeOpacity={0.45} strokeWidth={1} />
                <circle
                  cx={s.x}
                  cy={s.y}
                  r={i === 0 ? 5 : 4 - i * 0.4}
                  fill="rgb(var(--color-bg-surface))"
                  stroke={i === 0 ? GOLD : 'currentColor'}
                  strokeOpacity={i === 0 ? 1 : 0.8}
                  strokeWidth={i === 0 ? 2 : 1.5}
                />
              </g>
            );
          })}
          <g opacity={cometOpacity}>
            {quads}
            <circle cx={hx} cy={hy} r={9} fill={GOLD} opacity={0.22} />
            <circle cx={hx} cy={hy} r={4.5} fill={GOLD} />
          </g>
        </svg>

        {marks.map((o, i) => {
          const s = SLOTS[i];
          const p = clamp01((ms - START_MS - RAY_MS * 0.5 - i * MARK_GAP_MS - MARK_MS * 0.5) / MARK_MS);
          const up = s.stem > 0;
          return (
            <div
              key={o.subdomainId}
              className={`absolute max-w-[190px] leading-tight ${s.right ? 'text-right' : ''}`}
              style={{
                opacity: p * (1 - i * 0.05),
                transform: `translateY(${(1 - p) * (up ? 6 : -6)}px)`,
                ...(s.right ? { right: W - s.x - 6 } : { left: up ? s.x : s.x + 6 }),
                ...(up ? { bottom: H - (s.y - s.stem) + 4 } : { top: s.y - s.stem + 4 }),
              }}
            >
              <span className="block font-bold tabular-nums text-fg" style={{ fontSize: s.days }}>
                {t('markets.country.leadDays', '{{count}} days lead time', { count: o.dueDays as number })}
              </span>
              <span className="mt-0.5 block text-fg-secondary" style={{ fontSize: s.label }}>
                {obligationLabel(t, o.subdomainId, o.label)}
              </span>
            </div>
          );
        })}
      </div>

      <ul className="sr-only">
        {marks.map((o) => (
          <li key={o.subdomainId}>
            {obligationLabel(t, o.subdomainId, o.label)}:{' '}
            {t('markets.country.leadDays', '{{count}} days lead time', { count: o.dueDays as number })}
          </li>
        ))}
      </ul>
    </div>
  );
}
