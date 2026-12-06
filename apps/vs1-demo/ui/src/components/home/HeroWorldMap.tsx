import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { BookOpen, FileText, Globe, Users, type LucideIcon } from 'lucide-react';

// ─── Hero backdrop: world map + four sources flowing into the ask card ───────
// Canvas "Startseiten-Hero", Layout 1 mit Variante C (Abnahme 2026-12-06),
// Figma 0tJtkBs5hsgswwBi9m1slJ / 4583:10521.
//
// Everything here is positioned RELATIVE TO THE ASK CARD (origin = its top-left
// corner), not to the viewport: the card is the destination, so the map sits
// with Europe behind it and the curves land at its left edge on the input row,
// whatever width the grid gives the text column.
//
// The dot map is public/img/world-dots.svg (viewBox 640×420), loaded as a plain
// <img> so its 4,760 circles never enter the React tree. Scaled ×2.5, Europe
// (map 506,200) lands on the card's centre.
//
// The build plays once on load: chips pop, curves draw, a light dot runs each
// curve into the field, the merge dot lands. After that only the light dots
// come back, once every DOT_PERIOD seconds (Nutzerwunsch 2026-12-06) — chips,
// curves and card stay still, so the page never keeps "building" itself.
// prefers-reduced-motion renders the end state, no dots.

export const MAP = { w: 1600, h: 1050, left: -995, top: -380 };

/** Input row centre in card coordinates (card padding + ask lead + half the field). */
const MERGE = { x: 0, y: 86 };

const SOURCES: { key: 'rules' | 'markets' | 'documents' | 'experts'; x: number; y: number; Icon: LucideIcon; top: boolean }[] = [
  { key: 'rules', x: -240, y: -150, Icon: BookOpen, top: true },
  { key: 'markets', x: -30, y: -112, Icon: Globe, top: true },
  { key: 'documents', x: -260, y: 430, Icon: FileText, top: false },
  { key: 'experts', x: -60, y: 370, Icon: Users, top: false },
];

function curve(x: number, y: number, top: boolean): string {
  const { x: mx, y: my } = MERGE;
  const c1 = top ? [x + (mx - x) * 0.6, y] : [x + (mx - x) * 0.2, y + (my - y) * 0.75];
  const c2 = [mx - 80, my];
  return `M ${x} ${y} C ${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${mx} ${my}`;
}

// Timeline (seconds from mount) — headline words run 0–0.9, marker 0.9–2.1.
const T = { chip: 0.6, chipStep: 0.18, draw: 1.0, drawDur: 0.9, dot: 1.9, dotDur: 0.9, merge: 2.8 };
/** One light-dot pass every DOT_PERIOD s; the run itself takes T.dotDur, the rest is rest. */
const DOT_PERIOD = 7;
const RUN = (T.dotDur / DOT_PERIOD).toFixed(4);
const FADE_IN = ((T.dotDur * 0.15) / DOT_PERIOD).toFixed(4);
const FADE_OUT = ((T.dotDur * 0.8) / DOT_PERIOD).toFixed(4);

const POP = { type: 'spring', stiffness: 320, damping: 16 } as const;

// SVG frame around the card origin, wide enough for every chip and curve.
const BOX = { x: -320, y: -260, w: 340, h: 740 };

export function HeroWorldBackdrop({ className = '' }: { className?: string }) {
  return (
    <img
      src="/img/world-dots.svg"
      alt=""
      aria-hidden
      decoding="async"
      className={`pointer-events-none absolute max-w-none select-none ${className}`}
      style={{ width: MAP.w, height: MAP.h, left: MAP.left, top: MAP.top }}
    />
  );
}

export function HeroSourceFlow({ reduced, className = '' }: { reduced: boolean; className?: string }) {
  const { t } = useTranslation('home');
  return (
    <div aria-hidden className={`pointer-events-none absolute left-0 top-0 ${className}`}>
      <svg
        className="absolute overflow-visible"
        style={{ left: BOX.x, top: BOX.y, width: BOX.w, height: BOX.h }}
        viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`}
        fill="none"
      >
        {SOURCES.map(({ key, x, y, top }, i) => {
          const d = curve(x, y, top);
          return (
            <g key={key}>
              <motion.path
                d={d}
                stroke="#D4AF37"
                strokeWidth={1.4}
                strokeLinecap="round"
                initial={reduced ? false : { pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 0.75 }}
                transition={{ delay: T.draw + i * T.chipStep, duration: T.drawDur, ease: [0.65, 0, 0.35, 1] }}
              />
              {!reduced && (
                <circle r={3.5} fill="#D4AF37" opacity={0}>
                  {/* SMIL, not framer: one repeating timeline per dot, the run in
                      the first RUN share of each period, at rest at the end after. */}
                  <animateMotion
                    dur={`${DOT_PERIOD}s`}
                    begin={`${T.dot + i * 0.12}s`}
                    repeatCount="indefinite"
                    path={d}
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
                    begin={`${T.dot + i * 0.12}s`}
                    repeatCount="indefinite"
                  />
                </circle>
              )}
            </g>
          );
        })}
        {/* Merge point — where every source arrives: the question field. */}
        <motion.circle
          cx={MERGE.x}
          cy={MERGE.y}
          r={5}
          fill="#D4AF37"
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          initial={reduced ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: T.merge, ...POP }}
        />
      </svg>

      {SOURCES.map(({ key, x, y, Icon }, i) => (
        // Outer div centres the chip on its point; framer owns the inner transform.
        <div key={key} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: x, top: y }}>
          <motion.div
            className="flex items-center gap-2 whitespace-nowrap rounded-full border border-stroke bg-surface py-2 pl-3 pr-4 text-body-sm font-medium text-fg shadow-md"
            initial={reduced ? false : { scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: T.chip + i * T.chipStep, ...POP }}
          >
            <Icon size={16} strokeWidth={1.8} className="text-fg-brand" />
            {t(`heroWorld.sources.${key}`)}
          </motion.div>
        </div>
      ))}
    </div>
  );
}

/** When the merge dot lands, the card answers once with a soft gold glow. */
export const CARD_GLOW_DELAY = T.merge + 0.1;
