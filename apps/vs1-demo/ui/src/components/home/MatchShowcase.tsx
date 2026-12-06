import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { Star, Lock, ArrowRight, Check, Minus } from 'lucide-react';
import { Container } from '../ui/Container';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { FreeAccountDrawer } from './MarketsDrawer';
import { TermTip } from '../ui/TermTip';
import { Tag } from '../ui/Tag';
import { PartnerStatusBadge } from '../ui/ProviderBadges';
import { SectionEyebrow, GoldWord, Reveal, Stagger, StaggerItem } from '../providers/SectionHeading';

// ─── S2.5 — The match showcase: from need to match ───────────────────────────
// Canvas "Matchmaking-Section: drei Richtungen", Wahl C senkrecht (Abnahme
// 2026-12-06), Figma 0tJtkBs5hsgswwBi9m1slJ / 4612:25.
//
// Top: the need, four priorities from an example Risk Map. Gold lines run from
// each priority DOWN into the card that covers it (gold lines lead every
// motion graphic, Festlegung 2026-12-06). Each card explains its match % with
// checks for what it covers and one gap (KN-BRAND-001, Provider Matching).
// Identity stays hidden until the user chooses (Festlegung 2026-12-06).
//
// The stage stays the full-bleed Gradient with the ghost dossiers drifting
// behind: they say "many providers in the index". Reduced motion freezes the
// rows (global block in index.css) and renders lines without light dots.
//
// The lines are measured, not guessed: their ends sit on the tile and card
// centres as the grid lays them out, re-measured on every resize. Desktop only
// (lg, three columns); below, a short gold connector leads from the need into
// the stacked cards.

/** Priority per need item, in locale order (matchmaking.need.items). */
const NEEDS = ['high', 'high', 'high', 'medium'] as const;

// Match facts stay in code (fixture identity), copy in matchmaking.matches.*.
// `needs` = which need items this card covers; they get a line each.
const MATCHES = [
  { index: 0, pct: 94, rating: '4.8', needs: [0, 1] },
  { index: 1, pct: 88, rating: '4.9', needs: [2] },
  { index: 2, pct: 81, rating: '4.7', needs: [3] },
] as const;

/** One light-dot pass every DOT_PERIOD s, the same beat as the hero. */
const DOT_PERIOD = 7;
const DOT_RUN = 1.1;
const RUN = (DOT_RUN / DOT_PERIOD).toFixed(4);
const FADE_IN = ((DOT_RUN * 0.15) / DOT_PERIOD).toFixed(4);
const FADE_OUT = ((DOT_RUN * 0.8) / DOT_PERIOD).toFixed(4);
const DRAW = { delay: 0.5, step: 0.15, dur: 0.9 };

// One washed-out dossier skeleton — same anatomy as the real card.
function GhostCard() {
  return (
    <div
      aria-hidden
      className="mr-[22px] flex h-[200px] w-[300px] shrink-0 flex-col gap-3 rounded-xl border border-white/70 bg-white/40 p-[18px] dark:border-white/10 dark:bg-white/[0.05]"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="h-[34px] w-[34px] rounded-full bg-primary-500/[0.08] dark:bg-white/[0.08]" />
          <div className="flex flex-col gap-1.5">
            <span className="h-[9px] w-[78px] rounded-[5px] bg-primary-500/10 dark:bg-white/10" />
            <span className="h-[9px] w-[52px] rounded-[5px] bg-primary-500/[0.07] dark:bg-white/[0.07]" />
          </div>
        </div>
        <span className="h-5 w-[74px] rounded-full bg-accent-500/[0.22]" />
      </div>
      <span className="h-[9px] w-[150px] rounded-[5px] bg-primary-500/[0.09] dark:bg-white/[0.09]" />
      <div className="flex gap-2">
        <span className="h-5 w-[86px] rounded-full bg-primary-500/[0.07] dark:bg-white/[0.07]" />
        <span className="h-5 w-16 rounded-full bg-primary-500/[0.07] dark:bg-white/[0.07]" />
      </div>
      <div className="flex flex-col gap-[7px] border-t border-white/70 pt-2.5 dark:border-white/10">
        <span className="h-[9px] w-[110px] rounded-[5px] bg-primary-500/[0.12] dark:bg-white/[0.12]" />
        <span className="h-[9px] w-[88px] rounded-[5px] bg-primary-500/[0.07] dark:bg-white/[0.07]" />
      </div>
    </div>
  );
}

