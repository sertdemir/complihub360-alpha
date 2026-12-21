import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

// ─── Shared hero motion ──────────────────────────────────────────────────────
// The headline language of the homepage hero (Abnahme 2026-12-06), taken out
// of HomeHeroWorld so every page hero speaks it the same way (Nutzerwunsch
// 2026-12-07, "So funktioniert es" first): words slide in out of a blur one
// after another, then a gold marker draws under the highlighted words.
// prefers-reduced-motion: callers pass `reduced` and get the end state.

export const WORD_STAGGER = 0.07;
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;

/** Words slide in out of a 12 px blur, one after another. */
export function BlurWords({ text, from, reduced }: { text: string; from: number; reduced: boolean }) {
  const words = text.split(' ').filter(Boolean);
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

/** Number of words BlurWords will animate for `text`. */
export function wordCount(text: string): number {
  return text.split(' ').filter(Boolean).length;
}

/** When the marker starts: after the last headline word has landed. */
export function markerDelayFor(words: number): number {
  return words * WORD_STAGGER + 0.2;
}

/**
 * The gold marker under highlighted headline words. Place it inside a
 * `relative` span; it stretches to that span's width. Hidden below lg, where
 * the headline wraps freely and a stretched stroke would read as a smear.
 */
export function GoldMarker({ delay, reduced, className = '' }: { delay: number; reduced: boolean; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 600 12"
      preserveAspectRatio="none"
      className={`absolute -bottom-1 left-0 hidden h-3 w-full lg:block ${className}`}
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
        transition={{ delay, duration: 1.2, ease: EASE_IN_OUT }}
      />
    </svg>
  );
}

/**
 * A page hero's headline in the shared motion: `pre` and `post` in the text
 * colour, `gold` highlighted with the marker under it. Takes the three parts
 * the locale files already carry (title.pre / .gold / .post), spaces included,
 * so a page swaps its static <GoldWord> headline for this without new copy.
 *
 * Punctuation that follows the gold word directly ("Seite" + ".") stays glued
 * to it — each animated word is an inline-block, and a lone full stop would
 * otherwise be free to wrap onto a line of its own.
 */
export function HeroTitle({ pre, gold, post = '' }: { pre: string; gold: string; post?: string }) {
  const reduced = useReducedMotion() ?? false;
  const preText = pre.trim();
  const goldText = gold.trim();
  const glued = /^\s/.test(post) || /\s$/.test(gold) ? '' : (post.match(/^\S+/)?.[0] ?? '');
  const rest = post.slice(glued.length).trim();
  const preWords = wordCount(preText);
  const goldWords = wordCount(goldText);
  const gluedWords = glued ? 1 : 0;
  const total = preWords + goldWords + gluedWords + wordCount(rest);
  const single = goldWords === 1;
  return (
    <>
      <BlurWords text={preText} from={0} reduced={reduced} />
      {preText && (/\s$/.test(pre) || /^\s/.test(gold)) ? ' ' : null}
      <span className={single ? 'whitespace-nowrap' : undefined}>
        <span className={`relative pb-1 text-fg-accent-emphasis ${single ? 'inline-block' : 'lg:inline-block'}`}>
          <BlurWords text={goldText} from={preWords} reduced={reduced} />
          <GoldMarker delay={markerDelayFor(total)} reduced={reduced} />
        </span>
        {glued ? <BlurWords text={glued} from={preWords + goldWords} reduced={reduced} /> : null}
      </span>
      {rest ? ' ' : null}
      {rest ? <BlurWords text={rest} from={preWords + goldWords + gluedWords} reduced={reduced} /> : null}
    </>
  );
}

/**
 * Eyebrow, lead and whatever else sits around a hero headline: a short rise,
 * played once on load. Replaces <Reveal> in a hero, whose scroll-triggered
 * fade would otherwise run over the headline's own word-by-word entrance.
 */
export function HeroRise({ delay = 0, className, children }: { delay?: number; className?: string; children: ReactNode }) {
  const reduced = useReducedMotion() ?? false;
  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.6, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}
