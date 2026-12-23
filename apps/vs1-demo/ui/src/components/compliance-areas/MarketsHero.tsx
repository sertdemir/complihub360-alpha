import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { Container } from '../ui/Container';
import { SectionEyebrow } from '../providers/SectionHeading';
import { EASE_OUT, HeroRise, HeroTitle } from '../home/HeroMotion';
import { COUNTRY_OPTIONS } from './types';

// ─── /markets · Hero "Liste, die sich schreibt" (Abnahme 2026-12-21) ─────────
// Canvas "Marketing-Heroes · Über Sie, Märkte, Vertrauen" → artboard MaerkteC →
// Figma 0tJtkBs5hsgswwBi9m1slJ, page "Entwurf · Märkte · Hero", screen 4634:491.
//
// The sister of the pricing receipt: the markets write themselves once, one
// row each with its number of duties, then the total with the gold stroke.
// No loop. Every figure comes from listMarkets() — a ninth market adds a row
// and moves the total without anyone touching this file. The card holds its
// full height from the first frame, so nothing below it jumps.
// prefers-reduced-motion: the finished list at once.
//
// Desktop (request 2026-12-21): no card. The same figures stand as a technical
// drawing straight on the gradient — upright bars on a floor grid that runs
// into the room, labels beneath each bar. The list card stays for everything
// below desktop-m.

const STEP_MS = 350;
const START_MS = 700;

const FLAG_BY_CODE = new Map(COUNTRY_OPTIONS.map((o) => [o.code as string, o.flag]));

interface Market {
  code: string;
  obligationCount: number;
}

export function MarketsHero({ markets }: { markets: Market[] }) {
  const { t } = useTranslation('common');
  const reduced = useReducedMotion() ?? false;
  const steps = markets.length + 1;
  const total = markets.reduce((sum, m) => sum + m.obligationCount, 0);
  const max = Math.max(1, ...markets.map((m) => m.obligationCount));

  const [step, setStep] = useState(reduced ? steps : 0);
  useEffect(() => {
    if (reduced) {
      setStep(steps);
      return;
    }
    if (step >= steps) return;
    const id = window.setTimeout(() => setStep((s) => s + 1), step === 0 ? START_MS : STEP_MS);
    return () => window.clearTimeout(id);
  }, [step, steps, reduced]);

  const row = (on: boolean) => ({
    initial: false as const,
    animate: { opacity: on ? 1 : 0, y: on || reduced ? 0 : 10 },
    transition: { duration: reduced ? 0 : 0.4, ease: EASE_OUT },
  });

  return (
    <section className="flex flex-col justify-center overflow-hidden bg-gradient-stage pb-24 pt-32 lg:min-h-[38.3125rem] lg:pb-28 lg:pt-40">
      <Container size="xl">
        <div className="flex flex-col gap-14 desktop-s:flex-row desktop-s:items-center desktop-s:gap-[4.75rem]">
          <div className="min-w-0 flex-1">
            <HeroRise>
              <SectionEyebrow tone="brand">{t('markets.index.eyebrow')}</SectionEyebrow>
            </HeroRise>
            <h1 className="mt-3.5 font-title text-[2.25rem] leading-[1.12] tracking-tight text-balance text-fg lg:text-[3.25rem]">
              <HeroTitle
                pre={t('markets.index.title.pre')}
                gold={t('markets.index.title.gold')}
                post={t('markets.index.title.post')}
              />
            </h1>
            <HeroRise delay={0.45}>
              <p className="mt-4 max-w-[540px] text-body-lg leading-relaxed text-fg-secondary">
                {t('markets.index.lead')}
              </p>
            </HeroRise>
          </div>

          <MarketsDrawing markets={markets} total={total} max={max} reduced={reduced} />

          <motion.div
            className="w-full shrink-0 desktop-s:w-[420px] desktop-m:hidden"
            initial={reduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.6, ease: EASE_OUT }}
          >
            <div className="relative overflow-hidden rounded-xl bg-surface shadow-[0_40px_90px_-30px_rgba(2,22,17,0.4)] dark:bg-surface-secondary">
              <p className="border-b border-stroke-subtle px-5 py-4 text-body-3xs font-bold uppercase tracking-[0.14em] text-fg-tertiary">
                {t('markets.index.hero.listTitle', 'Duties per market')}
              </p>
              <ul className="px-5 pt-1.5">
                {markets.map((m, i) => {
                  const on = step >= i + 1;
                  return (
                    <motion.li
                      key={m.code}
                      {...row(on)}
                      className="flex items-center gap-3 border-b border-stroke-subtle py-2.5"
                    >
                      <span aria-hidden className="w-5 shrink-0 text-center text-[1rem] leading-none">
                        {FLAG_BY_CODE.get(m.code)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-body-2xs text-fg-secondary">
                        {t(`markets.countries.${m.code}`)}
                      </span>
                      <span
                        aria-hidden
                        className="hidden h-1 w-[120px] shrink-0 overflow-hidden rounded-full bg-surface-secondary tablet:block dark:bg-white/10"
                      >
                        <motion.span
                          className="block h-full origin-left rounded-full bg-action"
                          style={{ width: `${(m.obligationCount / max) * 100}%` }}
                          initial={false}
                          animate={{ scaleX: on ? 1 : 0 }}
                          transition={{ duration: reduced ? 0 : 0.5, ease: [0.65, 0, 0.35, 1] }}
                        />
                      </span>
                      <span className="w-6 shrink-0 text-right text-body-2xs font-bold tabular-nums text-fg">
                        {m.obligationCount}
                      </span>
                    </motion.li>
                  );
                })}
              </ul>
              <motion.div {...row(step >= steps)} className="flex items-baseline justify-between gap-4 px-5 pb-6 pt-4">
                <span className="text-body-sm font-bold text-fg">
                  {t('markets.index.kpi.duties', 'Duties with a legal basis')}
                </span>
                <span className="relative font-ui text-[2.5rem] font-semibold leading-none tabular-nums text-fg">
                  {total}
                  <motion.span
                    aria-hidden
                    className="absolute -bottom-2 left-0 h-[3px] w-full origin-left rounded-full bg-brand-accent"
                    initial={false}
                    animate={{ scaleX: step >= steps ? 1 : 0 }}
                    transition={{ delay: reduced ? 0 : 0.2, duration: reduced ? 0 : 0.7, ease: [0.65, 0, 0.35, 1] }}
                  />
                </span>
              </motion.div>
              {!reduced && (
                <motion.span
                  aria-hidden
                  className="absolute bottom-0 left-0 h-[3px] w-full origin-left bg-brand-accent"
                  initial={false}
                  animate={{ scaleX: Math.min(step, steps) / steps, opacity: step >= steps ? 0 : 1 }}
                  transition={{ duration: 0.4, ease: 'linear' }}
                />
              )}
            </div>
          </motion.div>
        </div>
      </Container>
    </section>
  );
}

