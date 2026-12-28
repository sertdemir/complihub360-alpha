import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { SectionEyebrow } from '../providers/SectionHeading';
import { BlurWords, EASE_IN_OUT, EASE_OUT, GoldMarker, markerDelayFor, wordCount } from './HeroMotion';

// ─── /how-it-works · Hero "Bühne" (Abnahme 2026-12-07) ───────────────────────
// Canvas "So funktioniert es · Hero: drei Varianten" → artboard BuehneFinal →
// Figma 0tJtkBs5hsgswwBi9m1slJ, page "Entwurf · So funktioniert es · Hero",
// screen 4617:2313.
//
// Top row: headline left (same motion as the homepage hero: blur words, gold
// marker), lead + primary CTA + quiet ask link right. Below it the stage: ONE
// example question on its way — question, Risk Map, decision, match,
// appointment — as five stations on a plane tilted back (rotateX 32°, hinge at
// the bottom edge). It is marked "Example" in the open: the numbers on it are
// an illustration, never a promise about the visitor's own case.
//
// Motion runs once on load; afterwards only the light dot with its tail runs
// the gold route again, every DOT_PERIOD seconds. prefers-reduced-motion shows
// the end state, no dot. Below lg the stations stack flat, no tilt.
//
// Copy: common.json → howItWorks.{eyebrow,title,lead,example}.

/** Route through the five station nodes, in the 1200-wide stage frame. */
const ROUTE =
  'M108 40 C190 4 272 4 354 40 C436 76 518 76 600 40 C682 4 764 4 846 40 C928 76 1010 76 1092 40';

// Timeline (seconds from mount) — headline words run first, the stage follows.
const T = { stage: 0.3, draw: 1.0, drawDur: 1.2, card: 1.0, cardStep: 0.3, dot: 2.3, dotDur: 1.2, glow: 2.8 };
const DOT_PERIOD = 7;
const RUN = T.dotDur / DOT_PERIOD;
const KEY = (n: number) => n.toFixed(4);

/** Comet tail behind the light dot: each bead starts a little later, smaller and fainter. */
const TAIL = [
  { lag: 0.04, r: 3.6, o: 0.75 },
  { lag: 0.08, r: 3.1, o: 0.55 },
  { lag: 0.12, r: 2.6, o: 0.4 },
  { lag: 0.16, r: 2.1, o: 0.28 },
  { lag: 0.2, r: 1.7, o: 0.18 },
  { lag: 0.24, r: 1.3, o: 0.1 },
];

const CARD_SHADOW = '0 26px 50px -26px rgba(2,22,17,0.4)';
const LAST_REST = '0 0 0 1.5px #D4AF37, 0 26px 50px -26px rgba(2,22,17,0.45)';
const LAST_GLOW = '0 0 0 4px rgba(212,175,55,0.35), 0 12px 40px rgba(212,175,55,0.3)';

const STATIONS = 5;

/** One bead on the route: runs it once per period, eased, and fades at both ends. */
function RouteBead({ r, fill, stroke, opacity, begin }: { r: number; fill: string; stroke?: string; opacity: number; begin: number }) {
  return (
    <circle r={r} fill={fill} stroke={stroke} strokeWidth={stroke ? 1.5 : undefined} opacity={0}>
      <animateMotion
        dur={`${DOT_PERIOD}s`}
        begin={`${begin}s`}
        repeatCount="indefinite"
        path={ROUTE}
        calcMode="spline"
        keyTimes={`0;${KEY(RUN)};1`}
        keyPoints="0;1;1"
        keySplines="0.45 0 0.55 1;0 0 1 1"
      />
      <animate
        attributeName="opacity"
        values={`0;${opacity};${opacity};0;0`}
        keyTimes={`0;${KEY(RUN * 0.1)};${KEY(RUN * 0.85)};${KEY(RUN)};1`}
        dur={`${DOT_PERIOD}s`}
        begin={`${begin}s`}
        repeatCount="indefinite"
      />
    </circle>
  );
}

