import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { useInViewOnce } from '../../lib/useInViewOnce';

// ─── ClosingBand · the one closing call to action of the marketing pages ─────
// Canvas "Abschlussband" · Variante E "Horizont" (user choice 2027-01-01). It
// replaces the floor with the gold way (Variante C, 2026-12-27): the user
// wanted other directions, and then no background surface at all — the band
// stands directly on the page.
//
// Rings open once from a point below the band, the innermost in gold, and a
// warm light rises behind them: a horizon the reader's next step leads
// towards. The drawing runs out softly on three sides, so there is no box.
//
// The rings open when the band scrolls into view. After that they keep
// travelling outwards, slowly, like a signal (user request 2027-01-02, which
// replaces "the rings open once and then stand still"). The pace is the point:
// one wave takes STEP_SECONDS to reach the place of the next, it never speeds
// up, and nothing at the buttons moves or pulses — a closing band that
// pressed the reader would be urgency by other means, and urgency is not ours
// to use (DNA: "Dringlichkeit ist keine Verkaufstaktik"). Reduced motion
// renders the finished picture and nothing travels.

export interface ClosingAction {
  label: string;
  onClick: () => void;
}

interface Props {
  title: string;
  lead?: string;
  /** The filled action. */
  primary: ClosingAction;
  /** The quieter second way in. It stands before the filled action. */
  secondary?: ClosingAction;
  /** Heading level: h2 where the band is its own section, h3 inside one. */
  as?: 'h2' | 'h3';
}

const EASE = [0.22, 1, 0.36, 1] as const;

/** Seconds a wave takes to travel from one ring's place to the next. */
export const STEP_SECONDS = 8;
/** How long the opening takes before the waves start to travel. */
const INTRO_MS = 3200;

const ringWidth = (place: number) => 300 + place * 290;
// Strength of the line at a place: nothing at the source, fading outwards,
// gone at the last place — so a wave appears and leaves without a jump.
const ringOpacity = (place: number) =>
  place <= 0 || place >= 7 ? 0 : Math.max(0.05, 0.26 - place * 0.032);

/** The travelling waves: each runs from its place to the next one, forever. */
export const RINGS = Array.from({ length: 7 }, (_, k) => ({
  from: { width: ringWidth(k), opacity: ringOpacity(k) },
  to: { width: ringWidth(k + 1), opacity: ringOpacity(k + 1) },
}));

// The drawing fades out to the left, to the right and downwards.
const SOFT_EDGES =
  'linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent), linear-gradient(180deg, #000 72%, transparent)';

export function ClosingBand({ title, lead, primary, secondary, as: Heading = 'h3' }: Props) {
  const reduced = useReducedMotion() ?? false;
  const [ref, inView] = useInViewOnce<HTMLDivElement>('-80px');
  const show = reduced || inView;
  // The waves start to travel once the opening has settled.
  const [travelling, setTravelling] = useState(false);
  useEffect(() => {
    if (reduced || !inView) return;
    const id = window.setTimeout(() => setTravelling(true), INTRO_MS);
    return () => window.clearTimeout(id);
  }, [reduced, inView]);

  return (
    <div ref={ref} data-testid="closing-band" className="relative overflow-hidden text-fg">
      {/* The horizon — a drawing, nothing to read. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{
          WebkitMaskImage: SOFT_EDGES,
          maskImage: SOFT_EDGES,
          WebkitMaskComposite: 'source-in',
          maskComposite: 'intersect',
        }}
      >
        {/* An svg, so the lines keep their weight while the waves grow. */}
        <svg className="absolute bottom-0 left-1/2 h-px w-px overflow-visible" fill="none">
          {RINGS.map((ring, k) => {
            const rx = ring.from.width / 2;
            const rxTo = ring.to.width / 2;
            // At rest every wave but the first stands at its place; the first
            // sits at the source, unseen, and is the next one to set out.
            return (
              <motion.ellipse
                key={ring.from.width}
                data-testid="closing-ring"
                cx={0}
                cy={1}
                // As a style: a presentation attribute cannot read a custom property.
                style={{ stroke: 'rgb(var(--color-border-brand))' }}
                strokeWidth={1.5}
                initial={
                  reduced
                    ? { rx, ry: rx * 0.3, opacity: ring.from.opacity }
                    : { rx: rx * 0.25, ry: rx * 0.075, opacity: 0 }
                }
                animate={
                  travelling
                    ? { rx: [rx, rxTo], ry: [rx * 0.3, rxTo * 0.3], opacity: [ring.from.opacity, ring.to.opacity] }
                    : show
                      ? { rx, ry: rx * 0.3, opacity: ring.from.opacity }
                      : { rx: rx * 0.25, ry: rx * 0.075, opacity: 0 }
                }
                transition={
                  travelling
                    ? { duration: STEP_SECONDS, ease: 'linear', repeat: Infinity }
                    : { duration: 2.2 + k * 0.1, ease: EASE, delay: reduced ? 0 : k * 0.12 }
                }
              />
            );
          })}
          {/* The source: the gold ring stays where it is. */}
          <motion.ellipse
            data-testid="closing-source"
            cx={0}
            cy={1}
            style={{ stroke: 'rgb(var(--color-border-accent))' }}
            strokeWidth={2}
            initial={reduced ? { rx: 150, ry: 45, opacity: 0.9 } : { rx: 37.5, ry: 11.25, opacity: 0 }}
            animate={show ? { rx: 150, ry: 45, opacity: 0.9 } : { rx: 37.5, ry: 11.25, opacity: 0 }}
            transition={{ duration: 2.2, ease: EASE }}
          />
        </svg>
        <motion.span
          className="absolute bottom-0 left-1/2 block h-[300px] w-[520px]"
          style={{
            marginLeft: -260,
            marginBottom: -150,
            borderRadius: '50%',
            background:
              'radial-gradient(rgb(var(--color-border-accent) / 0.6), rgb(var(--color-border-accent) / 0.3) 38%, rgb(var(--color-border-accent) / 0) 70%)',
          }}
          initial={reduced ? false : { y: 90, opacity: 0 }}
          animate={show ? { y: 0, opacity: 1 } : { y: 90, opacity: 0 }}
          transition={{ duration: 2.2, ease: EASE }}
        />
      </div>

      <div className="relative px-5 pb-[136px] pt-[48px] text-center sm:pb-[150px] sm:pt-14">
        <Heading className="mx-auto max-w-[820px] font-title text-[1.75rem] leading-tight tracking-tight text-fg lg:text-[2.25rem]">
          {title}
        </Heading>
        {lead && (
          <p className="mx-auto mt-3 max-w-[640px] text-body leading-relaxed text-fg-secondary">{lead}</p>
        )}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 14 }}
          animate={show ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
          transition={{ duration: 0.5, ease: 'easeOut', delay: reduced ? 0 : 0.6 }}
          className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
        >
          {secondary && (
            <Button size="lg" variant="outline" className="bg-surface" onClick={secondary.onClick}>
              {secondary.label}
            </Button>
          )}
          <Button size="lg" variant="primary" onClick={primary.onClick}>
            {primary.label}
            <ArrowRight size={17} className="ml-1.5" aria-hidden />
          </Button>
        </motion.div>
      </div>
    </div>
  );
}
