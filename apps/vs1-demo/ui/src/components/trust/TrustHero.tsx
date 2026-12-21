import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Container } from '../ui/Container';
import { SectionEyebrow } from '../providers/SectionHeading';
import { EASE_OUT, HeroRise, HeroTitle } from '../home/HeroMotion';

// ─── /ai-governance · Hero "Sechs Zusagen" (Abnahme 2026-12-21) ──────────────
// Canvas "Marketing-Heroes · Über Sie, Märkte, Vertrauen" → artboard VertrauenC
// → Figma 0tJtkBs5hsgswwBi9m1slJ, page "Entwurf · Vertrauen · Hero", screen
// 4634:296.
//
// The sister of the /compliance showcase: ONE of the behaviour promises shown
// large, the next every ROTATE_MS, the gold line at the card's foot as the
// progress. The promises are the page's own (aiGov.behaviour.items) — the hero
// quotes them, it does not write new ones. Any interaction (hover, focus, a
// dot, an arrow, a swipe) stops the rotation for good.
// prefers-reduced-motion: no rotation, no progress line, manual only.
//
// Desktop from desktop-m (request 2026-12-21): the card gives way to a room.
// The AI is the gold trail — never a face, never a person — and what it says
// stands around it as speech bubbles on a ring that runs into the depth. The
// promise in front is sharp and large, the others wait further back. With each
// change the trail flies one orbit and comes to rest at the bubble it speaks.

const ROTATE_MS = 4000;
const SWIPE_PX = 60;