function StationCard({ i, reduced, flat }: { i: number; reduced: boolean; flat: boolean }) {
  const { t } = useTranslation('common');
  const last = i === STATIONS - 1;
  const first = i === 0;
  const glow = last && !reduced && !flat;
  return (
    <motion.div
      className={`relative h-full rounded-xl bg-surface px-[18px] pb-[18px] dark:bg-surface-secondary ${
        flat ? 'pl-16 pt-[18px]' : 'min-h-[150px] pt-[30px]'
      }`}
      style={{ boxShadow: last ? LAST_REST : CARD_SHADOW }}
      // The end of the path answers once with a soft gold glow, like the
      // homepage ask card when its merge dot lands.
      animate={glow ? { boxShadow: [LAST_REST, LAST_GLOW, LAST_REST] } : undefined}
      transition={glow ? { delay: T.glow, duration: 1.4, times: [0, 0.35, 1], ease: 'easeOut' } : undefined}
    >
      <span
        aria-hidden
        className={`absolute grid h-9 w-9 place-items-center rounded-full text-body-sm font-bold tabular-nums ${
          flat ? 'left-[18px] top-[18px]' : 'left-1/2 top-0 -translate-x-1/2 -translate-y-1/2'
        } ${last ? 'border-2 border-stroke-accent bg-action text-fg-on-action' : 'border-[1.5px] border-stroke-accent bg-surface text-fg-brand'}`}
      >
        {i + 1}
      </span>
      <p className="text-body-4xs font-semibold uppercase tracking-[0.13em] text-fg-tertiary">
        {t(`howItWorks.example.steps.${i}.kicker`)}
      </p>
      <p
        className={
          first
            ? 'mt-2 font-title text-[1.0625rem] leading-[1.3] text-fg'
            : 'mt-2 font-copy text-[0.9375rem] font-bold leading-[1.35] text-fg'
        }
      >
        {t(`howItWorks.example.steps.${i}.body`)}
      </p>
    </motion.div>
  );
}

function Stage({ reduced }: { reduced: boolean }) {
  const { t } = useTranslation('common');
  return (
    <figure className="mt-14 lg:mt-16" aria-label={t('howItWorks.example.label')}>
      <Badge tone="neutral" appearance="outline" size="sm" className="bg-surface/60">
        {t('howItWorks.example.badge')}
      </Badge>

      {/* Mobile/tablet: the same five stations, stacked flat. */}
      <ol className="mt-4 grid gap-3 lg:hidden">
        {Array.from({ length: STATIONS }, (_, i) => (
          <li key={i}>
            <StationCard i={i} reduced={reduced} flat />
          </li>
        ))}
      </ol>

      {/* Desktop: the plane tilted back. perspective-origin above the stage
          (canvas value) so the viewer looks down onto it. The tilt pulls the
          plane's top edge down, hence the negative margin under the badge. */}
      <div className="-mt-3 hidden lg:block" style={{ perspective: 1100, perspectiveOrigin: '50% -60%' }}>
        <motion.div
          className="relative"
          style={{ rotateX: 32, transformOrigin: '50% 100%', transformStyle: 'preserve-3d' }}
          initial={reduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: T.stage, duration: 0.6, ease: EASE_OUT }}
        >
          <svg
            aria-hidden
            viewBox="0 0 1200 80"
            className="absolute left-0 top-0 h-auto w-full overflow-visible"
            fill="none"
          >
            <motion.path
              d={ROUTE}
              stroke="#D4AF37"
              strokeWidth={2}
              strokeLinecap="round"
              initial={reduced ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: T.draw, duration: T.drawDur, ease: EASE_IN_OUT }}
            />
            {!reduced && (
              <g>
                {/* Tail first so the head draws on top of it. */}
                {TAIL.slice()
                  .reverse()
                  .map(({ lag, r, o }) => (
                    <RouteBead key={lag} r={r} fill="#E9C766" opacity={o} begin={T.dot - lag} />
                  ))}
                <RouteBead r={10} fill="#F5E3A3" opacity={0.45} begin={T.dot} />
                <RouteBead r={4.5} fill="#FFF6D6" stroke="#D4AF37" opacity={1} begin={T.dot} />
              </g>
            )}
          </svg>
          {/* Columns 216 / gap 30 of 1200 → 18 % / 2.5 %, so the card centres
              sit on the route nodes at every width; the top inset scales with
              the width like the route frame does. */}
          <ol className="relative grid grid-cols-5 gap-x-[2.5%] pt-[3.3333%]" style={{ transformStyle: 'preserve-3d' }}>
            {Array.from({ length: STATIONS }, (_, i) => (
              <motion.li
                key={i}
                style={{ transformStyle: 'preserve-3d' }}
                initial={reduced ? false : { opacity: 0, y: 24, z: -50 }}
                animate={{ opacity: 1, y: 0, z: 30 }}
                transition={{ delay: T.card + i * T.cardStep, duration: 0.45, ease: [0.34, 1.56, 0.64, 1] }}
              >
                <StationCard i={i} reduced={reduced} flat={false} />
              </motion.li>
            ))}
          </ol>
        </motion.div>
      </div>
    </figure>
  );
}