// An endless row: the track holds two identical halves, so translateX(-50%)
// is exactly one period (see the match-marquee keyframes in index.css).
function GhostRow({ reverse = false, duration }: { reverse?: boolean; duration: number }) {
  return (
    <div className="flex w-max" style={{ animation: `match-marquee ${duration}s linear infinite`, animationDirection: reverse ? 'reverse' : 'normal' }}>
      {[0, 1].map((half) => (
        <div key={half} className="flex">
          {Array.from({ length: 6 }, (_, i) => (
            <GhostCard key={i} />
          ))}
        </div>
      ))}
    </div>
  );
}

function NeedCard({ tileRef }: { tileRef: (i: number) => (el: HTMLLIElement | null) => void }) {
  const { t } = useTranslation('home');
  const items = t('matchmaking.need.items', { returnObjects: true }) as string[];
  return (
    <div className="rounded-xl border border-stroke-subtle bg-surface p-5 shadow-[0_34px_80px_-30px_rgba(2,22,17,0.4)] dark:bg-surface-secondary">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-body-3xs font-semibold uppercase tracking-[0.1em] text-fg-brand">{t('matchmaking.need.label')}</span>
        <span className="text-body-2xs text-fg-tertiary">{t('matchmaking.need.hint')}</span>
      </p>
      <ul className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item, i) => (
          <li
            key={i}
            ref={tileRef(i)}
            className="flex min-h-[64px] items-center justify-between gap-2.5 rounded-xl border border-stroke-subtle bg-surface px-4 py-3"
          >
            <span className="text-body-xs font-medium text-fg">{item}</span>
            <Badge tone="neutral" appearance="outline" size="sm" className="shrink-0 uppercase tracking-[0.06em]">
              {t(`matchmaking.priority.${NEEDS[i]}`)}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The real dossier — anonymous, with its match explained.
function MatchCard({ m }: { m: (typeof MATCHES)[number] }) {
  const { t } = useTranslation('home');
  const base = `matchmaking.matches.${m.index}`;
  const checks = t(`${base}.checks`, { returnObjects: true }) as string[];
  return (
    <div className="flex h-full w-full flex-col gap-3.5 rounded-xl border border-stroke-subtle bg-surface p-5 shadow-[0_34px_80px_-30px_rgba(2,22,17,0.4)] dark:bg-surface-secondary">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-secondary dark:bg-surface">
          <Lock size={15} className="text-fg-tertiary" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-body-sm font-semibold text-fg">{t(`${base}.specialty`)}</span>
          <span className="text-body-2xs text-fg-tertiary">
            {t(`${base}.place`)} · <TermTip tip={t('tips.identity')}>{t('matchmaking.identityShort')}</TermTip>
          </span>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[0, 1].map((i) => (
          <Tag key={i} tone="neutral">{t(`${base}.tags.${i}`)}</Tag>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="flex items-baseline justify-between gap-3">
          <TermTip tip={t('tips.matchScore')}>
            <span className="text-[1.375rem] font-bold leading-none text-fg-brand">{m.pct} %</span>
          </TermTip>
          <span className="text-body-2xs font-medium text-fg-tertiary">{t('matchmaking.fit')}</span>
        </p>
        <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-surface-secondary dark:bg-white/10">
          <span className="block h-full rounded-full bg-brand" style={{ width: `${m.pct}%` }} />
        </span>
      </div>
      <ul className="flex flex-col gap-1.5">
        {checks.map((c) => (
          <li key={c} className="flex items-start gap-2.5 text-body-xs text-fg">
            <Check size={16} strokeWidth={2.2} className="mt-0.5 shrink-0 text-fg-brand" aria-hidden />
            <span>
              <span className="sr-only">{t('matchmaking.covered')} </span>
              {c}
            </span>
          </li>
        ))}
        <li className="flex items-start gap-2.5 text-body-xs text-fg-secondary">
          <Minus size={16} strokeWidth={2.2} className="mt-0.5 shrink-0 text-fg-tertiary" aria-hidden />
          <span>{t(`${base}.gap`)}</span>
        </li>
      </ul>
      <p className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-stroke-subtle pt-2.5 text-body-3xs text-fg-tertiary">
        <TermTip tip={t('tips.responseTime')}>{t(`${base}.response`)}</TermTip> · {m.rating} <Star size={10} className="-ml-0.5 fill-accent-500 text-accent-500" aria-hidden /> ·{' '}
        <TermTip tip={t('tips.completedEngagements')}>{t(`${base}.engagements`)}</TermTip>
      </p>
    </div>
  );
}

type Line = { d: string; x0: number; y0: number; x1: number; y1: number };

/** Layout box of `el` inside `root`, from offsets: the reveal animations move
 *  tiles and cards with transforms while they enter, and the lines must land
 *  where they come to rest, not where they start. */
function boxIn(el: HTMLElement, root: HTMLElement) {
  let left = 0;
  let top = 0;
  let node: HTMLElement | null = el;
  while (node && node !== root) {
    left += node.offsetLeft;
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return { left, top, width: el.offsetWidth, height: el.offsetHeight };
}

/** Gold lines from the need tiles down to the cards, measured against `box`. */
function useLines() {
  const box = useRef<HTMLDivElement>(null);
  const tiles = useRef<(HTMLLIElement | null)[]>([]);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const [lines, setLines] = useState<Line[]>([]);

  const measure = useCallback(() => {
    const root = box.current;
    if (!root) return;
    const next: Line[] = [];
    for (const m of MATCHES) {
      const card = cards.current[m.index];
      if (!card) continue;
      const c = boxIn(card, root);
      m.needs.forEach((n, k) => {
        const tile = tiles.current[n];
        if (!tile) return;
        const r = boxIn(tile, root);
        // Two lines into one card land side by side, not on one point.
        const spread = m.needs.length > 1 ? (k - (m.needs.length - 1) / 2) * 80 : 0;
        const x0 = r.left + r.width / 2;
        const y0 = r.top + r.height;
        const x1 = c.left + c.width / 2 + spread;
        const y1 = c.top;
        const ym = (y0 + y1) / 2;
        next.push({ d: `M ${x0} ${y0} C ${x0} ${ym} ${x1} ${ym} ${x1} ${y1}`, x0, y0, x1, y1 });
      });
    }
    setLines(next);
  }, []);

  useLayoutEffect(() => {
    measure();
    const root = box.current;
    if (!root || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [measure]);

  const tileRef = (i: number) => (el: HTMLLIElement | null) => {
    tiles.current[i] = el;
  };
  const cardRef = (i: number) => (el: HTMLDivElement | null) => {
    cards.current[i] = el;
  };
  return { box, lines, tileRef, cardRef };
}

function GoldLines({ lines, show, reduced }: { lines: Line[]; show: boolean; reduced: boolean }) {
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible lg:block" fill="none">
      {lines.map((l, i) => (
        <g key={i}>
          <motion.path
            d={l.d}
            stroke="#D4AF37"
            strokeWidth={1.6}
            strokeLinecap="round"
            initial={reduced ? false : { pathLength: 0, opacity: 0 }}
            animate={show || reduced ? { pathLength: 1, opacity: 0.85 } : undefined}
            transition={{ delay: DRAW.delay + i * DRAW.step, duration: DRAW.dur, ease: [0.65, 0, 0.35, 1] }}
          />
          <motion.circle cx={l.x0} cy={l.y0} r={4} fill="#D4AF37" initial={reduced ? false : { opacity: 0 }} animate={show || reduced ? { opacity: 1 } : undefined} transition={{ delay: DRAW.delay + i * DRAW.step }} />
          <motion.circle cx={l.x1} cy={l.y1} r={4} fill="#D4AF37" initial={reduced ? false : { opacity: 0 }} animate={show || reduced ? { opacity: 1 } : undefined} transition={{ delay: DRAW.delay + i * DRAW.step + DRAW.dur }} />
          {show && !reduced && (
            <circle r={3.5} fill="#D4AF37" opacity={0}>
              {/* Same SMIL beat as the hero: the run in the first RUN share of
                  each period, at rest after. */}
              <animateMotion
                dur={`${DOT_PERIOD}s`}
                begin={`${DRAW.delay + DRAW.dur + i * 0.12}s`}
                repeatCount="indefinite"
                path={l.d}
                calcMode="spline"
                keyTimes={`0;${RUN};1`}
                keyPoints="0;1;1"
                keySplines="0.45 0 0.55 1;0 0 1 1"
              />
              <animate
                attributeName="opacity"
                values="0;1;1;0;0"
                keyTimes={`0;${FADE_IN};${FADE_OUT};${RUN};1`}
                dur={`${DOT_PERIOD}s`}
                begin={`${DRAW.delay + DRAW.dur + i * 0.12}s`}
                repeatCount="indefinite"
              />
            </circle>
          )}
        </g>
      ))}
    </svg>
  );
}

export function MatchShowcase() {
  const { t } = useTranslation('home');
  const navigate = useNavigate();
  const { locale = 'en' } = useParams();
  const reduced = useReducedMotion() ?? false;
  // Der Konto-Weg bleibt, aber als zweiter: erst den Bedarf ermitteln.
  const [accountOpen, setAccountOpen] = useState(false);
  const { box, lines, tileRef, cardRef } = useLines();
  const inView = useInView(box, { once: true, amount: 0.3 });

  return (
    <section id="matchmaking" className="bg-surface py-20 lg:py-24">
      <Container size="xl">
        <Reveal className="mx-auto flex max-w-[1000px] flex-col items-center gap-4 text-center">
          <SectionEyebrow tone="brand">{t('matchmaking.eyebrow')}</SectionEyebrow>
          <h2 className="font-title text-[2rem] leading-[1.22] tracking-tight text-fg lg:text-[2.5rem]">
            <span className="lg:whitespace-nowrap">{t('matchmaking.title.line1')}</span>
            <br />
            <span className="lg:whitespace-nowrap">
              {t('matchmaking.title.pre')}
              <GoldWord>{t('matchmaking.title.gold')}</GoldWord>
              {t('matchmaking.title.post')}
            </span>
          </h2>
          <p className="max-w-[62ch] text-body-lg leading-relaxed text-fg-secondary">{t('matchmaking.subtitle')}</p>
          {/* Schritt 5: Bedarf und Karten unten sind erfunden — das sagt die Seite. */}
          <p className="text-body-3xs font-semibold uppercase tracking-[0.14em] text-fg-tertiary">{t('matchmaking.exampleLabel')}</p>
        </Reveal>
      </Container>

      {/* Full-bleed stage: four endlessly drifting ghost rows behind, need and
          matched dossiers sharp in front. */}
      <div className="relative mt-12 overflow-hidden bg-gradient-stage">
        <div aria-hidden className="absolute inset-0 flex flex-col justify-center gap-[22px]">
          <GhostRow duration={110} />
          <GhostRow reverse duration={140} />
          <GhostRow duration={120} />
          <GhostRow reverse duration={130} />
        </div>
        <div className="relative px-4 py-20 md:px-6 lg:py-[104px]">
          <div ref={box} className="relative mx-auto max-w-container-xl">
            <GoldLines lines={lines} show={inView} reduced={reduced} />
            <Reveal className="relative">
              <NeedCard tileRef={tileRef} />
            </Reveal>
            {/* Below lg the cards stack: one short gold connector leads into them. */}
            <span aria-hidden className="mx-auto flex h-12 w-px flex-col items-center justify-end bg-accent-500/80 lg:hidden">
              <span className="h-2 w-2 translate-y-1 rounded-full bg-accent-500" />
            </span>
            <Stagger className="relative grid grid-cols-1 gap-5 lg:mt-[150px] lg:grid-cols-3">
              {MATCHES.map((m) => (
                <StaggerItem key={m.index} className="flex">
                  <div ref={cardRef(m.index)} className="flex w-full">
                    <MatchCard m={m} />
                  </div>
                </StaggerItem>
              ))}
            </Stagger>
          </div>

          {/* The one conversion of this section, on a light panel so the copy
              reads on the busy stage. Verified is explained once, here. */}
          <Reveal delay={0.1} className="relative mx-auto mt-12 flex max-w-[920px] flex-col items-center gap-4 rounded-xl border border-stroke-subtle bg-surface/95 px-6 py-7 text-center shadow-[0_20px_50px_-30px_rgba(2,22,17,0.35)] lg:mt-16 lg:px-10 dark:bg-surface-secondary/95">
            <p className="flex flex-col items-center gap-2.5 text-body-sm text-fg-secondary sm:flex-row sm:text-left">
              <TermTip variant="plain" tip={t('tips.verifiedProvider')}>
                <PartnerStatusBadge status="verified" styleVariant="solid" label={t('badge.verified')} />
              </TermTip>
              {t('matchmaking.verifiedNote')}
            </p>
            <p className="max-w-[60ch] text-body-md text-fg-secondary">{t('matchmaking.supporting')}</p>
            <div className="flex flex-col items-center gap-x-6 gap-y-3 sm:flex-row sm:flex-wrap sm:justify-center">
              <Button size="lg" wrap onClick={() => navigate(`/${locale}/wizard`)}>
                {t('matchmaking.cta.primary')} <ArrowRight size={16} className="ml-1.5" />
              </Button>
              <button
                type="button"
                onClick={() => setAccountOpen(true)}
                className="min-h-11 text-body-md font-medium text-fg-brand underline-offset-4 hover:underline focus-visible:underline"
              >
                {t('matchmaking.cta.secondary')}
              </button>
            </div>
          </Reveal>
        </div>
      </div>
      <FreeAccountDrawer open={accountOpen} onClose={() => setAccountOpen(false)} />
    </section>
  );
}