export function TrustHero() {
  const { t } = useTranslation('common');
  const reduced = useReducedMotion() ?? false;
  const raw = t('aiGov.behaviour.items', { returnObjects: true });
  const promises = Array.isArray(raw) ? (raw as string[]) : [];
  const count = promises.length;

  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(!reduced);
  const stop = useCallback(() => setRunning(false), []);

  useEffect(() => {
    if (!running || count < 2) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % count), ROTATE_MS);
    return () => window.clearTimeout(id);
  }, [running, index, count]);

  const go = (next: number) => {
    stop();
    setIndex((next + count) % count);
  };
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -SWIPE_PX) go(index + 1);
    else if (info.offset.x > SWIPE_PX) go(index - 1);
  };
  const two = (n: number) => String(n).padStart(2, '0');
  const counter = (n: number) =>
    t('aiGov.hero.promiseCounter', { n: two(n), total: two(count), defaultValue: 'Promise {{n}} of {{total}}' });

  return (
    <section className="flex flex-col justify-center overflow-hidden bg-gradient-stage pb-24 pt-32 lg:min-h-[38.3125rem] lg:pb-28 lg:pt-40">
      <Container size="xl">
        <div className="flex flex-col gap-14 desktop-s:flex-row desktop-s:items-center desktop-s:gap-[4.75rem]">
          <div className="min-w-0 flex-1">
            <HeroRise>
              <SectionEyebrow tone="brand">{t('aiGov.trustCenter')}</SectionEyebrow>
            </HeroRise>
            <h1 className="mt-3.5 font-title text-[2.25rem] leading-[1.12] tracking-tight text-balance text-fg lg:text-[3.25rem]">
              <HeroTitle
                pre={t('aiGov.hero.titlePre')}
                gold={t('aiGov.hero.titleGold')}
                post={t('aiGov.hero.titlePost')}
              />
            </h1>
            <HeroRise delay={0.45}>
              <p className="mt-4 max-w-[540px] text-body-lg leading-relaxed text-fg-secondary">{t('aiGov.hero.lead')}</p>
            </HeroRise>
          </div>

          {count > 0 && (
            <motion.div
              className="w-full shrink-0 desktop-s:w-[440px] desktop-m:w-[560px]"
              initial={reduced ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.6, ease: EASE_OUT }}
            >
              <section
                aria-roledescription="carousel"
                aria-label={t('aiGov.behaviour.kicker')}
                onMouseEnter={stop}
                onFocusCapture={stop}
              >
                <TrustRoom promises={promises} index={index} reduced={reduced} running={running} counter={counter} />

                <motion.div
                  drag={reduced ? false : 'x'}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.18}
                  onDragStart={stop}
                  onDragEnd={onDragEnd}
                  className="relative overflow-hidden rounded-xl bg-surface shadow-[0_40px_90px_-30px_rgba(2,22,17,0.4)] desktop-m:hidden dark:bg-surface-secondary"
                >
                  <div className="flex items-center justify-between gap-4 border-b border-stroke-subtle px-6 py-4">
                    <span className="min-w-0 truncate text-body-3xs font-bold uppercase tracking-[0.14em] text-fg-tertiary">
                      {t('aiGov.behaviour.kicker')}
                    </span>
                    <span className="shrink-0 text-body-3xs font-bold uppercase tracking-[0.14em] text-fg-accent-emphasis">
                      {counter(index + 1)}
                    </span>
                  </div>
                  {/* Every promise is laid out in the same grid cell, so the
                      card takes the height of the longest one and never jumps. */}
                  <div className="grid px-6 pb-8 pt-6">
                    {promises.map((p, i) => (
                      <p
                        key={i}
                        aria-hidden
                        className="invisible col-start-1 row-start-1 font-title text-[1.375rem] leading-[1.3] tracking-tight"
                      >
                        {p}
                      </p>
                    ))}
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.p
                        key={index}
                        role="group"
                        aria-roledescription="slide"
                        aria-label={counter(index + 1)}
                        aria-live={running ? 'off' : 'polite'}
                        initial={reduced ? false : { opacity: 0, x: 18 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={reduced ? undefined : { opacity: 0, x: -18 }}
                        transition={{ duration: 0.32, ease: EASE_OUT }}
                        className="col-start-1 row-start-1 font-title text-[1.375rem] leading-[1.3] tracking-tight text-fg"
                      >
                        {promises[index]}
                      </motion.p>
                    </AnimatePresence>
                  </div>
                  {running && (
                    <motion.span
                      key={`progress-${index}`}
                      aria-hidden
                      className="absolute bottom-0 left-0 h-[3px] w-full origin-left bg-brand-accent"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: ROTATE_MS / 1000, ease: 'linear' }}
                    />
                  )}
                </motion.div>

                <div className="mt-5 flex items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {promises.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => go(i)}
                        aria-label={counter(i + 1)}
                        aria-current={i === index ? 'true' : undefined}
                        className="flex h-6 items-center justify-center rounded-full px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      >
                        <span
                          className={`block h-2 rounded-full transition-all duration-300 ${
                            i === index ? 'w-[22px] bg-fg' : 'w-2 bg-stroke-strong hover:bg-fg-tertiary'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <div className="hidden gap-2 md:flex">
                    {[
                      { dir: -1, Icon: ArrowLeft },
                      { dir: 1, Icon: ArrowRight },
                    ].map(({ dir, Icon }) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => go(index + dir)}
                        aria-label={counter(((index + dir + count) % count) + 1)}
                        className="flex h-11 w-11 items-center justify-center rounded-full border border-stroke-default bg-surface text-fg transition-colors hover:bg-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus dark:bg-surface-secondary"
                      >
                        <Icon size={16} aria-hidden />
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </motion.div>
          )}
        </div>
      </Container>
    </section>
  );
}

// ─── Desktop: the trail and its bubbles ──────────────────────────────────────

const RING_X = 250;
const RING_Y = 84;
const BUBBLE_W = 300;
const ORBIT_MID = 215;
const ORBIT_S = 1.5;
const GOLD = 'rgb(var(--color-bg-accent))';
// The orbit is an ellipse; the trail rests at its lower left, in front.
const ORBIT_CX = 280;
const ORBIT_CY = 215;
const ORBIT_RX = 300;
const ORBIT_RY = 175;
const ORBIT_REST = (Math.PI * 2) / 3;
const ORBIT_D = `M${ORBIT_CX - ORBIT_RX} ${ORBIT_CY} a${ORBIT_RX} ${ORBIT_RY} 0 1 1 ${ORBIT_RX * 2} 0 a${ORBIT_RX} ${ORBIT_RY} 0 1 1 ${-ORBIT_RX * 2} 0`;
const TAIL_STEPS = 34;
const TAIL_HEAD_W = 9;
const SPARKS = [
  { at: 0.16, off: 7, r: 1.5 },
  { at: 0.3, off: -9, r: 1.2 },
  { at: 0.44, off: 11, r: 1.7 },
  { at: 0.58, off: -6, r: 1.1 },
  { at: 0.72, off: 9, r: 1.3 },
  { at: 0.86, off: -11, r: 1 },
];

function orbitPoint(angle: number) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const tx = -ORBIT_RX * s;
  const ty = ORBIT_RY * c;
  const tl = Math.hypot(tx, ty) || 1;
  return { x: ORBIT_CX + ORBIT_RX * c, y: ORBIT_CY + ORBIT_RY * s, nx: -ty / tl, ny: tx / tl };
}

// One lap per change of promise. Returns how far the lap is (0..1, eased) and
// how fast the head is moving right now (0..1), which sets the tail's length.
function useLap(index: number, reduced: boolean) {
  const [lap, setLap] = useState({ at: 1, speed: 0 });
  useEffect(() => {
    if (reduced) {
      setLap({ at: 1, speed: 0 });
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / (ORBIT_S * 1000));
      const at = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;
      const speed = (t < 0.5 ? 12 * t * t : 3 * Math.pow(2 - 2 * t, 2)) / 3;
      setLap({ at, speed });
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [index, reduced]);
  return lap;
}

// The tail is a comet tail: widest and brightest at the head, tapering to a
// point and fading out. It is long while the head flies and short at rest.
// The orbit is drawn twice: its far half behind the bubbles, its near half in
// front of them. That split is what puts the bubbles inside the ring.
function Trail({ half, head, speed }: { half: 'far' | 'near'; head: number; speed: number }) {
  const id = `trust-trail-${half}`;
  const span = 0.42 + 1.75 * speed;
  const quads = [];
  for (let i = 0; i < TAIL_STEPS; i++) {
    const f0 = i / TAIL_STEPS;
    const f1 = (i + 1) / TAIL_STEPS;
    const p0 = orbitPoint(head - span * f0);
    const p1 = orbitPoint(head - span * f1);
    const w0 = (TAIL_HEAD_W / 2) * Math.pow(1 - f0, 1.7);
    const w1 = (TAIL_HEAD_W / 2) * Math.pow(1 - f1, 1.7);
    quads.push(
      <polygon
        key={i}
        points={`${(p0.x + p0.nx * w0).toFixed(1)},${(p0.y + p0.ny * w0).toFixed(1)} ${(p1.x + p1.nx * w1).toFixed(1)},${(p1.y + p1.ny * w1).toFixed(1)} ${(p1.x - p1.nx * w1).toFixed(1)},${(p1.y - p1.ny * w1).toFixed(1)} ${(p0.x - p0.nx * w0).toFixed(1)},${(p0.y - p0.ny * w0).toFixed(1)}`}
        fill={GOLD}
        stroke={GOLD}
        strokeWidth={0.4}
        opacity={Math.pow(1 - f0, 1.5) * 0.95}
      />,
    );
  }
  return (
    <svg
      viewBox="0 0 560 420"
      className={`pointer-events-none absolute inset-0 h-full w-full overflow-visible ${half === 'near' ? 'z-[15]' : ''}`}
      aria-hidden
      fill="none"
    >
      <defs>
        <clipPath id={id}>
          <rect x="-200" y={half === 'far' ? -200 : ORBIT_MID} width="960" height={half === 'far' ? ORBIT_MID + 200 : 400} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <path d={ORBIT_D} stroke={GOLD} strokeOpacity={0.22} strokeWidth={1} strokeDasharray="1 7" strokeLinecap="round" />
        {quads}
        {SPARKS.map((sp) => {
          const pt = orbitPoint(head - span * sp.at);
          return (
            <circle
              key={sp.at}
              cx={pt.x + pt.nx * sp.off * speed}
              cy={pt.y + pt.ny * sp.off * speed}
              r={sp.r}
              fill={GOLD}
              opacity={speed * (1 - sp.at) * 0.9}
            />
          );
        })}
      </g>
    </svg>
  );
}

function TrustRoom({
  promises,
  index,
  reduced,
  running,
  counter,
}: {
  promises: string[];
  index: number;
  reduced: boolean;
  running: boolean;
  counter: (n: number) => string;
}) {
  const n = promises.length;
  const lap = useLap(index, reduced);
  const headAngle = ORBIT_REST + Math.PI * 2 * lap.at;
  const head = orbitPoint(headAngle);
  return (
    <div className="relative hidden h-[420px] w-[560px] desktop-m:block">
      <Trail half="far" head={headAngle} speed={lap.speed} />
      <Trail half="near" head={headAngle} speed={lap.speed} />

      {promises.map((p, i) => {
        const k = (((i - index) % n) + n) % n;
        const theta = (k / n) * Math.PI * 2;
        const depth = Math.sqrt((1 - Math.cos(theta)) / 2);
        const active = k === 0;
        return (
          <motion.div
            key={i}
            aria-hidden={!active}
            className="absolute left-1/2 top-[40%]"
            style={{ width: BUBBLE_W, marginLeft: -BUBBLE_W / 2, zIndex: Math.round((1 - depth) * 10) }}
            initial={false}
            animate={{
              x: RING_X * Math.sin(theta),
              y: `calc(-50% + ${(RING_Y * Math.cos(theta)).toFixed(1)}px)`,
              scale: 1 - 0.56 * depth,
              opacity: 1 - 0.72 * depth,
              filter: `blur(${(3.2 * depth).toFixed(2)}px)`,
            }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 70, damping: 17, mass: 1 }}
          >
            <motion.div
              animate={reduced ? undefined : { y: [0, -7, 0] }}
              transition={{ duration: 5 + i * 0.45, repeat: Infinity, ease: 'easeInOut' }}
              className="relative rounded-[1.375rem] bg-surface px-6 pb-6 pt-5 shadow-[0_34px_70px_-28px_rgba(2,22,17,0.45)] dark:bg-surface-secondary"
            >
              <span className="block text-body-3xs font-bold uppercase tracking-[0.14em] text-fg-accent-emphasis">
                {counter(i + 1)}
              </span>
              <p
                role={active ? 'group' : undefined}
                aria-roledescription={active ? 'slide' : undefined}
                aria-live={active && !running ? 'polite' : undefined}
                className="mt-2 font-title text-[1.1875rem] leading-[1.3] tracking-tight text-fg"
              >
                {p}
              </p>
              {/* the bubble's tail points at the trail's resting place */}
              <motion.span
                aria-hidden
                className="absolute -bottom-2 left-7 h-5 w-5 rotate-45 rounded-[4px] bg-surface dark:bg-surface-secondary"
                initial={false}
                animate={{ opacity: active ? 1 : 0 }}
                transition={{ duration: reduced ? 0 : 0.3 }}
              />
            </motion.div>
          </motion.div>
        );
      })}

      {/* the head of the trail: a small bright core with a glow */}
      <span
        aria-hidden
        className="absolute z-20 block h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-accent shadow-[0_0_14px_5px_rgba(212,175,55,0.5)]"
        style={{ left: `${(head.x / 560) * 100}%`, top: `${(head.y / 420) * 100}%` }}
      >
        <span className="absolute inset-[2px] rounded-full bg-white/80" />
        {!reduced && lap.speed === 0 && (
          <motion.span
            className="absolute inset-0 rounded-full bg-brand-accent"
            animate={{ scale: [1, 2.6, 1], opacity: [0.45, 0, 0.45] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
          />
        )}
      </span>
    </div>
  );
}
