import { forwardRef, useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { Tag } from '../ui/Tag';
import { SectionEyebrow } from '../providers/SectionHeading';
import { BlurWords, EASE_OUT, GoldMarker, markerDelayFor, wordCount } from '../home/HeroMotion';
import { DOMAIN_BY_SLUG } from '../../lib/domains';
import { AREAS } from './areas';
import { CountrySelector } from './CountrySelector';
import type { CountryCode } from './types';

// ─── /compliance · Hero "Schaufenster" (Abnahme 2026-12-09) ──────────────────
// Canvas "Compliance · Hero" → artboard VarianteF → Figma 0tJtkBs5hsgswwBi9m1slJ,
// page "Entwurf · Compliance · Hero", screen 4621:800.
//
// Left: eyebrow, headline in the homepage hero's motion (blur words, gold
// marker under the closing line), lead, four facts with gold dots.
// Right: the market picker, aligned to the card's right edge (user ask
// 2026-12-09), above ONE area shown properly — title, what it covers, two or
// three keywords, who it fits, and the direct way into its assessment —
// instead of nine areas only hinted at. The nine areas in full follow right
// below in the grid; this card is a window, not a second list.
//
// Rotation: every ROTATE_MS the next area; the 3px gold line at the card's
// foot is the progress. Any interaction (hover, focus, a dot, an arrow, a
// swipe, a market change) stops it for good — the visitor is reading now.
// prefers-reduced-motion: no rotation, no progress line, manual only.
// Below md the arrows go; the card swipes.

const ROTATE_MS = 4000;
const SWIPE_PX = 60;

/** The four facts — same numbers as the old KPI card, now a quiet 2×2. */
const FACTS = [
  { key: 'jurisdictions', value: '27' },
  { key: 'domains', value: String(AREAS.length) },
  { key: 'time', value: '~2 min' },
  { key: 'specialists' },
] as const;

interface Props {
  selectedCountry: CountryCode;
  onCountryChange: (next: CountryCode) => void;
}

/** The picker row carries the ref the page's dock observer watches. */
export const ComplianceHero = forwardRef<HTMLDivElement, Props>(function ComplianceHero(
  { selectedCountry, onCountryChange },
  pickerRef,
) {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const { locale } = useParams();
  const localePrefix = locale ? `/${locale}` : '';
  const reduced = useReducedMotion() ?? false;

  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(!reduced);
  const stop = useCallback(() => setRunning(false), []);

  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % AREAS.length), ROTATE_MS);
    return () => window.clearTimeout(id);
  }, [running, index]);

  const go = (next: number) => {
    stop();
    setIndex((next + AREAS.length) % AREAS.length);
  };

  const area = AREAS[index];
  const title = t(`compliance.${area.slug}.title`, DOMAIN_BY_SLUG[area.slug]?.label ?? area.slug);
  const headline = t(`compliance.${area.slug}.headline`, '');
  const personaFit = t(`compliance.${area.slug}.personaFit`, '');
  const tags = t(`compliance.${area.slug}.tags`, '')
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean);

  const pre = t('compliance.heroTitlePre', 'Find Your Regulatory Challenge.');
  const gold = t('compliance.heroTitleGold', 'Start Here.');
  const preWords = wordCount(pre);
  const markerDelay = markerDelayFor(preWords + wordCount(gold));

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -SWIPE_PX) go(index + 1);
    else if (info.offset.x > SWIPE_PX) go(index - 1);
  };

  return (
    // The site header is fixed (81px at lg) — pt-32 / lg:pt-40 clears it, as
    // on /how-it-works. lg:min-h keeps the shared marketing-hero height.
    <section className="flex flex-col justify-center overflow-hidden bg-gradient-stage px-4 pb-20 pt-32 md:px-6 min-h-[100svh] lg:px-10 lg:pb-24 lg:pt-40">
      <div className="mx-auto flex w-full max-w-container-xl flex-col gap-12 lg:flex-row lg:items-start lg:justify-between lg:gap-[60px]">
        {/* ── Copy ─────────────────────────────────────────────────────── */}
        <div className="min-w-0 max-w-[600px]">
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE_OUT }}
          >
            <SectionEyebrow tone="accent">{t('compliance.heroOverline', 'Compliance Areas')}</SectionEyebrow>
          </motion.div>
          <h1 className="mt-3.5 font-title text-[2.25rem] leading-[1.14] tracking-tight text-balance text-fg lg:text-[3rem]">
            <BlurWords text={pre} from={0} reduced={reduced} />
            <br />
            <span className="relative inline-block pb-1 text-fg-accent-emphasis">
              <BlurWords text={gold} from={preWords} reduced={reduced} />
              <GoldMarker delay={markerDelay} reduced={reduced} />
            </span>
          </h1>
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.6, ease: EASE_OUT }}
          >
            <p className="mt-5 max-w-[56ch] text-body-lg leading-relaxed text-fg-secondary">
              {t(
                'compliance.heroBody',
                'Each compliance area is a gateway to your specific assessment. Identify your topic, understand your risks in about two minutes, then see your matched specialists.',
              )}
            </p>
            <dl className="mt-7 grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">
              {FACTS.map((f) => (
                <div key={f.key} className="flex items-baseline gap-2.5">
                  <span aria-hidden className="h-1.5 w-1.5 shrink-0 -translate-y-1 rounded-full bg-brand-accent" />
                  <dt className="sr-only">{t(`compliance.kpi.${f.key}`)}</dt>
                  <dd className="flex items-baseline gap-2.5">
                    <span className="font-ui text-[1.25rem] font-bold leading-none tabular-nums text-fg">
                      {'value' in f ? f.value : t('compliance.kpi.specialistsValue', 'Vetted')}
                    </span>
                    <span aria-hidden className="text-body-sm text-fg-secondary">
                      {f.key === 'specialists'
                        ? t('compliance.kpi.specialistsShort', 'Specialist network')
                        : t(`compliance.kpi.${f.key}`)}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </motion.div>
        </div>

        {/* ── Showcase ─────────────────────────────────────────────────── */}
        <motion.div
          className="flex w-full shrink-0 flex-col items-stretch lg:w-[540px]"
          initial={reduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.6, ease: EASE_OUT }}
        >
          <div ref={pickerRef} className="self-end" onPointerDown={stop} onFocusCapture={stop}>
            <CountrySelector
              value={selectedCountry}
              onChange={(next) => {
                stop();
                onCountryChange(next);
              }}
              size="inline"
            />
          </div>

          <section
            aria-roledescription="carousel"
            aria-label={t('compliance.hero.region', 'Compliance areas at a glance')}
            className="mt-4"
            onMouseEnter={stop}
            onFocusCapture={stop}
          >
            <div className="relative pb-7">
              {/* Two quiet cards behind — the other areas, stacked. */}
              <div aria-hidden className="absolute inset-x-7 bottom-0 top-6 rounded-[14px] border border-stroke-subtle bg-surface/45" />
              <div aria-hidden className="absolute inset-x-3.5 bottom-3.5 top-3 rounded-[14px] border border-stroke-subtle bg-surface/70" />

              <motion.div
                drag={reduced ? false : 'x'}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragStart={stop}
                onDragEnd={onDragEnd}
                className="relative min-h-[340px] overflow-hidden rounded-[14px] bg-surface shadow-[0_30px_60px_-30px_rgba(2,22,17,0.38)] ring-[1.5px] ring-inset ring-stroke-accent dark:bg-surface-secondary"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={area.slug}
                    role="group"
                    aria-roledescription="slide"
                    aria-label={t('compliance.hero.kicker', { n: index + 1, total: AREAS.length })}
                    aria-live={running ? 'off' : 'polite'}
                    initial={reduced ? false : { opacity: 0, x: 18 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduced ? undefined : { opacity: 0, x: -18 }}
                    transition={{ duration: 0.32, ease: EASE_OUT }}
                    className="flex min-h-[340px] flex-col px-6 pb-8 pt-7 sm:px-8"
                  >
                    <span className="text-caption font-semibold uppercase tracking-wider text-fg-accent-emphasis">
                      {t('compliance.hero.kicker', {
                        n: String(index + 1).padStart(2, '0'),
                        total: String(AREAS.length).padStart(2, '0'),
                      })}
                    </span>
                    <h2 className="mt-2 font-title text-[1.75rem] leading-tight tracking-tight text-fg">{title}</h2>
                    {headline && <p className="mt-2 text-body leading-relaxed text-fg-secondary">{headline}</p>}
                    {tags.length > 0 && (
                      <div className="mt-3.5 flex flex-wrap gap-2">
                        {tags.map((tag) => (
                          <Tag key={tag}>{tag}</Tag>
                        ))}
                      </div>
                    )}
                    {personaFit && <p className="mt-3 text-body-sm text-fg-secondary">{personaFit}</p>}
                    <div className="mt-auto pt-6">
                      <Button
                        size="lg"
                        variant="primary"
                        wrap
                        className="w-full sm:w-auto"
                        onClick={() => navigate(`${localePrefix}${area.wizardPath}`)}
                      >
                        {t('compliance.startAssessment', { title, defaultValue: 'Start {{title}} Assessment' })}
                        <ArrowRight size={17} className="ml-1.5" aria-hidden />
                      </Button>
                    </div>
                  </motion.div>
                </AnimatePresence>

                {/* Progress: the gold line fills while the area is on show. */}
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
            </div>

            <div className="mt-5 flex items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {AREAS.map((a, i) => (
                  <button
                    key={a.slug}
                    type="button"
                    onClick={() => go(i)}
                    aria-label={t('compliance.hero.goTo', {
                      n: i + 1,
                      title: t(`compliance.${a.slug}.title`, a.slug),
                    })}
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
                  { dir: -1, label: t('compliance.hero.prev', 'Previous area'), Icon: ArrowLeft },
                  { dir: 1, label: t('compliance.hero.next', 'Next area'), Icon: ArrowRight },
                ].map(({ dir, label, Icon }) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => go(index + dir)}
                    aria-label={label}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-stroke-default bg-surface text-fg transition-colors hover:bg-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus dark:bg-surface-secondary"
                  >
                    <Icon size={16} aria-hidden />
                  </button>
                ))}
              </div>
            </div>
          </section>
        </motion.div>
      </div>
    </section>
  );
});