// ─── Desktop: bars in the room ───────────────────────────────────────────────
// One-point perspective, computed, not drawn by hand: every corner goes through
// project(), so a ninth market just continues the row into the depth.

const F = 900; // focal length
const CAM_X = -400;
const CAM_H = 330;
const HORIZON = 64;
const ORIGIN_X = -366;
const BAR = 46; // footprint
const STEP_X = 100;
const STEP_Z = 34;
const MAX_H = 236;
const GROW_MS = 700;
const GAP_MS = 220;

function project(x: number, y: number, z: number): [number, number] {
  const s = F / (F + z);
  return [ORIGIN_X + (x - CAM_X) * s, HORIZON + (CAM_H - y) * s];
}
const pts = (...c: [number, number, number][]) =>
  c.map((p) => project(...p).map((n) => n.toFixed(1)).join(',')).join(' ');
const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function MarketsDrawing({
  markets,
  total,
  max,
  reduced,
}: {
  markets: Market[];
  total: number;
  max: number;
  reduced: boolean;
}) {
  const { t } = useTranslation('common');
  const end = START_MS + markets.length * GAP_MS + GROW_MS;
  const [ms, setMs] = useState(reduced ? end : 0);
  useEffect(() => {
    if (reduced) {
      setMs(end);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const e = now - t0;
      setMs(Math.min(e, end));
      if (e < end) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, end]);

  const done = ms >= end;
  const span = (markets.length - 1) * STEP_X + BAR;
  const depth = (markets.length - 1) * STEP_Z + BAR;
  const action = 'rgb(var(--color-bg-action))';
  const ticks = [0.25, 0.5, 0.75, 1];

  const gridX: string[] = [];
  for (let z = -STEP_Z; z <= depth + STEP_Z * 3; z += STEP_Z) gridX.push(pts([-140, 0, z], [span + 260, 0, z]));
  const gridZ: string[] = [];
  for (let x = -138; x <= span + 260; x += STEP_X) gridZ.push(pts([x, 0, -STEP_Z], [x, 0, depth + STEP_Z * 3]));

  return (
    <div className="hidden w-[560px] shrink-0 text-fg desktop-m:block">
      <svg viewBox="0 0 580 440" className="block w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id="markets-floor-fade" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.14" stopColor="#fff" />
            <stop offset="0.8" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id="markets-floor-mask">
            <rect x="-40" y="0" width="660" height="440" fill="url(#markets-floor-fade)" />
          </mask>
        </defs>

        <motion.g
          mask="url(#markets-floor-mask)"
          stroke="currentColor"
          strokeWidth={0.75}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 0.16 }}
          transition={{ delay: 0.3, duration: 0.8 }}
        >
          {gridX.map((p) => (
            <polyline key={`x${p}`} points={p} fill="none" />
          ))}
          {gridZ.map((p) => (
            <polyline key={`z${p}`} points={p} fill="none" />
          ))}
        </motion.g>

        {/* scale at the front left edge, as on a drawing */}
        <motion.g
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5, duration: 0.6 }}
        >
          <polyline points={pts([-34, 0, 0], [-34, MAX_H, 0])} stroke="currentColor" strokeWidth={1} strokeOpacity={0.45} fill="none" />
          {[0, ...ticks].map((f) => {
            const [x, y] = project(-34, MAX_H * f, 0);
            return (
              <g key={f}>
                <line x1={x - 5} x2={x} y1={y} y2={y} stroke="currentColor" strokeWidth={1} strokeOpacity={0.45} />
                <text x={x - 9} y={y + 3} textAnchor="end" fontSize={9} fontWeight={600} fill="currentColor" fillOpacity={0.5} className="tabular-nums">
                  {Math.round(max * f)}
                </text>
              </g>
            );
          })}
        </motion.g>

        {markets
          .map((m, i) => ({ m, i }))
          .reverse()
          .map(({ m, i }) => {
            const p = easeOut(clamp01((ms - START_MS - i * GAP_MS) / GROW_MS));
            const x0 = i * STEP_X;
            const x1 = x0 + BAR;
            const z0 = i * STEP_Z;
            const z1 = z0 + BAR;
            const h = Math.max(0.01, (m.obligationCount / max) * MAX_H * p);
            const s = F / (F + z0);
            const [lx, ly] = project(x0 + BAR / 2, 0, z0);
            const [, ty] = project(x0 + BAR / 2, h, z0);
            return (
              <g key={m.code}>
                <g stroke="currentColor" strokeWidth={1} strokeLinejoin="round" opacity={clamp01(p * 4)}>
                  <polygon points={pts([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0])} fill={action} fillOpacity={0.62} />
                  <polygon points={pts([x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1])} fill={action} fillOpacity={0.3} />
                  <polygon points={pts([x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0])} fill={action} />
                </g>
                <text
                  x={lx}
                  y={ty - 16 * s}
                  textAnchor="middle"
                  fontSize={13 * s}
                  fontWeight={700}
                  fill="currentColor"
                  opacity={clamp01((p - 0.6) * 2.5)}
                  className="tabular-nums"
                >
                  {m.obligationCount}
                </text>
                <g opacity={clamp01(p * 3)}>
                  <line x1={lx} x2={lx} y1={ly + 4 * s} y2={ly + 12 * s} stroke="currentColor" strokeWidth={1} strokeOpacity={0.45} />
                  <text x={lx} y={ly + 27 * s} textAnchor="middle" fontSize={11 * s} fontWeight={700} letterSpacing="0.08em" fill="currentColor">
                    {m.code}
                  </text>
                  <text x={lx} y={ly + 44 * s} textAnchor="middle" fontSize={13 * s}>
                    {FLAG_BY_CODE.get(m.code)}
                  </text>
                </g>
              </g>
            );
          })}
      </svg>

      <ul className="sr-only">
        {markets.map((m) => (
          <li key={m.code}>
            {t(`markets.countries.${m.code}`)}: {m.obligationCount}
          </li>
        ))}
      </ul>

      <motion.div
        className="mt-2 flex items-baseline justify-between gap-4 border-t border-fg/15 pt-4"
        initial={false}
        animate={{ opacity: done ? 1 : 0, y: done || reduced ? 0 : 10 }}
        transition={{ duration: reduced ? 0 : 0.4, ease: EASE_OUT }}
      >
        <span>
          <span className="block text-body-3xs font-bold uppercase tracking-[0.14em] text-fg-tertiary">
            {t('markets.index.hero.listTitle', 'Duties per market')}
          </span>
          <span className="mt-1 block text-body-sm font-bold text-fg">
            {t('markets.index.kpi.duties', 'Duties with a legal basis')}
          </span>
        </span>
        <span className="relative font-ui text-[2.5rem] font-semibold leading-none tabular-nums text-fg">
          {total}
          <motion.span
            aria-hidden
            className="absolute -bottom-2 left-0 h-[3px] w-full origin-left rounded-full bg-brand-accent"
            initial={false}
            animate={{ scaleX: done ? 1 : 0 }}
            transition={{ delay: reduced ? 0 : 0.2, duration: reduced ? 0 : 0.7, ease: [0.65, 0, 0.35, 1] }}
          />
        </span>
      </motion.div>
    </div>
  );
}
