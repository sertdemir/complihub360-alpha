import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Headset,
  Search,
  SendHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Container } from '../ui/Container';
import { Button, outlineBrandClass } from '../ui/Button';
import { Stagger, StaggerItem } from '../providers/SectionHeading';
import { CARD_GLOW_DELAY, HeroSourceFlow, HeroWorldBackdrop } from './HeroWorldMap';
import { COVERAGE_COUNTS } from '../../lib/coverage';

// ─── S1 — Hero (Layout 1 mit Variante C, Abnahme 2026-12-06) ──────────────────
// Canvas "Startseiten-Hero" → Figma 0tJtkBs5hsgswwBi9m1slJ / 4583:10521.
// Replaces HomeHero ON THE HOMEPAGE ONLY — HomeHero itself stays in the tree.
//
// Three stacked blocks:
//   1 Hero      → world map full width BEHIND the text (white veil from the
//                 left keeps the copy readable), headline + lead + primary CTA
//                 left, ask card right. Four sources (Regeln, Märkte,
//                 Dokumente, Fachleute) flow into the card's input row (xl+).
//   2 Promises  → four promises on the Gradient
//   3 Proof     → five text-only proofs separated by hairlines
//
// Motion runs once on load: headline words slide in out of a blur, the gold
// marker draws under line 2, chips pop, curves draw into the field, the card
// glows once. The placeholder rolls through example questions until the field
// gets focus. prefers-reduced-motion shows the end state, no roll.
//
// Copy lives in the 'home' namespace under heroWorld.*.

const PROMISE_ICONS: LucideIcon[] = [FileText, Users, CheckCircle2, Headset];
// Text-only since 2026-08-25 (user decision) — the icons went through gold,
// petrol and stacked variants and always fought the promise band above;
// hairlines between the five proofs carry the rhythm instead.
const PROOF_COUNT = 5;

const WORD_STAGGER = 0.07;
const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const ROLL_MS = 3000;

