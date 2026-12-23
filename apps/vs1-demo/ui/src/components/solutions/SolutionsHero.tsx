import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Container } from '../ui/Container';
import { SectionEyebrow } from '../providers/SectionHeading';
import { EASE_OUT, HeroRise, HeroTitle } from '../home/HeroMotion';
import { RoleFigure } from './RoleFigure';
import { DESK_MOVES, FOUNDER_MOVES, LOOP_S, TABLET_MOVES, type Choreography } from './figureRig';

// ─── /solutions · Hero "Figur neben dem Text" (Abnahme 2026-12-22) ───────────
// Canvas "Marketing-Heroes · Über Sie, Märkte, Vertrauen" → artboard UeberSieE
// → Figma 0tJtkBs5hsgswwBi9m1slJ, page "Entwurf · Über Sie · Hero", screen
// 4674:3.
//
// No card: one role at a time stands or sits on the Gradient as an animated
// figure, its name and promise right next to it. The roles and their lines are
// the page's own (solutions.anchor*, solutions.<role>.railSub) — the hero
// quotes them. A role stays for one loop of its figure's gestures, then the
// next one walks in. Any interaction (hover, focus, a dot, the link) stops the
// rotation for good.
// Below 640 px the figures are hidden; the role text rotates on its own.
// prefers-reduced-motion: figures hold their drawn pose, nothing rotates.
//
// The figures are illustrations of the reader's own role, never of a
// professional working for CompliHub360 — all three wear the "starting point"
// colour of the figure set.

export const HERO_ROLES = ['founders', 'operations', 'counsel'] as const;
export type HeroRole = (typeof HERO_ROLES)[number];

const ANCHOR_KEY: Record<HeroRole, string> = {
  founders: 'solutions.anchorFounders',
  operations: 'solutions.anchorOperations',
  counsel: 'solutions.anchorCounsel',
};
const MOVES: Record<HeroRole, Choreography> = {
  founders: FOUNDER_MOVES,
  operations: DESK_MOVES,
  counsel: TABLET_MOVES,
};
const ROTATE_MS = LOOP_S * 1000;

export function SolutionsHero({ onPickRole }: { onPickRole: (role: HeroRole) => void }) {
  const { t } = useTranslation('common');
  const reduced = useReducedMotion() ?? false;
  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(!reduced);
  const stop = useCallback(() => setRunning(false), []);

  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % HERO_ROLES.length), ROTATE_MS);
    return () => window.clearTimeout(id);
  }, [running, index]);

  const role = HERO_ROLES[index];
  const kicker = (i: number) => t('solutions.hero.roleKicker', { num: `0${i + 1}`, defaultValue: 'Role {{num}}' });
  const rise = (delay: number) =>
    reduced
      ? {}
      : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.5, ease: EASE_OUT } };

  return (
    <section className="flex flex-col justify-center overflow-hidden bg-gradient-stage pb-24 pt-32 lg:min-h-[38.3125rem] lg:pb-28 lg:pt-40">
      <Container size="xl">
        <div className="flex flex-col gap-12 desktop-s:flex-row desktop-s:items-center desktop-s:justify-between desktop-s:gap-[3.75rem]">
          <div className="min-w-0 desktop-s:max-w-[580px]">
            <HeroRise>
              <SectionEyebrow tone="brand">{t('solutions.hero.eyebrow')}</SectionEyebrow>
            </HeroRise>
            <h1 className="mt-3.5 font-title text-[2.25rem] leading-[1.12] tracking-tight text-balance text-fg lg:text-[3.25rem]">
              <HeroTitle
                pre={t('solutions.hero.titlePre')}
                gold={t('solutions.hero.titleGold')}
                post={t('solutions.hero.titlePost')}
              />
            </h1>
            <HeroRise delay={0.45}>
              <p className="mt-4 max-w-[540px] text-body-lg leading-relaxed text-fg-secondary">{t('solutions.hero.lead')}</p>
            </HeroRise>
          </div>

          <motion.div
            className="w-full shrink-0 desktop-s:w-[500px]"
            role="group"
            aria-roledescription="carousel"
            aria-label={t('solutions.hero.eyebrow')}
            onMouseEnter={stop}
            onFocusCapture={stop}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.55, duration: 0.5, ease: EASE_OUT }}
          >
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
              {/* Phones show the role text only (Aktamir, 2026-12-23): the figure
                  needs the room next to the text, stacked it just pushes it down. */}
              <div className="relative hidden h-[300px] w-[220px] shrink-0 items-end justify-center sm:flex">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={role}
                    initial={reduced ? false : { opacity: 0, x: -30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, x: 26 }}
                    transition={{ opacity: { duration: 0.35, ease: 'easeOut' }, x: { type: 'spring', stiffness: 170, damping: 17 } }}
                  >
                    <RoleFigure moves={MOVES[role]} animated={!reduced} />
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="min-w-0 flex-1">
                <div
                  className="flex min-h-[9.5rem] flex-col justify-center sm:min-h-[13.5rem]"
                  role="group"
                  aria-roledescription="slide"
                  aria-live={running ? 'off' : 'polite'}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={role} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
                      <motion.p
                        {...rise(0.1)}
                        className="text-body-3xs font-extrabold uppercase tracking-[0.12em] tabular-nums text-fg-accent-strong"
                      >
                        {kicker(index)}
                      </motion.p>
                      <motion.p {...rise(0.16)} className="mt-2.5 font-title text-[2rem] leading-[1.12] tracking-tight text-fg lg:text-[2.125rem]">
                        {t(ANCHOR_KEY[role])}
                      </motion.p>
                      <motion.p {...rise(0.3)} className="mt-3 text-body-md leading-relaxed text-fg-secondary">
                        {t(`solutions.${role}.railSub`)}
                      </motion.p>
                      <motion.div {...rise(0.4)} className="mt-4">
                        <button
                          type="button"
                          onClick={() => {
                            stop();
                            onPickRole(role);
                          }}
                          className="group inline-flex items-center gap-1.5 rounded-sm text-body-sm font-semibold text-fg-brand underline-offset-4 hover:underline"
                        >
                          {t('solutions.hero.roleLink', { defaultValue: 'To this role' })}
                          <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        </button>
                      </motion.div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="mt-2 flex items-center gap-0.5">
                  {HERO_ROLES.map((id, i) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        stop();
                        setIndex(i);
                      }}
                      aria-label={`${kicker(i)} · ${t(ANCHOR_KEY[id])}`}
                      aria-current={i === index ? 'true' : undefined}
                      className="group flex h-6 items-center px-[3px]"
                    >
                      <span
                        className={`block h-1.5 rounded-full bg-action transition-all duration-300 ${
                          i === index ? 'w-[18px] opacity-100' : 'w-1.5 opacity-25 group-hover:opacity-60'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </Container>
    </section>
  );
}
