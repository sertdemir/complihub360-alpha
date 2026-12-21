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
const ORBIT = 'M130 366.6 A300 175 0 1 1 430 63.4 A300 175 0 1 1 130 366.6';
const ORBIT_S = 1.5;
const SWEEP_EASE = [0.65, 0, 0.35, 1] as const;
const GOLD = 'rgb(var(--color-bg-accent))';
// Tapered tail: four strokes that end at the same head, each shorter and wider.
const TAIL = [
  { len: 0.34, width: 2, opacity: 0.2 },
  { len: 0.24, width: 3.5, opacity: 0.38 },
  { len: 0.14, width: 5.5, opacity: 0.62 },
  { len: 0.06, width: 8, opacity: 1 },
];

// The orbit is drawn twice: its far half behind the bubbles, its near half in
// front of them. That split is what puts the bubbles inside the ring.
function Trail({ half, index, reduced }: { half: 'far' | 'near'; index: number; reduced: boolean }) {
  const id = `trust-trail-${half}`;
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
        <path d={ORBIT} stroke={GOLD} strokeOpacity={0.28} strokeWidth={1} strokeDasharray="2 6" />
        {TAIL.map((seg) => (
          <motion.path
            key={`${seg.len}-${index}`}
            d={ORBIT}
            pathLength={1}
            stroke={GOLD}
            strokeOpacity={seg.opacity}
            strokeWidth={seg.width}
            strokeLinecap="round"
            strokeDasharray={`${seg.len} ${1 - seg.len}`}
            initial={reduced ? false : { strokeDashoffset: seg.len }}
            animate={{ strokeDashoffset: seg.len - 1 }}
            transition={{ duration: ORBIT_S, ease: SWEEP_EASE }}
          />
        ))}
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
  return (
    <div className="relative hidden h-[420px] w-[560px] desktop-m:block">
      <Trail half="far" index={index} reduced={reduced} />
      <Trail half="near" index={index} reduced={reduced} />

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

      {/* the head of the trail */}
      <motion.span
        key={`head-${index}`}
        aria-hidden
        className="absolute left-0 top-0 z-20 block h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-accent shadow-[0_0_18px_4px_rgba(212,175,55,0.55)]"
        style={{ offsetPath: `path('${ORBIT}')`, offsetRotate: '0deg' }}
        initial={reduced ? false : { offsetDistance: '0%' }}
        animate={{ offsetDistance: '100%' }}
        transition={{ duration: ORBIT_S, ease: SWEEP_EASE }}
      >
        {!reduced && (
          <motion.span
            className="absolute inset-0 rounded-full bg-brand-accent"
            animate={{ scale: [1, 2.4, 1], opacity: [0.5, 0, 0.5] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut', delay: ORBIT_S }}
          />
        )}
      </motion.span>
    </div>
  );
}
