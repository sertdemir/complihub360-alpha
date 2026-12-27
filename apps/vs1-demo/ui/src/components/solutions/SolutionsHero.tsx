import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Container } from '../ui/Container';
import { SectionEyebrow } from '../providers/SectionHeading';
import { EASE_OUT, HeroRise, HeroTitle } from '../home/HeroMotion';

// ─── /solutions · Hero "Eine Engine, drei Blickwinkel" (Wahl 2026-12-27) ─────
// Canvas "Marketing-Heroes" → artboard HeroUeberD. The figure hero of
// 2026-12-22 stood right above the roles stage, which shows the same three
// figures — the user: "sehr ähnlich mit der nächsten section". The figures now
// belong to that section alone.
//
// Here a three-sided body turns on the Gradient. Each side carries one role:
// its number, its name, its promise and the way to it. One engine, looked at
// from three sides — which is what the page says. The roles and their lines
// are the page's own (solutions.anchor*, solutions.<role>.railSub).
//
// A side stays for a few seconds, then the body turns on, always the same way
// round. Any interaction (hover, focus, a dot, the link) stops it for good.
// Below 640 px and with prefers-reduced-motion there is no body: the active
// role stands as a flat card and changes only when the reader asks.

export const HERO_ROLES = ['founders', 'operations', 'counsel'] as const;
export type HeroRole = (typeof HERO_ROLES)[number];

const ANCHOR_KEY: Record<HeroRole, string> = {
  founders: 'solutions.anchorFounders',
  operations: 'solutions.anchorOperations',
  counsel: 'solutions.anchorCounsel',
};
const DWELL_MS = 4500;
const FACE_W = 380;
/** Distance from the body's axis to each side: the inradius of the triangle. */
export const PRISM_INRADIUS = Math.round(FACE_W / (2 * Math.tan(Math.PI / 3)));

/** The body's angle after `turns` steps: it only ever turns one way round. */
export function prismAngle(turns: number): number {
  return -120 * turns;
}

export function SolutionsHero({ onPickRole }: { onPickRole: (role: HeroRole) => void }) {
  const { t } = useTranslation('common');
  const reduced = useReducedMotion() ?? false;
  // Steps taken, not the role shown: the angle keeps growing so the body
  // never spins back, and the role is the remainder.
  const [turns, setTurns] = useState(0);
  const index = ((turns % HERO_ROLES.length) + HERO_ROLES.length) % HERO_ROLES.length;
  const [running, setRunning] = useState(!reduced);
  const stop = useCallback(() => setRunning(false), []);

  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => setTurns((n) => n + 1), DWELL_MS);
    return () => window.clearTimeout(id);
  }, [running, turns]);

  /** Turn to role `i` by the shortest way forward. */
  const showRole = (i: number) => setTurns((n) => n + ((i - (n % HERO_ROLES.length) + HERO_ROLES.length) % HERO_ROLES.length));

  const kicker = (i: number) => t('solutions.hero.roleKicker', { num: `0${i + 1}`, defaultValue: 'Role {{num}}' });

  const face = (id: HeroRole, i: number, front: boolean) => (
    <>
      <p className="text-body-3xs font-extrabold uppercase tracking-[0.12em] tabular-nums text-fg-accent-strong">
        {kicker(i)}
      </p>
      <p className="mt-5 font-title text-[2rem] leading-[1.1] tracking-tight text-fg lg:text-[2.375rem]">
        {t(ANCHOR_KEY[id])}
      </p>
      <span aria-hidden className="mt-6 block h-[3px] w-11 bg-brand-accent" />
      <p className="mt-5 text-body-md font-semibold leading-snug text-fg">{t(`solutions.${id}.railSub`)}</p>
      <button
        type="button"
        tabIndex={front ? 0 : -1}
        onClick={() => {
          stop();
          onPickRole(id);
        }}
        className="group mt-auto inline-flex items-center gap-1.5 self-start rounded-sm pt-6 text-body-sm font-semibold text-fg-brand underline-offset-4 hover:underline"
      >
        {t('solutions.hero.roleLink', { defaultValue: 'To this role' })}
        <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </button>
    </>
  );
  const FACE =
    'flex flex-col rounded-[22px] border border-white/90 bg-surface/95 p-8 shadow-[inset_0_0_0_1px_rgb(var(--color-border-subtle)/1)] dark:border-white/10 sm:p-10';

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
            className="w-full shrink-0 desktop-s:w-[440px]"
            role="group"
            aria-roledescription="carousel"
            aria-label={t('solutions.hero.eyebrow')}
            onMouseEnter={stop}
            onFocusCapture={stop}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.55, duration: 0.5, ease: EASE_OUT }}
          >
            {/* Flat card: phones and reduced motion. */}
            <div
              className={`${FACE} min-h-[19rem] ${reduced ? '' : 'sm:hidden'}`}
              role="group"
              aria-roledescription="slide"
              aria-live={running ? 'off' : 'polite'}
            >
              {face(HERO_ROLES[index], index, true)}
            </div>

            {/* The body. */}
            {!reduced && (
              <div className="relative mx-auto hidden h-[440px] sm:block" style={{ width: FACE_W }}>
                <span
                  aria-hidden
                  className="absolute -bottom-1 left-1/2 h-11 w-[420px] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(rgba(2,22,17,0.22),rgba(2,22,17,0)_70%)]"
                />
                <div className="absolute inset-x-0 top-0 h-[400px]" style={{ perspective: '1300px' }}>
                  <motion.div
                    data-testid="roles-prism"
                    className="absolute inset-0"
                    style={{ transformStyle: 'preserve-3d', z: -PRISM_INRADIUS }}
                    initial={false}
                    animate={{ rotateY: prismAngle(turns) }}
                    transition={{ duration: 1.1, ease: [0.7, 0, 0.25, 1] }}
                  >
                    {HERO_ROLES.map((id, i) => (
                      <div
                        key={id}
                        aria-hidden={i !== index}
                        role="group"
                        aria-roledescription="slide"
                        className={`${FACE} absolute inset-0`}
                        style={{
                          transform: `rotateY(${i * 120}deg) translateZ(${PRISM_INRADIUS}px)`,
                          backfaceVisibility: 'hidden',
                        }}
                      >
                        {face(id, i, i === index)}
                      </div>
                    ))}
                  </motion.div>
                </div>
              </div>
            )}

            <div className="mt-3 flex items-center justify-center gap-1">
              {HERO_ROLES.map((id, i) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    stop();
                    showRole(i);
                  }}
                  aria-label={`${kicker(i)} · ${t(ANCHOR_KEY[id])}`}
                  aria-current={i === index ? 'true' : undefined}
                  className="group flex h-6 items-center px-1"
                >
                  <span
                    className={`block h-[3px] w-[26px] rounded-full transition-colors duration-300 ${
                      i === index ? 'bg-brand-accent' : 'bg-stroke-strong/50 group-hover:bg-stroke-strong'
                    }`}
                  />
                </button>
              ))}
            </div>
          </motion.div>
        </div>
      </Container>
    </section>
  );
}
