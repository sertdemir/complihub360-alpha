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
// The rings open once, when the band scrolls into view. Nothing loops and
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
  /** The filled action. */
  primary: ClosingAction;
  /** The quieter second way in. It stands before the filled action. */
  secondary?: ClosingAction;
  /** Heading level: h2 where the band is its own section, h3 inside one. */
  as?: 'h2' | 'h3';
}

const EASE = [0.22, 1, 0.36, 1] as const;

/** The rings, innermost first: width in px and strength of the line. */
export const RINGS = Array.from({ length: 7 }, (_, k) => ({
  width: 300 + k * 290,
  opacity: k === 0 ? 0.9 : Math.max(0.05, 0.26 - k * 0.032),
}));

// The drawing fades out to the left, to the right and downwards.
const SOFT_EDGES =
  'linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent), linear-gradient(180deg, #000 72%, transparent)';

export function ClosingBand({ title, lead, primary, secondary, as: Heading = 'h3' }: Props) {
  const reduced = useReducedMotion() ?? false;
  const [ref, inView] = useInViewOnce<HTMLDivElement>('-80px');
  const show = reduced || inView;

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
        {RINGS.map((ring, k) => (
          <motion.span
            key={ring.width}
            data-testid="closing-ring"
            className="absolute bottom-0 left-1/2 block"
            style={{
              width: ring.width,
              height: ring.width * 0.3,
              marginLeft: -ring.width / 2,
              marginBottom: -ring.width * 0.15,
              // 50 %, not rounded-full: a pixel radius would make a pill of it.
              borderRadius: '50%',
              borderStyle: 'solid',
              borderWidth: k === 0 ? 2 : 1.5,
              borderColor:
                k === 0 ? 'rgb(var(--color-border-accent))' : 'rgb(var(--color-border-brand))',
            }}
            initial={reduced ? false : { scale: 0.25, opacity: 0 }}
            animate={show ? { scale: 1, opacity: ring.opacity } : { scale: 0.25, opacity: 0 }}
            transition={{ duration: 2.2 + k * 0.1, ease: EASE, delay: reduced ? 0 : k * 0.12 }}
          />
        ))}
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
