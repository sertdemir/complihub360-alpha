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

          <motion.div
            className="w-full shrink-0 desktop-s:w-[420px]"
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
