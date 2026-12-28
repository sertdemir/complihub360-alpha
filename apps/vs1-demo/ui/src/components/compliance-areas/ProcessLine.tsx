import { motion, useReducedMotion } from 'framer-motion';
import { useInViewOnce } from '../../lib/useInViewOnce';

// ─── ProcessLine · "Drei Stationen an der Goldlinie" ─────────────────────────
// Canvas "Bereichsseite · Ablauf" · Variante A (user choice 2026-12-27). The
// three sentences about how the product gets there used to be three numbered
// rows beside the heading, some 560px tall and still. Now a gold line draws
// from left to right, a point settles at each station and the step appears
// under it — the sequence is in the picture, not only in the numbers.
//
// The line draws once on arrival. Below 1024px the stations stand under one
// another on a vertical line; reduced motion shows the finished picture.

export interface ProcessStep {
  name: string;
  body: string | null;
}

/** When station `k` of `count` lights up, in seconds after the line starts. */
export function stationDelay(k: number, count: number, lineSeconds = 1.8): number {
  return count <= 1 ? 0 : (k / count) * lineSeconds;
}

export function ProcessLine({ steps }: { steps: ProcessStep[] }) {
  const reduced = useReducedMotion() ?? false;
  const [ref, inView] = useInViewOnce<HTMLOListElement>('-100px');
  const show = reduced || inView;
  const LINE = 1.8;

  return (
    <ol
      ref={ref}
      data-testid="process-line"
      className="relative mt-9 grid gap-8 pl-7 desktop-s:grid-flow-col desktop-s:auto-cols-fr desktop-s:gap-10 desktop-s:pl-0 desktop-s:pt-0"
    >
      {/* The line: vertical on small screens, horizontal from 1024px. */}
      <motion.span
        aria-hidden
        className="absolute left-[7px] top-2 h-[calc(100%-1rem)] w-0.5 origin-top bg-brand-accent desktop-s:left-0 desktop-s:top-[7px] desktop-s:h-0.5 desktop-s:w-full desktop-s:origin-left"
        initial={reduced ? false : { scale: 0 }}
        animate={show ? { scale: 1 } : { scale: 0 }}
        transition={{ duration: LINE, ease: 'linear' }}
      />
      {steps.map((step, i) => {
        const delay = reduced ? 0 : stationDelay(i, steps.length, LINE);
        return (
          <li key={step.name} className="relative min-w-0">
            <motion.span
              aria-hidden
              className="absolute -left-7 top-0.5 block h-4 w-4 rounded-full bg-brand-accent shadow-[0_0_0_6px_rgba(212,175,55,0.2)] desktop-s:left-0 desktop-s:top-0"
              initial={reduced ? false : { scale: 0 }}
              animate={show ? { scale: 1 } : { scale: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 18, delay }}
            />
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 14 }}
              animate={show ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
              transition={{ duration: 0.5, ease: 'easeOut', delay: delay + 0.15 }}
              className="desktop-s:pt-10"
            >
              <span className="block font-ui text-[1.875rem] font-bold leading-none tabular-nums text-fg-brand">
                {String(i + 1).padStart(2, '0')}
              </span>
              <p className="mt-3 text-body font-bold leading-snug text-fg">{step.name}</p>
              {step.body && (
                <p className="mt-1.5 max-w-[420px] text-body-sm leading-relaxed text-fg-secondary">{step.body}</p>
              )}
            </motion.div>
          </li>
        );
      })}
    </ol>
  );
}
