import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { Typography } from '../ui/Typography';
import { DOMAIN_BY_SLUG } from '../../lib/domains';
import { useInViewOnce } from '../../lib/useInViewOnce';
import { AreaSectionHeading, useAreaEyebrows } from './AreaSectionHeading';
import type { MarketProfile } from '../../lib/marketProfiles';
import { belegLage } from '../../lib/penaltyCeiling';
import { obligationLabel } from '../../lib/obligationText';

interface Props {
  profile: MarketProfile;
}

// ─── The calendar · the one view no area page can assemble ───────────────────
// Every duty this market carries, across ALL areas, grouped by how often it
// falls due. An area page only ever knows one area, so it cannot say "nine
// duties out of six areas, one of them monthly" — and that sentence is what a
// reader planning a market actually needs.
//
// As ONE YEAR IN LANES since 2026-12-25 (canvas choice "Kalender A"): one lane
// per cadence, each with a track that spans a year. A gold pointer runs through
// the year once per loop and every pulse it passes lights up — twelve on the
// monthly lane, four on the quarterly, one on the annual, a bar that simply
// fills for what never pauses. The thread it replaces listed the cadences; this
// one lets the reader SEE that a monthly filing comes round twelve times while
// an annual one comes round once, which is the whole point of sorting by
// cadence.
//
// The track is a rhythm, not a date line. The engine knows how often a duty
// recurs and how much lead it needs, never the month it falls in, so the axis
// names only "start of year" and "end of year" and the annual lane says in
// words that its month differs from duty to duty. Do not put month names here.
//
// Each lane names its first duties in one line; the full list with statute and
// area sits behind one disclosure. Nothing the thread showed is gone — a duty
// without its source would be a claim, and this page does not make those.
//
// No fact grids and no detail pane: a duty is explained on its area page.
const RUN = 9; // seconds the pointer needs for the year
const LOOP = 12; // one full cycle, including the pause before it restarts
const INLINE = 3; // duties named in a lane before "and n more"

/** Where a cadence pulses within the year, as fractions of the track.
 *  `'bar'` is a cadence without pulses: it holds all year. `null` is a cadence
 *  the engine may add later — its lane then simply has no track. */
export function cadencePulses(due: string): number[] | 'bar' | null {
  switch (due) {
    case 'Monthly':
      return Array.from({ length: 12 }, (_, i) => (i + 0.5) / 12);
    case 'Quarterly':
      // End of each quarter, set in by half a month so it sits on a monthly dot.
      return Array.from({ length: 4 }, (_, i) => (i + 1) / 4 - 1 / 24);
    case 'Annual':
      return [0.5];
    case 'One-off':
      return [1 / 24];
    case 'Ongoing':
      return 'bar';
    default:
      return null;
  }
}

