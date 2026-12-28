import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { SectionEyebrow } from '../providers/SectionHeading';
import { useInViewOnce } from '../../lib/useInViewOnce';
import { RoleFigure } from './RoleFigure';
import { DESK_MOVES, FOUNDER_MOVES, TABLET_MOVES, type Choreography } from './figureRig';
import { HERO_ROLES, type HeroRole } from './SolutionsHero';

// ─── /solutions · the three roles on one stage ───────────────────────────────
// Canvas choice "Rollen C" (2026-12-25). The section used to be a rail next to
// a tall white dossier card; it is now one low band without a card: the role
// list on the left is the control, the three figures of the hero stand on a
// stage in the middle — the chosen one in front and moving, the other two
// behind it, small and grey — and the three things CompliHub360 takes off that
// role's desk are set as plain lines on the right.
//
// The stage turns to the next role every few seconds until the reader touches
// anything; from then on it is theirs. Below 1024px there are no figures
// (Aktamir, 2026-12-23: not needed on small screens) — list and lines stack.
//
// The per-role figures that closed the old card are gone with it. The numbers
// that hold for every role stand in the page's own row further down.

const ANCHOR_KEY: Record<HeroRole, string> = {
  founders: 'solutions.anchorFounders',
  operations: 'solutions.anchorOperations',
  counsel: 'solutions.anchorCounsel',
};
const MOVES: Record<HeroRole, Choreography> = {
  founders: FOUNDER_MOVES,
  operations: DESK_MOVES,
  counsel: TABLET_MOVES,
};
/** Which three lines each role lists — keys the page already had. */
const ROWS: Record<HeroRole, { title: string; body: string }[]> = {
  founders: [
    { title: 'pain1Title', body: 'pain1Desc' },
    { title: 'pain2Title', body: 'pain2Desc' },
    { title: 'pain3Title', body: 'pain3Desc' },
  ],
  operations: [
    { title: 'card1Title', body: 'card1Solution' },
    { title: 'card2Title', body: 'card2Solution' },
    { title: 'card3Title', body: 'card3Solution' },
  ],
  counsel: [
    { title: 'benefit1Title', body: 'benefit1Desc' },
    { title: 'benefit2Title', body: 'benefit2Desc' },
    { title: 'benefit3Title', body: 'benefit3Desc' },
  ],
};

export const ROLE_TURN_MS = 6000;

/** Where a figure stands, by how many places it is behind the chosen one. */
const SLOTS = [
  { x: 0, y: 0, scale: 1, opacity: 1, filter: 'grayscale(0)' },
  { x: 108, y: -118, scale: 0.46, opacity: 0.5, filter: 'grayscale(1)' },
  { x: -108, y: -118, scale: 0.46, opacity: 0.5, filter: 'grayscale(1)' },
] as const;

export function slotOf(roleIndex: number, activeIndex: number, count = HERO_ROLES.length): number {
  return (((roleIndex - activeIndex) % count) + count) % count;
}

