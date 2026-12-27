import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { Container } from '../ui/Container';
import { SectionEyebrow, GoldWord, Reveal, Stagger, StaggerItem } from '../providers/SectionHeading';
import { useInViewOnce } from '../../lib/useInViewOnce';

// ─── S2 — Problem Recognition · Brand & Marketing Map V1 §4/§5 ───────────────
// The section the report found missing: the reader should recognise their own
// situation before we say anything about the product. Four pains in the wording
// of the Website Implementation Handover 1.0 (§2): answers that all sound right,
// not knowing what you need, time to find help, providers hard to compare.
// The handover replaces the earlier set, "Sold more than you need" included.
//
// §5 rules out fear, so there is deliberately no penalty, no deadline and no
// "you may be exposed" anywhere in here. The closing note is the whole point of
// the section: the reader does not have a problem, they have an unclear picture
// — which is why it stands large and upright, not as an italic afterthought
// (canvas review 2026-08-25).
//
// As FOUR ANSWERS IN THE ROOM since 2026-12-27 (canvas choice "Startseite A";
// it replaces "C · Weg in die Tiefe" of 2026-12-25, which travelled a gold way
// from station to station and stood some 880px tall). The four statements now
// float at different depths: the ones at the back are smaller and out of
// focus, and in turn one steps forward and becomes sharp. That is the picture
// the section describes — several answers at once, none of them clear — and it
// resolves, one at a time, without a single word of warning.
//
// The scene is a drawing for sighted readers on wide screens; the four
// statements are also a plain list. That list is all there is below 1024px and
// with reduced motion, and it is what assistive technology reads at any width.
//
// Copy lives in home.json → problemRecognition.* (en/de/es/tr).

const COUNT = 4;
const DWELL_MS = 3600;

/** Where each statement floats: off the middle, up or down, and how far back. */
const PLACE = [
  { x: -345, y: 6, back: -300 },
  { x: -115, y: 54, back: -420 },
  { x: 115, y: -4, back: -340 },
  { x: 345, y: 44, back: -460 },
] as const;

/** Depth of statement `i` while `active` is in focus: 0 is the focal plane. */
export function depthOf(i: number, active: number): number {
  return i === active ? 0 : PLACE[i % PLACE.length].back;
}

export function ProblemRecognition() {
  const { t } = useTranslation('home');
  const reduced = useReducedMotion() ?? false;
  const [ref, inView] = useInViewOnce<HTMLDivElement>('-120px');
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (reduced || !inView || held) return;
    const id = window.setInterval(() => setActive((n) => (n + 1) % COUNT), DWELL_MS);
    return () => window.clearInterval(id);
  }, [reduced, inView, held]);
  const items = Array.from({ length: COUNT }, (_, i) => ({
    num: String(i + 1).padStart(2, '0'),
    title: t(`problemRecognition.items.${i}.title`),
    // Seit dem Handover 1.0 (§2) ist ein Schmerzpunkt im Englischen ein
    // einziger Satz; eine leere Beschreibung ergibt keinen Absatz.
    desc: t(`problemRecognition.items.${i}.desc`),
  }));

  return (
    <section id="why-this-is-hard" className="bg-surface py-16 lg:py-20">
      <Container size="xl">
        <Reveal className="mx-auto flex max-w-[820px] flex-col items-center gap-4 text-center">
          <SectionEyebrow tone="brand">{t('problemRecognition.eyebrow')}</SectionEyebrow>
          <h2 className="font-title text-[2rem] leading-tight tracking-tight text-fg lg:text-[2.25rem]">
            {t('problemRecognition.title.pre')}
            <GoldWord>{t('problemRecognition.title.gold')}</GoldWord>
            {t('problemRecognition.title.post')}
          </h2>
          <p className="max-w-[760px] text-body-md leading-relaxed text-fg-secondary">
            {t('problemRecognition.lead')}
          </p>
        </Reveal>
      </Container>

      {/* ── Four answers in the room · wide screens with motion only ── */}
      {!reduced && (
        <div
          ref={ref}
          aria-hidden
          data-testid="problem-scene"
          className="relative mx-auto mt-8 hidden h-[250px] max-w-[1040px] desktop-s:block"
          style={{ perspective: '1100px', perspectiveOrigin: '50% 40%' }}
          onMouseEnter={() => setHeld(true)}
          onMouseLeave={() => setHeld(false)}
        >
          {/* The Gradient as a soft ground the statements float above. */}
          <div className="absolute inset-x-[8%] bottom-0 h-[110px] rounded-[50%] bg-gradient-stage opacity-80 blur-xl" />
          {items.map((item, i) => {
            const place = PLACE[i];
            const front = i === active;
            return (
              <motion.div
                key={item.num}
                className="absolute left-1/2 top-3 w-[250px]"
                style={{ marginLeft: -125, zIndex: front ? 2 : 1 }}
                initial={false}
                animate={{
                  x: place.x,
                  y: front ? 18 : place.y,
                  z: inView ? depthOf(i, active) : place.back,
                  opacity: front && inView ? 1 : 0.5,
                  filter: front && inView ? 'blur(0px)' : 'blur(2.5px)',
                }}
                transition={{ duration: 1, ease: [0.65, 0, 0.35, 1] }}
                onMouseEnter={() => setActive(i)}
              >
                <div className="rounded-[14px] border border-stroke-subtle bg-surface px-5 pb-5 pt-[18px] shadow-[0_24px_60px_-28px_rgba(2,22,17,0.3)] dark:bg-surface-secondary">
                  <span className="block font-ui text-[1.125rem] font-bold leading-none tabular-nums text-fg-accent-emphasis">
                    {item.num}
                  </span>
                  <p className="mt-2.5 font-copy text-[1.0625rem] font-bold leading-snug text-fg">{item.title}</p>
                  {item.desc && <p className="mt-1.5 text-body-2xs leading-relaxed text-fg-secondary">{item.desc}</p>}
                  <span
                    className={`mt-3.5 block h-0.5 origin-left bg-brand-accent transition-transform duration-700 ${
                      front ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <Container size="xl">
        {/* The same four statements as a plain list: all there is on small
            screens and with reduced motion, and what a screen reader gets. */}
        <Stagger
          stagger={0.14}
          className={`mx-auto mt-10 max-w-[560px] space-y-5 border-l-2 border-brand-accent/60 pl-6 ${
            reduced ? '' : 'desktop-s:sr-only'
          }`}
        >
          {items.map((item) => (
            <StaggerItem key={item.num}>
              <span className="font-ui text-body-md font-bold tabular-nums text-fg-accent-emphasis">{item.num}</span>
              <p className="mt-1 font-copy text-[1.125rem] font-bold leading-snug text-fg">{item.title}</p>
              {item.desc && <p className="mt-1.5 text-body-sm leading-relaxed text-fg-secondary">{item.desc}</p>}
            </StaggerItem>
          ))}
        </Stagger>

        <Reveal delay={0.15}>
          <p className="mx-auto mt-10 max-w-2xl text-center font-copy text-[1.375rem] font-semibold leading-snug text-fg-brand desktop-s:mt-8">
            {t('problemRecognition.note')}
          </p>
        </Reveal>
      </Container>
    </section>
  );
}
