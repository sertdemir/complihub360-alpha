import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BusinessModel } from '@complihub/compliance-engine';
import { FileText } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { Typography } from '../ui/Typography';
import { RiskBadge } from '../ui/RiskBadge';
import { getAreaObligations, type AreaObligation } from '../../lib/areaProfiles';
import { ceilingBasis, describeCeiling, penaltyText, provenance } from '../../lib/penaltyCeiling';
import { RailDossier } from './RailDossier';
import { Segment } from './Segment';
import type { DomainSlug } from '../../lib/domains';
import { SEVERITY_FALLBACK, SEVERITY_STYLE, severityKey } from './severity';
import type { CountryCode } from './types';
import { AreaSectionHeading, useAreaEyebrows } from './AreaSectionHeading';
import { obligationDescription, obligationLabel } from '../../lib/obligationText';

interface Props {
  slug: DomainSlug;
  selectedCountry: CountryCode;
}

// English fallbacks for the four models the engine names, used to label a
// duty's scope in the detail pane. There is no longer a filter over them —
// see the comment on the detail pane for why.
const MODEL_FALLBACK: Record<string, string> = {
  [BusinessModel.DTC]: 'Direct-to-consumer',
  [BusinessModel.MARKETPLACE_SELLER]: 'Marketplace seller',
  [BusinessModel.SAAS_SUBSCRIPTION]: 'SaaS / subscription',
  [BusinessModel.AGENCY]: 'Agency / services',
};