export function RolesStage({ pickId, onStart }: { pickId: HeroRole | null; onStart: () => void }) {
  const { t } = useTranslation('common');
  const reduced = useReducedMotion() ?? false;
  const [ref, inView] = useInViewOnce<HTMLDivElement>('-120px');
  const [index, setIndex] = useState(0);
  const [touched, setTouched] = useState(false);
  const panelId = useId();
  // Without the stage there is nothing to watch turn, and a panel that swaps
  // its text under a reader on a phone only moves the page — so the rotation
  // belongs to the layout that has the figures.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 1024px)');
    if (!mq) return;
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  const running = inView && wide && !reduced && !touched;

  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % HERO_ROLES.length), ROLE_TURN_MS);
    return () => window.clearTimeout(id);
  }, [running, index]);

  // The hero's "to this role" link.
  useEffect(() => {
    if (!pickId) return;
    setIndex(HERO_ROLES.indexOf(pickId));
    setTouched(true);
  }, [pickId]);

  const choose = (i: number) => {
    setTouched(true);
    setIndex(i);
  };
  const role = HERO_ROLES[index];

  return (
    <div
      ref={ref}
      className="flex flex-col gap-8 desktop-s:flex-row desktop-s:items-start desktop-s:gap-6 desktop-m:gap-8"
      onFocusCapture={() => setTouched(true)}
    >
      {/* ── The control ── */}
      <div className="desktop-s:w-[270px] desktop-s:shrink-0 desktop-m:w-[290px]">
        <SectionEyebrow tone="brand">{t('solutions.roles.eyebrow')}</SectionEyebrow>
        <h2 className="mt-2.5 font-title text-[1.75rem] leading-tight tracking-tight text-fg lg:text-[2rem]">
          {t('solutions.roles.title')}
        </h2>
        <div
          role="tablist"
          aria-orientation="vertical"
          aria-label={t('solutions.roles.eyebrow')}
          className="mt-5 divide-y divide-stroke-subtle border-y border-stroke-subtle"
        >
          {HERO_ROLES.map((id, i) => {
            const active = i === index;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={panelId}
                onClick={() => choose(i)}
                onMouseEnter={() => choose(i)}
                className="group relative block w-full py-3 pl-[22px] text-left"
              >
                <span
                  aria-hidden
                  className={`absolute left-0 top-[1.2rem] h-2 w-2 rounded-full bg-brand-accent transition-all duration-300 ${
                    active ? 'scale-100 opacity-100' : 'scale-0 opacity-0'
                  }`}
                />
                <span
                  className={`block text-body-md font-bold leading-snug transition-colors duration-300 ${
                    active ? 'text-fg' : 'text-fg-tertiary group-hover:text-fg-secondary'
                  }`}
                >
                  {t(ANCHOR_KEY[id])}
                </span>
                <span
                  className={`mt-0.5 block text-body-2xs leading-relaxed transition-colors duration-300 ${
                    active ? 'text-fg-secondary' : 'text-fg-tertiary'
                  }`}
                >
                  {t(`solutions.${id}.railSub`)}
                </span>
              </button>
            );
          })}
        </div>
        <Button size="sm" variant="primary" className="mt-6" onClick={onStart}>
          {t('solutions.cta.btnAssessment')}
          <ArrowRight size={15} className="ml-1.5" />
        </Button>
      </div>

      {/* ── The stage ── decoration: every word it stands for is text beside
          it. The two figures at the back can be clicked, as a shortcut for the
          list; they are not in the tab order, the list is. */}
      <div aria-hidden className="relative hidden h-[310px] w-[240px] shrink-0 desktop-s:block desktop-m:h-[380px] desktop-m:w-[300px]">
        {/* Drawn at one size and scaled as a whole where the row is tight, so
            the figures keep their places relative to each other. */}
        <div className="absolute bottom-0 left-1/2 h-[380px] w-[300px] origin-bottom -translate-x-1/2 scale-[0.8] desktop-m:scale-100">
        <div className="absolute inset-x-0 bottom-0 h-[104px] rounded-[50%] bg-gradient-stage">
          <span className="absolute inset-x-[11%] inset-y-[20%] rounded-[50%] border border-fg/10" />
          <span className="absolute inset-x-[24%] inset-y-[36%] rounded-[50%] border border-fg/10" />
        </div>
        {HERO_ROLES.map((id, i) => {
          const slot = slotOf(i, index);
          const front = slot === 0;
          return (
            <div
              key={id}
              className="pointer-events-none absolute inset-x-0 bottom-9 flex justify-center"
              style={{ zIndex: front ? 2 : 1 }}
            >
              <motion.div
                data-testid={`stage-figure-${id}`}
                data-slot={slot}
                className={front ? '' : 'pointer-events-auto cursor-pointer'}
                style={{ transformOrigin: '50% 100%' }}
                initial={false}
                animate={SLOTS[slot]}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 120, damping: 19, filter: { duration: 0.45 }, opacity: { duration: 0.45 } }
                }
                onClick={front ? undefined : () => choose(i)}
              >
                <RoleFigure moves={MOVES[id]} animated={front && inView && !reduced} />
              </motion.div>
            </div>
          );
        })}
        </div>
      </div>

      {/* ── What it takes off that role's desk ── */}
      <div
        id={panelId}
        role="tabpanel"
        aria-live={running ? 'off' : 'polite'}
        className="min-w-0 flex-1 desktop-s:min-h-[380px] desktop-s:pt-1"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={role}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, transition: { duration: 0.18 } }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          >
            <p className="text-body-3xs font-bold uppercase tracking-[0.12em] text-fg-accent-strong">
              {t(`solutions.${role}.overline`)}
            </p>
            <h3 className="mt-2.5 font-copy text-[1.375rem] font-semibold leading-tight text-fg">
              {t(`solutions.${role}.title`)}
            </h3>
            <ul className="mt-5 divide-y divide-stroke-subtle border-t border-stroke-subtle">
              {ROWS[role].map((row, j) => (
                <motion.li
                  key={row.title}
                  initial={reduced ? false : { opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.4, ease: 'easeOut', delay: 0.12 + j * 0.09 }}
                  className="relative py-3 pl-[34px]"
                >
                  <span aria-hidden className="absolute left-0 top-[1.3rem] h-[3px] w-[22px] rounded-full bg-brand-accent" />
                  <p className="text-body-sm font-bold leading-snug text-fg">{t(`solutions.${role}.${row.title}`)}</p>
                  <p className="mt-1 text-body-2xs leading-relaxed text-fg-tertiary">{t(`solutions.${role}.${row.body}`)}</p>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