export function MarketCalendar({ profile }: Props) {
  const { t, i18n } = useTranslation('common');
  const eyebrows = useAreaEyebrows();
  const reduced = useReducedMotion();
  const [ref, inView] = useInViewOnce<HTMLDivElement>('-100px');
  const [open, setOpen] = useState(false);
  const listId = useId();

  const money = new Intl.NumberFormat(i18n.language, {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  });

  if (profile.byCadence.length === 0) return null;

  const areaName = (slug: string) =>
    t(`compliance.${slug}.title`, DOMAIN_BY_SLUG[slug as never]?.label ?? slug);

  const run = inView && !reduced;
  const hasTrack = profile.byCadence.some((g) => cadencePulses(g.due) !== null);
  const hasDetail = profile.obligations.length > 0;

  return (
    <div ref={ref} className="flex flex-col gap-10 desktop-s:flex-row desktop-s:gap-16">
      <div className="desktop-s:w-[380px] desktop-s:shrink-0">
        <AreaSectionHeading
          eyebrow={eyebrows.calendar}
          title={t('markets.country.calendarTitle', 'What comes together here, and how often')}
          lead={t('markets.country.calendarLead', {
            defaultValue:
              '{{duties}} from {{areas}} in one view — by cadence, not by area. Nobody plans a market area by area; they plan it against a calendar.',
            duties: t('counts.duties', { defaultValue: '{{count}} duties', count: profile.obligations.length }),
            areas: t('counts.areasFrom', { defaultValue: '{{count}} areas', count: profile.byDomain.length }),
          })}
        />
        {/* Two numbers, not a section: on a market page the calendar is the
            finding and the money is the caption — under the copy, where it
            reads as the caveat it is. */}
        {profile.heaviest && (
          <Typography
            variant="caption"
            className="mt-6 block border-t border-stroke-subtle pt-4 text-body-xs normal-case leading-relaxed tracking-normal text-fg-tertiary"
          >
            {t('markets.country.exposureNote', {
              defaultValue:
                'Highest single penalty in this market: {{max}} on {{duty}}. The stated upper bounds add up to {{total}} — a ceiling if everything went wrong at once, not a forecast.',
              max: money.format(profile.heaviest.penaltyMaxEur ?? 0),
              duty: obligationLabel(t, profile.heaviest.subdomainId, profile.heaviest.label),
              total: money.format(profile.exposureEur),
            })}
          </Typography>
        )}
        {/* Zweiter Satz statt eines laengeren ersten: der Befund und der
            Vorbehalt sagen Verschiedenes, und jede Sprache kann beide
            eigenstaendig bauen. In einen Satz gefaltet wuerde das auf
            Tuerkisch unlesbar. */}
        <BelegSatz profile={profile} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="relative">
          <ol id={listId} className="flex flex-col gap-6">
            {profile.byCadence.map((group, i) => {
              const pulses = cadencePulses(group.due);
              const shown = open ? group.items : group.items.slice(0, INLINE);
              const rest = group.items.length - shown.length;
              return (
                <motion.li
                  key={group.due}
                  initial={reduced ? false : { opacity: 0, y: 10 }}
                  animate={inView || reduced ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.45, ease: 'easeOut', delay: 0.1 + i * 0.1 }}
                >
                  <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-body-3xs font-bold uppercase tracking-[0.1em] tabular-nums text-fg-brand">
                    {t('markets.country.cadenceGroup', '{{cadence}} · {{count}}', {
                      cadence: t(`markets.cadence.${group.due}`, { defaultValue: group.due }),
                      count: group.items.length,
                    })}
                    {i === 0 && profile.byCadence.length > 1 && (
                      <span className="text-fg-accent-strong">
                        {t('markets.country.cadenceHot', 'Highest cadence load')}
                      </span>
                    )}
                    {/* One dot for several duties would read as "all on the
                        same day" — it is not, so the lane says so. */}
                    {group.due === 'Annual' && group.items.length > 1 && (
                      <span className="text-body-2xs font-normal normal-case tracking-normal text-fg-tertiary">
                        {t(
                          'markets.country.annualNote',
                          'Once a year per duty; the month differs from duty to duty',
                        )}
                      </span>
                    )}
                  </p>

                  {open ? (
                    <div className="mt-1.5">
                      {group.items.map((o, j) => (
                        <div
                          key={o.subdomainId}
                          className={`flex flex-col gap-0.5 py-1.5 tablet:flex-row tablet:items-baseline tablet:gap-3 desktop-s:flex-col desktop-s:gap-0.5 desktop-m:flex-row desktop-m:items-baseline desktop-m:gap-3 ${
                            j > 0 ? 'border-t border-stroke-subtle/60' : ''
                          }`}
                        >
                          {/* Label und Quelle stehen nur nebeneinander, wo die
                              Kalenderspalte breit genug ist — und die haengt
                              nicht an der Fensterbreite, sondern daran, ob die
                              380-px-Seitenspalte schon danebensteht. Also
                              nebeneinander bei tablet, im desktop-s-Band
                              gestapelt, ab desktop-m wieder nebeneinander. */}
                          <span className="text-body-sm font-bold leading-snug text-fg">
                            {obligationLabel(t, o.subdomainId, o.label)}
                          </span>
                          <span className="min-w-0 flex-1 text-body-2xs leading-snug text-fg-tertiary">
                            {o.source} · {areaName(o.domainSlug)}
                          </span>
                          {o.dueDays != null && (
                            <span className="whitespace-nowrap text-body-2xs font-semibold tabular-nums text-fg-brand">
                              {t('markets.country.leadDays', '{{count}} days lead time', {
                                count: o.dueDays,
                              })}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-body-xs leading-relaxed text-fg-tertiary">
                      {shown.map((o, j) => (
                        <span key={o.subdomainId}>
                          {j > 0 && ' · '}
                          <span className="font-bold text-fg">
                            {obligationLabel(t, o.subdomainId, o.label)}
                          </span>
                          {o.dueDays != null && (
                            <span className="tabular-nums text-fg-brand">
                              {' '}
                              {t('markets.country.leadDays', '{{count}} days lead time', {
                                count: o.dueDays,
                              })}
                            </span>
                          )}
                        </span>
                      ))}
                      {rest > 0 && (
                        <>
                          {' '}
                          <button
                            type="button"
                            onClick={() => setOpen(true)}
                            aria-expanded={false}
                            aria-controls={listId}
                            className="underline decoration-stroke underline-offset-4 transition-colors hover:text-fg-brand"
                          >
                            {t('markets.country.moreDuties', 'and {{count}} more', { count: rest })}
                          </button>
                        </>
                      )}
                    </p>
                  )}

                  {pulses === 'bar' && (
                    <div aria-hidden className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-fg/15">
                      <motion.span
                        className="absolute inset-0 origin-left rounded-full bg-brand-accent"
                        initial={reduced ? false : { scaleX: 0 }}
                        animate={
                          run
                            ? { scaleX: [0, 1, 1, 1], opacity: [1, 1, 1, 0] }
                            : reduced
                              ? { scaleX: 1 }
                              : {}
                        }
                        transition={{
                          duration: LOOP,
                          times: [0, RUN / LOOP, (LOOP - 0.6) / LOOP, 1],
                          ease: 'linear',
                          repeat: Infinity,
                        }}
                      />
                    </div>
                  )}
                  {Array.isArray(pulses) && (
                    <div aria-hidden className="relative mt-4 h-3">
                      <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-fg/15" />
                      {pulses.map((x) => {
                        const at = x * RUN;
                        return (
                          <span
                            key={x}
                            className="absolute top-0 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-stroke bg-surface"
                            style={{ left: `${x * 100}%` }}
                          >
                            <motion.span
                              className="absolute -inset-0.5 rounded-full bg-brand-accent"
                              initial={reduced ? false : { opacity: 0, scale: 0.4 }}
                              animate={
                                run
                                  ? {
                                      opacity: [0, 0, 1, 1, 1, 0],
                                      scale: [0.4, 0.4, 1.5, 1, 1, 1],
                                    }
                                  : reduced
                                    ? { opacity: 1, scale: 1 }
                                    : {}
                              }
                              transition={{
                                duration: LOOP,
                                times: [
                                  0,
                                  at / LOOP,
                                  (at + 0.18) / LOOP,
                                  (at + 0.6) / LOOP,
                                  (LOOP - 0.6) / LOOP,
                                  1,
                                ],
                                ease: 'linear',
                                repeat: Infinity,
                              }}
                            />
                          </span>
                        );
                      })}
                    </div>
                  )}
                </motion.li>
              );
            })}
          </ol>

          {/* The pointer — one line through every lane, so the eye reads the
              lanes against each other. Not rendered with reduced motion: there
              the pulses simply stand lit. */}
          {run && hasTrack && !open && (
            <motion.span
              aria-hidden
              data-testid="calendar-pointer"
              className="pointer-events-none absolute bottom-0 top-0 w-0.5 -translate-x-1/2 bg-gradient-to-b from-brand-accent to-brand-accent/10"
              initial={{ left: '0%', opacity: 0 }}
              animate={{
                left: ['0%', `${((0.04 * LOOP) / RUN) * 100}%`, '100%', '100%', '100%'],
                opacity: [0, 1, 1, 0, 0],
              }}
              transition={{
                duration: LOOP,
                times: [0, 0.04, RUN / LOOP, (RUN + 0.6) / LOOP, 1],
                ease: 'linear',
                repeat: Infinity,
              }}
            >
              <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-brand-accent ring-4 ring-brand-accent/20" />
            </motion.span>
          )}
        </div>

        {hasTrack && (
          <div
            aria-hidden
            className="mt-2.5 flex justify-between text-body-2xs text-fg-tertiary"
          >
            <span>{t('markets.country.yearStart', 'Start of year')}</span>
            <span>{t('markets.country.yearSpan', 'one year')}</span>
            <span>{t('markets.country.yearEnd', 'End of year')}</span>
          </div>
        )}

        {hasDetail && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls={listId}
            className="mt-5 text-body-xs font-semibold text-fg-brand underline decoration-stroke underline-offset-4 transition-colors hover:text-fg"
          >
            {open
              ? t('markets.country.hideAllDuties', 'Show less')
              : t('markets.country.showAllDuties', 'Show all duties with their source')}
          </button>
        )}
      </div>
    </div>
  );
}

/** Wie belastbar die beiden Zahlen darueber sind.
 *
 *  Steht nur, wo es etwas zu sagen gibt: sind alle Betraege gesetzlich in
 *  Euro genannt, schweigt die Zeile. */
function BelegSatz({ profile }: { profile: MarketProfile }) {
  const { t } = useTranslation('common');
  const l = belegLage(profile.obligations);
  const teile: string[] = [];
  if (l.umgerechnet > 0) {
    teile.push(t('markets.country.exposureConverted', {
      defaultValue: '{{count}} of them are converted from another currency',
      count: l.umgerechnet,
    }));
  }
  if (l.ohneBetrag + l.unbelegt > 0) {
    teile.push(t('markets.country.exposureUnbacked', {
      defaultValue: '{{count}} of {{total}} duties carry no amount stated in law',
      count: l.ohneBetrag + l.unbelegt,
      total: l.gesamt,
    }));
  }
  if (teile.length === 0) return null;
  return (
    <Typography
      variant="caption"
      className="mt-2 block text-body-xs normal-case leading-relaxed tracking-normal text-fg-tertiary"
    >
      {t('markets.country.exposureCaveat', {
        defaultValue: 'A caveat on those figures: {{what}}.',
        what: teile.join(t('markets.country.exposureAnd', ', and ')),
      })}
    </Typography>
  );
}