// ─── Obligations explorer ────────────────────────────────────────────────────
// The substance of an area page, and the part that did not exist anywhere on
// the marketing surface before: 21 subdomains with CELEX references sat in the
// engine and were never rendered outside the logged-in workbench.
//
// It reads as a master/detail pair rather than a stack of cards. A stack forces
// a reader to carry the shape of a duty in their head while scrolling to the
// next one; side by side, the list is the index and the pane answers the four
// questions a duty is actually judged by — what law, what it costs, how often,
// and where it applies.
//
// The dossier is FLAT since 2026-12-25 (canvas "Pflichten A", user choice): no
// white card on the panel and no glyph, the duty stands directly on the
// Gradient, and its facts run as columns of three instead of a two-column
// table of boxes. Each column hangs from a short gold rule that draws itself when the
// duty comes to the front. That took a good 200px off the section without dropping a
// single fact.
//
// In the homepage atlas's dress since 2026-08-28 (user decision — same
// component language, no new invention): the list is the RAIL, the active row
// an elevated card with the gold edge, and the detail stands as a dossier card
// on the Gradient panel, crossfading on every selection. Like the atlas it
// plays itself through — every few seconds the next duty opens — until a click
// takes over; reduced motion never auto-advances.
//
// The list is plain buttons with aria-pressed, NOT a tablist with roving focus.
// A tablist is the textbook pattern here and it is also the one that quietly
// breaks: this repo has twice shipped a green jsdom test asserting a keyboard
// contract that did not hold in a real browser. Tab through the list, Enter to
// select — no focus machinery, so there is none to get wrong.
//
// Two filters, both honest about what they do. The business-model filter uses
// the engine's own applicableBusinessModels — it narrows, it never invents a
// duty. The market comes from the page-level selector and switches the statute,
// penalty and cadence to that jurisdiction.
//
// Where the engine holds no national source, the EU-level entry is shown and
// labelled EU-wide rather than dressed up as a local one. That distinction is
// the whole reason a reader can trust the rest of the row.
export function ObligationsExplorer({ slug, selectedCountry }: Props) {
  const { t, i18n } = useTranslation('common');
  const eyebrows = useAreaEyebrows();
  const dateFmt = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' });
  // The list rows and the risk chip need the compact form; the fact grid keeps
  // the long one.
  // Explicit parts, not dateStyle 'short': that renders a two-digit year in
  // several locales, and "ab 01.01.30" for a duty that bites in 2030 is the
  // one abbreviation this page cannot afford.
  const shortDate = new Intl.DateTimeFormat(i18n.language, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const [validity, setValidity] = useState<'all' | 'now' | 'later'>('all');
  // Only the filter's "the reader took over" flag stays here — which row is
  // open, and the panel that breathes with it, belong to RailDossier.
  const [picked, setPicked] = useState(false);

  const all = useMemo(() => getAreaObligations(slug, selectedCountry), [slug, selectedCountry]);

  // Live today vs deferred. The canvas segments the list this way and it is
  // the split a reader actually plans around: what binds now is work, what
  // binds in 2030 is a note in a calendar.
  const { liveNow, later, laterYear } = useMemo(() => {
    const today = new Date();
    const isLater = (o: AreaObligation) => !!o.appliesFrom && new Date(o.appliesFrom) > today;
    const deferred = all.filter(isLater);
    const years = new Set(deferred.map((o) => new Date(o.appliesFrom as string).getFullYear()));
    return {
      liveNow: all.filter((o) => !isLater(o)),
      later: deferred,
      // Only name the year when every deferred duty shares one. Where they do
      // not, "from 2030" would be false for some of what the filter returns.
      laterYear: years.size === 1 ? [...years][0] : null,
    };
  }, [all]);

  const byValidity = validity === 'now' ? liveNow : validity === 'later' ? later : all;

  // A REAL gap: no national entry, and the fallback says a national text
  // exists to hold. An EU Regulation standing in is not a gap — it is the law
  // here — and counting it as one was the misreading this whole change fixes.
  const gapCount = all.filter((o) => !o.marketSpecific && o.scope !== 'eu').length;
  const shown = byValidity;

  const marketLabel =
    selectedCountry === 'EU'
      ? t('compliance.country.euOption', 'EU-wide')
      : t(`markets.countries.${selectedCountry}`, { defaultValue: selectedCountry });

  return (
    <div>
      <AreaSectionHeading
        className="max-w-[620px]"
        eyebrow={eyebrows.obligations}
        title={t('compliance.area.obligationsTitle', 'What this area actually requires')}
        lead={t('compliance.area.obligationsLead', {
          defaultValue:
            'Every duty below traces to a named statute. Switch market to see the source that applies there.',
        })}
      />

      {shown.length === 0 ? (
        <div className="mt-6 rounded-xl border border-stroke-subtle bg-surface p-6">
          <Typography variant="body" className="text-fg-secondary">
            {/* Reachable only when the engine holds nothing for this area in
                this market — the validity segments cannot empty the list, they
                render only when both groups have members. The wording used to
                blame the business-model filter, which no longer exists. */}
            {t('compliance.area.noneForMarket', {
              defaultValue:
                'The engine carries no duty for this area in {{market}} yet. That is a genuine gap in coverage, not a clean bill of health.',
              market: marketLabel,
            })}
          </Typography>
        </div>
      ) : (
        <RailDossier
          resetKey={`${slug}|${selectedCountry}|${validity}`}
          railWidthClass="desktop-s:w-[320px]"
          // Touching a filter is taking over, same as clicking a row — the
          // auto-run must not fight a reader who just narrowed the list.
          autoAdvanceMs={picked ? 0 : 6000}
          items={shown.map((o) => ({
            id: o.id,
            label: obligationLabel(t, o.id, o.label),
            markerClass: SEVERITY_STYLE[o.severity].bar,
            // Statute AND cadence; a placeholder must not appear here — the
            // row is the first place a reader meets the source.
            sub: (
              <>
                {o.scope === 'placeholder' ? (
                  <span className="italic">
                    {t('compliance.area.fact.noNamedSource', 'No named source yet')}
                  </span>
                ) : (
                  o.source
                )}
                {' · '}
                {o.appliesFrom && new Date(o.appliesFrom) > new Date()
                  ? t('compliance.area.fromShort', 'from {{date}}', {
                      date: shortDate.format(new Date(o.appliesFrom)),
                    })
                  : t(`markets.cadence.${o.due}`, { defaultValue: o.due }).toLowerCase()}
              </>
            ),
            badge: (
              <RiskBadge level={o.severity} size="sm" className="shrink-0 rounded-full">
                {t(severityKey(o.severity), SEVERITY_FALLBACK[o.severity])}
              </RiskBadge>
            ),
          }))}
          railHeader={
            <>
            {later.length > 0 && liveNow.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {/* Touching a filter is taking over, same as clicking a row —
                    the auto-run must not fight a reader who just narrowed the
                    list. */}
                <Segment
                  selected={validity === 'all'}
                  onClick={() => {
                    setPicked(true);
                    setValidity('all');
                  }}
                >
                  {t('compliance.area.validityAll', 'All {{count}}', { count: all.length })}
                </Segment>
                <Segment
                  selected={validity === 'now'}
                  onClick={() => {
                    setPicked(true);
                    setValidity('now');
                  }}
                >
                  {t('compliance.area.validityNow', 'Applies today · {{count}}', {
                    count: liveNow.length,
                  })}
                </Segment>
                <Segment
                  selected={validity === 'later'}
                  onClick={() => {
                    setPicked(true);
                    setValidity('later');
                  }}
                >
                  {laterYear
                    ? t('compliance.area.validityFromYear', 'From {{year}} · {{count}}', {
                        year: laterYear,
                        count: later.length,
                      })
                    : t('compliance.area.validityLater', 'Later · {{count}}', {
                        count: later.length,
                      })}
                </Segment>
              </div>
            )}
            </>
          }
          railFooter={
            <>
          {/* Coverage note — the same honesty MarketPage shows about thin
              markets. Plain text, no box; it closes the rail column right
              under the rows (user ask 2026-08-28 — it used to sit under the
              whole section, three screens of dossier away from the list it
              talks about). */}
          <Typography
            variant="caption"
            className="mt-6 text-body-xs normal-case tracking-normal leading-relaxed text-fg-tertiary"
          >
            {selectedCountry === 'EU'
              ? t('compliance.area.coverageNoteEu', {
                  defaultValue:
                    'The engine carries {{count}} duties for this area, all of them on an EU-level source. Pick a market to see where a national source adds to them.',
                  count: all.length,
                })
              : // Zwei Saetze, zwei Zahlen: das Verb haengt im ersten an den
                // marktspezifischen Pflichten, im zweiten an den Luecken —
                // ein Key mit einem `count` traefe nur eine davon.
                `${t('compliance.area.coverageNoteSpecific', {
                  defaultValue: '{{count}} of {{total}} duties have a source specific to {{market}}.',
                  count: all.filter((o) => o.marketSpecific).length,
                  total: all.length,
                  market: marketLabel,
                })} ${gapCount > 0
                  ? t('compliance.area.coverageNoteGapsRest', {
                      defaultValue:
                        'Of the rest, {{count}} have a national text we do not carry yet — the others are EU Regulations, which apply here directly.',
                      count: gapCount,
                    })
                  : t('compliance.area.coverageNoteEuRest', 'The rest are EU Regulations — they apply here directly, so there is no national text to hold.')}`}
          </Typography>
            </>
          }
          renderCard={(item, active) => {
            const o = all.find((x) => x.id === item.id);
            if (!o) return null;
            const deferred = !!o.appliesFrom && new Date(o.appliesFrom) > new Date();
            return (
                    <div className="w-full px-1 py-1 sm:px-2">
                      <div>
                        <div className="min-w-0">
                          {/* Risk AND when it bites, in one chip. Severity on
                              its own said nothing about whether the reader has
                              to act this quarter or in four years. */}
                          <RiskBadge level={o.severity} size="sm" className="rounded-full">
                            {t('compliance.area.riskWhen', '{{level}} · {{when}}', {
                              level: t(severityKey(o.severity), SEVERITY_FALLBACK[o.severity]),
                              when: deferred
                                ? t('compliance.area.fromShort', 'from {{date}}', {
                                    date: shortDate.format(new Date(o.appliesFrom as string)),
                                  })
                                : t('compliance.area.appliesTodayShort', 'applies today'),
                            })}
                          </RiskBadge>
                          <h3 className="mt-3 font-copy text-[1.4375rem] font-semibold leading-tight text-fg">
                            {obligationLabel(t, o.id, o.label)}
                          </h3>
                          <p className="mt-2 max-w-xl text-body-sm leading-relaxed text-fg-secondary">
                            {obligationDescription(t, o.id, o.description)}
                          </p>
                          {/* Which business models the engine puts this duty
                              on. It used to be a filter bar over the whole
                              list, which is where the measurement said it did
                              not belong: across the eight areas the lists run
                              1 to 7 duties, four of them are unchanged by any
                              model, and on the one list long enough to want
                              filtering two of the four options empty it. Per
                              duty the same data answers a question a reader
                              actually has — does this one apply to me —
                              without a control that mostly does nothing.
                              Omitted when every model is named: "applies to
                              all four" is what the absence of the line already
                              says. */}
                          {o.businessModels.length > 0 &&
                            o.businessModels.length < Object.keys(MODEL_FALLBACK).length && (
                              <p className="mt-2.5 text-body-2xs leading-relaxed text-fg-tertiary">
                                <span className="font-semibold">
                                  {t('compliance.area.appliesToModels', 'Applies to:')}
                                </span>{' '}
                                {o.businessModels
                                  .map((m) => t(`compliance.businessModel.${m}`, MODEL_FALLBACK[m] ?? m))
                                  .join(' · ')}
                              </p>
                            )}
                        </div>
                      </div>

                      <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 desktop-s:grid-cols-3">
                        {/* Three states, not two. A placeholder is a string
                            SHAPED like a citation — "National corporate income
                            tax act" — standing where a source belongs. Printed
                            here it sits in the same cell, in the same weight,
                            as "UStG §18i (OSS)", and the page's entire claim
                            is that every duty traces to a named statute. So it
                            is not printed: the cell says there is none.
                            'national-pending' means a national text exists and
                            we hold the EU one; 'eu' means the EU instrument IS
                            the law here and nothing is missing. */}
                        <Fact
                          active={active}
                          index={0}
                          label={t('compliance.area.fact.source', 'Legal basis')}
                          value={
                            o.scope === 'placeholder'
                              ? t('compliance.area.fact.noNamedSource', 'No named source yet')
                              : o.source
                          }
                          muted={o.scope === 'placeholder'}
                          note={
                            o.marketSpecific
                              ? t('compliance.area.fact.nationalSource', 'National source')
                              : o.scope === 'placeholder'
                                ? t('compliance.area.fact.placeholderNote', {
                                    defaultValue:
                                      'The engine carries no statute for {{market}} here — a gap in our coverage, not in the law.',
                                    market: marketLabel,
                                  })
                                : o.scope === 'national-pending'
                                  ? t('compliance.area.fact.pendingNote', {
                                      defaultValue:
                                        'EU-level source. {{market}} has its own text on top of it, which we do not carry yet.',
                                      market: marketLabel,
                                    })
                                  : t('compliance.area.fact.euDirect', {
                                      defaultValue:
                                        'EU Regulation — applies directly, this is the law here',
                                    })
                          }
                        />
                        <Fact
                          label={t('compliance.area.fact.penalty', 'Penalty range')}
                          active={active}
                          index={1}
                          value={penaltyText(t, o.penaltyKey, o.penalty)}
                        />
                        {/* Die belegte Obergrenze steht NEBEN dem Rahmen, nicht
                            an seiner Stelle. Die beiden sagen Verschiedenes:
                            `penalty` ist die redaktionelle Spanne, die
                            Obergrenze ist das, was im Gesetz steht — mit
                            Fundstelle und Stand. Ersetzte das eine das andere,
                            ginge entweder die Lesbarkeit oder der Beleg
                            verloren. */}
                        <CeilingFact o={o} active={active} />
                        <Fact
                          active={active}
                          index={3}
                          label={t('compliance.area.fact.cadence', 'Cadence')}
                          value={t(`markets.cadence.${o.due}`, { defaultValue: o.due })}
                          note={
                            o.dueDays != null
                              ? t('markets.country.leadTime', { days: o.dueDays, count: o.dueDays })
                              : undefined
                          }
                        />
                        <Fact
                          active={active}
                          index={4}
                          label={t('compliance.area.fact.scope', 'Applies in')}
                          // Where the duty applies, not where its source comes
                          // from. Those were conflated: a duty with no source
                          // at all was reporting "EU-wide", which claimed a
                          // scope for something we hold nothing on. The
                          // source's origin is the Rechtsgrundlage cell's
                          // business now.
                          value={
                            selectedCountry === 'EU'
                              ? t('compliance.country.euOption', 'EU-wide')
                              : marketLabel
                          }
                          note={
                            o.appliesFrom
                              ? t('compliance.area.appliesFrom', 'Applies from {{date}}', {
                                  date: dateFmt.format(new Date(o.appliesFrom)),
                                })
                              : t('compliance.area.timeline.liveNow', 'Applies today')
                          }
                        />
                        {/* The Official Journal reference itself, as the row's
                            last cell — not a button that says a source exists.
                            The CELEX number IS the citation: a reader who wants
                            to check the duty can quote it without following the
                            link. The canvas also prints a last-verified date
                            here; the engine does not carry one, so it is left
                            out rather than made up. */}
                        {o.eurLexUrl && (
                          <div className="relative min-w-0 pt-3.5">
                            <FactRule active={active} index={5} />
                            <dt className="text-body-3xs font-bold uppercase tracking-[0.1em] text-fg-tertiary">
                              {t('compliance.area.sourceInJournal', 'Source in the Official Journal:').replace(/[:：]\s*$/, '')}
                            </dt>
                            <dd className="mt-2 text-body-sm font-semibold tabular-nums">
                              <a
                                href={o.eurLexUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 text-fg underline decoration-stroke underline-offset-4 transition-colors hover:text-fg-brand"
                              >
                                <FileText size={15} className="shrink-0 text-fg-tertiary" aria-hidden />
                                {o.celex ? `CELEX ${o.celex}` : o.source}
                              </a>
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>
            );
          }}
        />
      )}

    </div>
  );
}

/** Die belegte Obergrenze einer Pflicht — Betrag in SEINER Waehrung, die
 *  Vorschrift, der Stand, und woher die Eurozahl daneben stammt.
 *
 *  Vier Tage lang wurde jede Obergrenze am Primaertext belegt, und angezeigt
 *  wurde davon nichts: `penaltyCeiling` reiste bis hierher und wurde fallen
 *  gelassen. Die Karte zeigte weiter eine Eurozahl, der man nicht ansah, ob
 *  sie im Gesetz steht, umgerechnet ist oder blosser Bestand. */
function CeilingFact({ o, active }: { o: AreaObligation; active: boolean }) {
  const { t, i18n } = useTranslation();
  const c = o.penaltyCeiling;

  // Ohne Beleg wird die Zeile NICHT weggelassen. Ein fehlender Beleg ist eine
  // Auskunft — und zwar die unangenehme, die man sonst nie zu sehen bekaeme.
  if (!c) {
    return (
      <Fact
        active={active}
        index={2}
        label={t('compliance.area.fact.ceiling', 'Proven ceiling')}
        value={t('compliance.area.ceiling.unproven', 'Not proven yet')}
        note={t('compliance.area.ceiling.unprovenNote', {
          defaultValue:
            'The figure the Risk Map counts with is carried stock — we have not read it off the statute.',
        })}
        muted
      />
    );
  }

  const d = describeCeiling(c, i18n.language, o.states);
  const { basis, basisNote, asOf } = ceilingBasis(c);
  const p = provenance(o, i18n.language);

  const value =
    d.form === 'amount'
      ? d.amount
      : d.form === 'perUnit'
        ? t('compliance.area.ceiling.perUnit', {
            defaultValue: '{{amount}} per {{per}}',
            amount: d.amount,
            per: t(`compliance.area.ceiling.perKey.${d.per}`, { defaultValue: d.per }),
          })
        : d.form === 'proportional'
          ? t('compliance.area.ceiling.proportional', {
              defaultValue: '{{percent}}% {{of}}',
              percent: d.percent,
              // `of`, `per` und `level` tragen Schluessel, keine Saetze — wie
              // `basisNote`. Frueher stand hier deutsche Prosa, und in der
              // englischen Oberflaeche las sich das als "80% of geschuldete
              // Steuer".
              of: t(`compliance.area.ceiling.ofKey.${d.of}`, { defaultValue: d.of }),
            })
          : d.form === 'turnover'
            ? d.orAmount
              ? t('compliance.area.ceiling.turnoverOr', {
                  defaultValue: '{{amount}} or {{percent}}% of annual worldwide turnover — whichever is higher',
                  amount: d.orAmount,
                  percent: d.percent,
                })
              : t('compliance.area.ceiling.turnover', {
                  defaultValue: '{{percent}}% of annual worldwide turnover',
                  percent: d.percent,
                })
            : d.form === 'subnational'
              ? t('compliance.area.ceiling.subnational', {
                  defaultValue: 'Set one level down — {{level}}',
                  level: t(`compliance.area.ceiling.levelKey.${d.level}`, { defaultValue: d.level }),
                })
              : d.form === 'delegated'
                ? t('compliance.area.ceiling.delegated', 'No amount — the act leaves the penalty to member states')
                : d.form === 'none'
                  ? t('compliance.area.ceiling.none', 'No fine — the consequence is civil')
                  : t('compliance.area.ceiling.unlimited', 'Unlimited fine');

  // Die Fundstelle traegt den Stand, wo es einen gibt. `delegated` und `none`
  // haben keinen: dort ist nichts zu datieren, und ein erfundenes Datum waere
  // schlimmer als keines.
  const quelle = asOf
    ? t('compliance.area.ceiling.asOf', {
        defaultValue: '{{basis}} · as at {{date}}',
        basis,
        date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(asOf)),
      })
    : basis;

  const herkunft =
    p.kind === 'converted'
      ? t('compliance.area.ceiling.converted', {
          defaultValue: 'The euro figure is our conversion from {{from}}, at the ECB rate of {{date}}.',
          from: p.from,
          date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(p.rateAsOf)),
        })
      : p.kind === 'noAmount'
        ? t('compliance.area.ceiling.noAmount', {
            defaultValue: 'The statute names no amount, so the euro figure beside it has no counterpart in law.',
          })
        : undefined;

  return (
    <div className="relative min-w-0 pt-3.5">
      <FactRule active={active} index={2} />
      <dt className="text-body-3xs font-bold uppercase tracking-[0.1em] text-fg-tertiary">
        {t('compliance.area.fact.ceiling', 'Proven ceiling')}
      </dt>
      <dd className="mt-2 text-body-sm font-semibold tabular-nums text-fg">{value}</dd>
      {d.form === 'subnational' && d.states.length > 0 && (
        // Die Staaten stehen UNTER der Ebenen-Aussage, nicht an ihrer Stelle:
        // dass der Bund hier nichts setzt, ist der Befund; die drei Zahlen
        // sind seine Aufloesung.
        <ul className="mt-3 space-y-1.5 border-l-2 border-border pl-3">
          {d.states.map((st) => (
            <li key={st.code} className="text-body-3xs">
              <span className="font-semibold tabular-nums text-fg">{st.amount}</span>
              <span className="text-fg-tertiary">
                {' — '}
                {t(`compliance.area.ceiling.state.${st.code}`, { defaultValue: st.code })}
                {', '}
                {st.source}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-body-3xs text-fg-tertiary">{quelle}</p>
      {/* Der erklaerende Zusatz stand frueher als deutsche Prosa IN der
          Zitation. Er sagt etwas anderes als sie — wie der Betrag zustande
          kommt, fuer wen er gilt — und gehoert deshalb in die Sprache des
          Lesers, waehrend die Fundstelle ein Eigenname bleibt. */}
      {basisNote && (
        <p className="mt-1 text-body-3xs text-fg-tertiary">
          {t(`compliance.area.ceiling.basisNote.${basisNote}`, { defaultValue: '' })}
        </p>
      )}
      {herkunft && <p className="mt-1 text-body-3xs italic text-fg-tertiary">{herkunft}</p>}
    </div>
  );
}

/** The short gold rule a fact hangs from. It draws itself left to right each
 *  time its duty comes to the front, one column after the other; reduced
 *  motion shows it drawn. */
function FactRule({ active, index }: { active: boolean; index: number }) {
  const reduced = useReducedMotion();
  return (
    <>
      <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-fg/15" />
      <motion.span
        aria-hidden
        className="absolute inset-x-0 top-[-1px] h-[3px] origin-left rounded-full bg-brand-accent"
        initial={false}
        animate={{ scaleX: active || reduced ? 1 : 0 }}
        transition={
          reduced || !active
            ? { duration: 0 }
            : { duration: 0.7, delay: 0.15 + index * 0.12, ease: [0.65, 0, 0.35, 1] }
        }
      />
    </>
  );
}

function Fact({
  label,
  value,
  note,
  active,
  index,
  emphasis = false,
  muted = false,
}: {
  label: string;
  value: string;
  note?: string;
  /** The fact's duty is the one in front — draws the gold rule. */
  active: boolean;
  /** Position in the row, for the rule's stagger. */
  index: number;
  emphasis?: boolean;
  /** The value is a statement that there is none — not a citation. */
  muted?: boolean;
}) {
  return (
    <div className="relative min-w-0 pt-3.5">
      <FactRule active={active} index={index} />
      <dt className="text-body-3xs font-bold uppercase tracking-[0.1em] text-fg-tertiary">{label}</dt>
      <dd
        className={`mt-2 break-words text-body-sm tabular-nums ${
          muted
            ? 'font-normal italic text-fg-tertiary'
            : `font-semibold ${emphasis ? 'text-risk-on-critical' : 'text-fg'}`
        }`}
      >
        {value}
      </dd>
      {note && <dd className="mt-1 text-body-3xs text-fg-tertiary">{note}</dd>}
    </div>
  );
}
