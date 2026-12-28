import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { useInViewOnce } from '../../lib/useInViewOnce';

// ─── ClosingBand · the one closing call to action of the marketing pages ─────
// Canvas "Abschlussband" · Variante C "Weg mündet im Knopf" (user choice
// 2026-12-27, with the correction that the buttons sit close to the line, one
// on either side). Until then every page built its own closing row — a line of
// text and a button behind a hairline — and the user asked for one component
// that is used in all of those places.
//
// The Gradient lies as a floor in perspective, the gold way runs across it
// towards the reader's next step and ends between the two actions. With a
// single action the button stands on the way.
//
// The way draws once, when the band scrolls into view. Nothing loops and
// nothing pulses: a closing band that keeps moving would be urgency by other
// means, and urgency is not ours to use (DNA: "Dringlichkeit ist keine
// Verkaufstaktik"). Reduced motion renders the finished picture.

export interface ClosingAction {
  label: string;
  onClick: () => void;
}

interface Props {
  title: string;
  lead?: string;
  /** The filled action. It stands right of the way, or on it when alone. */
  primary: ClosingAction;
  /** The quieter second way in. It stands left of the way. */
  secondary?: ClosingAction;
  /** Heading level: h2 where the band is its own section, h3 inside one. */
  as?: 'h2' | 'h3';
}

const EASE = [0.65, 0, 0.35, 1] as const;

export function ClosingBand({ title, lead, primary, secondary, as: Heading = 'h3' }: Props) {
  const reduced = useReducedMotion() ?? false;
  const [ref, inView] = useInViewOnce<HTMLDivElement>('-80px');
  const show = reduced || inView;

  return (
    <div
      ref={ref}
      data-testid="closing-band"
      className="relative overflow-hidden rounded-2xl text-fg"
    >
      {/* The floor and the way — a drawing, nothing to read. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ perspective: '700px', perspectiveOrigin: '50% 12%' }}
      >
        <div
          className="absolute left-1/2 top-[120px] h-[1400px] w-[2400px] -translate-x-1/2"
          style={{ transformStyle: 'preserve-3d' }}
        >
          <div
            className="absolute inset-0"
            style={{
              transformOrigin: '50% 0',
              transform: 'rotateX(74deg)',
              backgroundImage: [
                'repeating-linear-gradient(0deg, color-mix(in srgb, currentColor 8%, transparent) 0 2px, transparent 2px 120px)',
                'repeating-linear-gradient(90deg, color-mix(in srgb, currentColor 6%, transparent) 0 2px, transparent 2px 150px)',
                'var(--gradient-stage)',
              ].join(','),
            }}
          >
            <motion.span
              data-testid="closing-way"
              className="absolute left-1/2 top-0 block h-full w-2 -translate-x-1/2 bg-brand-accent"
              style={{ transformOrigin: '50% 100%' }}
              initial={reduced ? false : { scaleY: 0 }}
              animate={show ? { scaleY: 1 } : { scaleY: 0 }}
              transition={{ duration: 1.5, ease: EASE }}
            />
          </div>
        </div>
        {/* The horizon runs out into the page. */}
        <div className="absolute inset-0 bg-gradient-to-b from-surface from-[46%] to-transparent to-[88%]" />
      </div>

      <div className="relative px-5 pb-16 pt-[48px] text-center sm:pb-20 sm:pt-14">
        <Heading className="mx-auto max-w-[820px] font-title text-[1.75rem] leading-tight tracking-tight text-fg lg:text-[2.25rem]">
          {title}
        </Heading>
        {lead && (
          <p className="mx-auto mt-3 max-w-[640px] text-body leading-relaxed text-fg-secondary">{lead}</p>
        )}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 14 }}
          animate={show ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
          transition={{ duration: 0.5, ease: 'easeOut', delay: reduced ? 0 : 1.1 }}
          className={
            secondary
              ? 'mt-9 flex flex-col items-center gap-3 sm:grid sm:grid-cols-2 sm:items-start sm:gap-7'
              : 'mt-9 flex justify-center'
          }
        >
          {secondary && (
            <div className="flex w-full justify-center sm:justify-end">
              <Button size="lg" variant="outline" className="bg-surface" onClick={secondary.onClick}>
                {secondary.label}
              </Button>
            </div>
          )}
          <div className={secondary ? 'flex w-full justify-center sm:justify-start' : ''}>
            <Button size="lg" variant="primary" onClick={primary.onClick}>
              {primary.label}
              <ArrowRight size={17} className="ml-1.5" aria-hidden />
            </Button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
