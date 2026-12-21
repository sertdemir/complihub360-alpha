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
              className="w-full shrink-0 desktop-s:w-[440px]"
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
                <motion.div
                  drag={reduced ? false : 'x'}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.18}
                  onDragStart={stop}
                  onDragEnd={onDragEnd}
                  className="relative overflow-hidden rounded-xl bg-surface shadow-[0_40px_90px_-30px_rgba(2,22,17,0.4)] dark:bg-surface-secondary"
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