export function HowItWorksHero() {
  // 'home' carries the shared "Assess My Needs" label and the ask link.
  const { t } = useTranslation(['common', 'home']);
  const navigate = useNavigate();
  const { locale = 'en' } = useParams();
  const reduced = useReducedMotion() ?? false;

  const pre = t('howItWorks.title.pre');
  const gold = t('howItWorks.title.gold');
  const post = t('howItWorks.title.post');
  const preWords = wordCount(pre);
  const goldWords = wordCount(gold);
  const markerDelay = markerDelayFor(preWords + goldWords + wordCount(post));

  return (
    // The site header is fixed (81px at lg, 65px below) and there is no global
    // spacer — the hero clears it itself with pt-32 / lg:pt-40.
    <section className="flex min-h-[100svh] flex-col justify-center overflow-hidden bg-gradient-stage px-4 pb-16 pt-32 md:px-6 lg:px-10 lg:pb-20 lg:pt-40">
      <div className="mx-auto w-full max-w-container-xl">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
          <div className="min-w-0 max-w-[700px]">
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE_OUT }}
            >
              <SectionEyebrow tone="accent">{t('howItWorks.eyebrow')}</SectionEyebrow>
            </motion.div>
            <h1 className="mt-3.5 font-title text-[2.25rem] leading-[1.14] tracking-tight text-balance text-fg lg:text-[3rem]">
              <BlurWords text={pre} from={0} reduced={reduced} />{' '}
              <span className="relative inline-block pb-1 text-fg-accent-emphasis">
                <BlurWords text={gold} from={preWords} reduced={reduced} />
                <GoldMarker delay={markerDelay} reduced={reduced} />
              </span>
              {post.startsWith(' ') ? ' ' : null}
              <BlurWords text={post} from={preWords + goldWords} reduced={reduced} />
            </h1>
          </div>

          <motion.div
            className="w-full shrink-0 lg:w-[440px]"
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.6, ease: EASE_OUT }}
          >
            <p className="max-w-[50ch] text-body-lg leading-relaxed text-fg-secondary">{t('howItWorks.lead')}</p>
            <Button size="lg" variant="primary" wrap onClick={() => navigate(`/${locale}/wizard`)} className="mt-6 w-full sm:w-auto">
              {t('hero.cta.start', { ns: 'home', defaultValue: 'Assess My Needs' })}
              <ArrowRight size={17} className="ml-1.5" aria-hidden />
            </Button>
            <button
              type="button"
              onClick={() => navigate(`/${locale}/search`)}
              className="mt-4 inline-flex items-center gap-1.5 text-left text-body-sm font-semibold text-fg-brand underline-offset-4 transition-colors hover:text-brand hover:underline"
            >
              {t('heroWorld.ask.lead', { ns: 'home' })}
              <ArrowRight size={15} aria-hidden className="shrink-0" />
            </button>
          </motion.div>
        </div>

        <Stage reduced={reduced} />
      </div>
    </section>
  );
}
