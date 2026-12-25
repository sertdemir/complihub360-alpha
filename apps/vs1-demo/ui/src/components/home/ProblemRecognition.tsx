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
// As ONE WAY INTO THE DEPTH since 2026-12-25 (canvas choice "Startseite C").
// The four cards on a panel are gone: the Gradient now lies as a floor in
// perspective with a gold way down its middle, the four statements stand
// beside that way as stations, and the view travels from one to the next. The
// way does not lead to a threat — it leads to the closing note, which is why
// that note still stands under the scene, unchanged.
//
// The scene is a drawing for sighted readers on wide screens; the four
// statements are also a plain list. That list is all there is below 1024px and
// with reduced motion, and it is what assistive technology reads at any width.
//
// Copy lives in home.json → problemRecognition.* (en/de/es/tr).

const COUNT = 4;
const DEPTH = 520; // px between two stations
const SIDE = 150; // px a station stands off the way
const LOOP = 16; // s for one journey, including the reset
const DWELL = 2.6; // s the view rests at a station
const TRAVEL = 1.2; // s between two stations
const RESET = 15.4; // s at which the view jumps back, hidden by the veil

const at = (s: number) => s / LOOP;
/** When the view arrives at station k, and when it leaves it again. */
export function stationTimes(k: number): { arrive: number; leave: number } {
  const arrive = k * (DWELL + TRAVEL);
  return { arrive, leave: k === COUNT - 1 ? RESET : arrive + DWELL };
}

function cameraTrack() {
  const z: number[] = [];
  const times: number[] = [];
  for (let k = 0; k < COUNT; k++) {
    const { arrive, leave } = stationTimes(k);
    z.push(k * DEPTH, k * DEPTH);
    times.push(at(arrive), at(leave));
  }
  // …and back to the start in one frame, under the veil.
  z.push(0, 0);
  times.push(at(RESET + 0.05), 1);
  // Rest is linear, travel eases in and out.
  const ease = z.slice(1).map((_, i) => (i % 2 === 1 && i < 2 * COUNT - 1 ? ([0.65, 0, 0.35, 1] as const) : 'linear'));
  return { z, times, ease };
}

export function ProblemRecognition() {
  const { t } = useTranslation('home');
  const reduced = useReducedMotion() ?? false;
  const [ref, inView] = useInViewOnce<HTMLDivElement>('-120px');
  const cam = cameraTrack();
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

      {/* ── The way into the depth · wide screens with motion only ── */}
      {!reduced && (
        <div
          ref={ref}
          aria-hidden
          data-testid="problem-scene"
          className="relative mt-6 hidden h-[350px] overflow-hidden text-fg desktop-s:block"
          style={{ perspective: '820px', perspectiveOrigin: '50% 8%' }}
        >
          <motion.div
            className="absolute left-1/2 top-0 h-full w-0"
            style={{ transformStyle: 'preserve-3d' }}
            initial={{ z: 0 }}
            animate={inView ? { z: cam.z } : { z: 0 }}
            transition={{ duration: LOOP, times: cam.times, ease: cam.ease, repeat: Infinity }}
          >
            {/* The floor: the Gradient, a grid in the text colour, the gold way. */}
            <div
              className="absolute"
              style={{
                left: -900,
                top: 330,
                width: 1800,
                height: 3200,
                transformOrigin: '50% 0',
                transform: 'translateZ(500px) rotateX(-90deg)',
                backgroundImage: [
                  'linear-gradient(90deg, transparent 896px, rgba(212,175,55,.85) 896px, rgba(212,175,55,.85) 904px, transparent 904px)',
                  'repeating-linear-gradient(0deg, color-mix(in srgb, currentColor 10%, transparent) 0 2px, transparent 2px 130px)',
                  'repeating-linear-gradient(90deg, color-mix(in srgb, currentColor 7%, transparent) 0 2px, transparent 2px 150px)',
                  'var(--gradient-stage)',
                ].join(','),
              }}
            />
            {items.map((item, k) => {
              const { leave } = stationTimes(k);
              // A station the view has passed fades, so it never slides
              // through the reader's face. Fades sit on the leaves — an
              // opacity on the 3D parent would flatten the whole scene.
              const fade =
                k < COUNT - 1 && inView
                  ? {
                      animate: { opacity: [1, 1, 0, 0, 1] },
                      transition: {
                        duration: LOOP,
                        times: [0, at(leave), at(leave + 0.35), at(RESET), 1],
                        ease: 'linear' as const,
                        repeat: Infinity,
                      },
                    }
                  : {};
              return (
                <div
                  key={item.num}
                  className="absolute top-[60px] w-[290px]"
                  style={{
                    left: k % 2 === 0 ? -SIDE : SIDE,
                    marginLeft: -145,
                    transform: `translateZ(${-k * DEPTH}px)`,
                  }}
                >
                  <motion.div
                    {...fade}
                    className="relative rounded-[14px] border border-stroke-subtle bg-surface px-5 pb-5 pt-[18px] shadow-[0_24px_60px_-28px_rgba(2,22,17,0.3)] dark:bg-surface-secondary"
                  >
                    <span className="block font-ui text-[1.125rem] font-bold leading-none tabular-nums text-fg-accent-emphasis">
                      {item.num}
                    </span>
                    <p className="mt-2.5 font-copy text-[1.0625rem] font-bold leading-snug text-fg">{item.title}</p>
                    {item.desc && <p className="mt-1.5 text-body-2xs leading-relaxed text-fg-secondary">{item.desc}</p>}
                  </motion.div>
                  <motion.span
                    {...fade}
                    className="absolute left-1/2 top-full block h-[150px] w-0.5 bg-gradient-to-b from-brand-accent to-brand-accent/20"
                  />
                </div>
              );
            })}
          </motion.div>
          {/* The horizon runs out into the page… */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-surface from-0% to-transparent to-30%" />
          {/* …and the veil hides the jump back to the first station. */}
          <motion.div
            className="pointer-events-none absolute inset-0 bg-surface"
            initial={{ opacity: 1 }}
            animate={inView ? { opacity: [1, 0, 0, 1, 1] } : { opacity: 1 }}
            transition={{ duration: LOOP, times: [0, at(0.5), at(14.8), at(15.35), 1], ease: 'linear', repeat: Infinity }}
          />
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