/** Words slide in out of a 12 px blur, one after another. */
function BlurWords({ text, from, reduced }: { text: string; from: number; reduced: boolean }) {
  const words = text.split(' ');
  return (
    <>
      {words.map((w, i) => (
        <span key={`${w}-${i}`}>
          <motion.span
            className="inline-block"
            initial={reduced ? false : { opacity: 0, y: 18, filter: 'blur(12px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ delay: (from + i) * WORD_STAGGER, duration: 0.6, ease: EASE_OUT }}
          >
            {w}
          </motion.span>
          {i < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </>
  );
}

function AskForm({ reduced, className = '' }: { reduced: boolean; className?: string }) {
  const { t } = useTranslation('home');
  const navigate = useNavigate();
  const { locale = 'en' } = useParams();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [idx, setIdx] = useState(0);
  const raw = t('heroWorld.ask.examples', { returnObjects: true });
  const examples = Array.isArray(raw) && raw.length > 0 ? (raw as string[]) : [t('heroWorld.ask.placeholder')];
  const rolling = !reduced && !focused && query === '' && examples.length > 1;

  useEffect(() => {
    if (!rolling) return;
    const id = window.setInterval(() => setIdx((i) => (i + 1) % examples.length), ROLL_MS);
    return () => window.clearInterval(id);
  }, [rolling, examples.length]);

  const ask = () => {
    const q = query.trim();
    navigate(`/${locale}/search${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        ask();
      }}
      className={`flex items-center gap-2 rounded-xl border border-stroke-input bg-surface p-1.5 pl-4 focus-within:border-fg-brand ${className}`}
    >
      <Search size={16} className="shrink-0 text-fg-tertiary" aria-hidden />
      <div className="relative min-w-0 flex-1">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          // Reduced motion: the native placeholder, no roll.
          placeholder={reduced ? t('heroWorld.ask.placeholder') : undefined}
          aria-label={t('heroWorld.ask.placeholder')}
          className="w-full bg-transparent py-2 text-body-md text-fg placeholder:text-fg-tertiary focus:outline-none"
        />
        {/* Rolling placeholder: example questions show what a question can look
            like. Stops on focus, disappears as soon as the user types. */}
        {!reduced && query === '' && (
          <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={idx}
                className="block truncate text-body-md text-fg-tertiary"
                initial={{ y: '100%', opacity: 0, filter: 'blur(6px)' }}
                animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
                exit={{ y: '-100%', opacity: 0, filter: 'blur(6px)' }}
                transition={{ duration: 0.5, ease: EASE_OUT }}
              >
                {examples[idx % examples.length]}
              </motion.span>
            </AnimatePresence>
          </span>
        )}
      </div>
      {/* Compass "Secondary", icon only — the primary action of the hero is the
          CTA on the left; this one must not compete with it. */}
      <Button
        type="submit"
        variant="outline"
        size="md"
        iconOnly
        aria-label={t('heroWorld.ask.send')}
        title={t('heroWorld.ask.send')}
        className={`shrink-0 ${outlineBrandClass}`}
      >
        <SendHorizontal size={18} aria-hidden />
      </Button>
    </form>
  );
}

/** Ehrlich zur Beta: die Frage fuehrt in die Erhebung, nicht zu einer
 *  Direktantwort (DNA-Copy-Durchgang, Nit hero.dual — lag zuerst im nicht
 *  gemounteten HomeHero, seit 2026-10-20 hier, wo der Hero wirklich steht). */
function AskNote() {
  const { t } = useTranslation('home');
  return <p className="mt-3 text-body-2xs text-fg-tertiary">{t('heroWorld.ask.note')}</p>;
}

export function HomeHeroWorld() {
  const { t } = useTranslation('home');
  const navigate = useNavigate();
  const { locale = 'en' } = useParams();
  const reduced = useReducedMotion() ?? false;
  const startRiskMap = () => navigate(`/${locale}/wizard`);

  const line1 = t('heroWorld.title.line1');
  const line2 = t('heroWorld.title.line2');
  const line1Words = line1.split(' ').length;
  const line2Words = line2.split(' ').length;
  const markerDelay = (line1Words + line2Words) * WORD_STAGGER + 0.2;

  return (
    <section className="bg-surface">
      {/* ── 1 · Hero ── */}
      <div className="relative isolate overflow-hidden">
        {/* Mobile/tablet: the map as a quiet texture behind the top, no flow. */}
        <img
          src="/img/world-dots.svg"
          alt=""
          aria-hidden
          decoding="async"
          className="pointer-events-none absolute -right-40 top-10 -z-10 w-[820px] max-w-none opacity-35 lg:hidden"
        />
        {/* White veil from the left: the copy reads on white, the map shows on the right. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-[1] hidden bg-gradient-to-r from-surface/[0.97] from-0% via-surface/90 via-36% to-transparent to-56% lg:block"
        />
        <Container size="2xl" bleed className="px-4 md:px-6 lg:px-12 xl:px-20">
          <div className="grid grid-cols-1 items-start gap-10 pb-14 pt-28 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10 desktop-m:grid-cols-[minmax(0,1fr)_minmax(400px,520px)] lg:pb-28 lg:pt-36 xl:min-h-[760px] xl:pb-40">
            <div className="relative z-[2] min-w-0 max-w-[700px]">
              <h1 className="font-title text-balance text-display-md tracking-[-0.02em] text-fg lg:text-[2.5rem] lg:leading-[1.14] xl:text-[2.75rem]">
                <BlurWords text={line1} from={0} reduced={reduced} />
                <br />
                <span className="relative inline-block pb-2 text-fg-accent-emphasis desktop-m:whitespace-nowrap">
                  <BlurWords text={line2} from={line1Words} reduced={reduced} />
                  {/* Gold marker under the whole sentence (Nutzerwunsch 2026-12-06). */}
                  <svg
                    aria-hidden
                    viewBox="0 0 600 12"
                    preserveAspectRatio="none"
                    className="absolute -bottom-1 left-0 hidden h-3 w-full lg:block"
                    fill="none"
                  >
                    <motion.path
                      d="M3 8 C 140 3, 330 10, 597 5"
                      stroke="#D4AF37"
                      strokeWidth={3}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      initial={reduced ? false : { pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ delay: markerDelay, duration: 1.2, ease: [0.65, 0, 0.35, 1] }}
                    />
                  </svg>
                </span>
              </h1>
              <motion.div
                initial={reduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5, duration: 0.6, ease: EASE_OUT }}
              >
                <p className="mt-6 max-w-[44ch] text-[1.125rem] leading-[1.6] text-fg-secondary xl:text-[1.25rem]">
                  {t('heroWorld.lead', COVERAGE_COUNTS)}
                </p>
                <Button size="lg" wrap onClick={startRiskMap} className="mt-9 w-full sm:w-auto">
                  {t('heroWorld.ctaRiskMap')} <ArrowRight size={17} aria-hidden />
                </Button>
              </motion.div>
            </div>

            {/* Ask card — the destination. Map and source flow are anchored to it. */}
            <div className="relative lg:mt-28">
              <HeroWorldBackdrop className="-z-10 hidden lg:block" />
              <HeroSourceFlow reduced={reduced} className="z-[2] hidden xl:block" />
              <motion.div
                className="relative z-[3] rounded-xl border border-stroke bg-surface p-6 shadow-lg xl:p-7"
                initial={reduced ? false : { opacity: 0, y: 16 }}
                animate={
                  reduced
                    ? { opacity: 1, y: 0 }
                    : {
                        opacity: 1,
                        y: 0,
                        boxShadow: [
                          'var(--shadow-lg)',
                          '0 0 0 4px rgba(212,175,55,0.18), 0 12px 40px rgba(212,175,55,0.22)',
                          'var(--shadow-lg)',
                        ],
                      }
                }
                transition={{
                  opacity: { delay: 0.3, duration: 0.6 },
                  y: { delay: 0.3, duration: 0.6, ease: EASE_OUT },
                  boxShadow: { delay: CARD_GLOW_DELAY, duration: 1.4, times: [0, 0.35, 1] },
                }}
              >
                {/* Zweiter Weg (Handover 1.0 §1): als Alternative zum Assessment
                    lesbar, nicht als Pflichtfeld. */}
                <p className="text-body-sm text-fg-secondary">{t('heroWorld.ask.lead')}</p>
                <AskForm reduced={reduced} className="mt-3" />
                <AskNote />
              </motion.div>
            </div>
          </div>
        </Container>
      </div>

      {/* ── 2 · Gradient band: four promises ── */}
      {/* On the Gradient (CLAUDE.md) since 2026-08-25 — the dark petrol fill
          was retired with the light redesign. Icons in the emphasis gold that
          reads on light surfaces.
          Full-bleed since 2026-09-17 (user decision): the band runs edge to
          edge like the HowItActs one, no rounded box; the four promises keep
          the 2xl content width inside it. The Gradient drifts (index.css) —
          same 12s / 300% as every other tinted surface since 2026-09-18. */}
      <div className="bg-gradient-stage py-10 lg:py-11">
        <Stagger className="mx-auto grid w-full max-w-container-2xl grid-cols-1 px-4 sm:grid-cols-2 md:px-6 lg:grid-cols-4 lg:px-10">
          {PROMISE_ICONS.map((Icon, i) => (
            <StaggerItem key={i} className="border-primary-500/15 px-6 py-4 dark:border-white/15 sm:py-2 lg:border-r lg:px-7 lg:last:border-r-0">
              <Icon size={40} strokeWidth={1.7} className="text-fg-accent-emphasis" aria-hidden />
              <p className="mt-4 font-copy text-h3 font-bold leading-snug text-fg">{t(`heroWorld.promises.${i}.title`)}</p>
              <p className="mt-2 text-body-sm text-fg-secondary">{t(`heroWorld.promises.${i}.desc`)}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </div>

      {/* ── 3 · Proof strip: five short proofs ── */}
      <Container size="2xl" bleed className="px-4 pb-14 pt-6 md:px-6 lg:px-10">
        <Stagger
          stagger={0.08}
          className="grid grid-cols-1 gap-y-5 py-7 sm:grid-cols-2 lg:grid-cols-5 lg:gap-y-0"
        >
          {Array.from({ length: PROOF_COUNT }, (_, i) => (
            <StaggerItem
              key={i}
              className="border-stroke-subtle px-6 lg:border-r lg:px-7 lg:last:border-r-0"
            >
              <p className="text-body-md font-bold text-fg">{t(`heroWorld.proofs.${i}.title`)}</p>
              <p className="mt-0.5 text-body-2xs text-fg-tertiary">{t(`heroWorld.proofs.${i}.desc`, COVERAGE_COUNTS)}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </Container>
    </section>
  );
}
