import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { PenaltyCeiling, AssessmentRecord } from '@complihub/compliance-engine';
import { describeCeiling, penaltyText } from '../lib/penaltyCeiling';
import { cadenceLabel, obligationLabel } from '../lib/obligationText';
import { saveWizardSession, fetchSessions, updateSessionAnswers, type SessionRowData } from '../api/sessions';
import { RowAnswersContext, firstRowsFor, RouteQuestions } from '../components/results/RowQuestions';
import { inPlaceText } from '../components/results/ObligationClusters';
import { StorageLocations } from '../components/results/StorageLocations';
import { lawsOf, runSearch, type AnonProvider, type SearchCoverage, type SearchLaw } from '../api/search';
import { coverageGaps, isLimitedCoverage } from '../lib/matchState';
import { LimitedCoverageCard, OneMatchGuest, ProviderStateHead } from '../components/results/ProviderStates';
import { useApiData } from '../lib/useApiData';
import { ApiError, referenceOf } from '../api/client';
import { useAuthStore } from '../store/useAuthStore';
import { Lock, ArrowRight, ArrowLeft, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/ui/Logo';
import { FreeAccountDrawer } from '../components/home/MarketsDrawer';
import type { SearchProfile } from '../components/wizard/WizardContext';
import { Button } from '../components/ui/Button';
import { Banner } from '../components/ui/Banner';
import { SessionSnapshot, type SnapshotRow } from '../components/user/SessionSnapshot';
import { ObligationClusters, SelectionBasisContext, SCOPE_NOTE_IDS, chosenCopy, bestWizardQuestion, areaHints, classificationOf, statusPartsOf, type ClusterRow, type SelectionBasis } from '../components/results/ObligationClusters';
import { RequestedSupport } from '../components/results/RequestedSupport';
import { WhatYouAsked } from '../components/results/FreeTextAnswer';
import { openDomainSteps, answeredDomainSteps, domainStepsFor, domainCard, qStep, selectionOfDomainAnswers } from '../components/home/wizardDomainCards';
import { AddAreas } from '../components/results/AddAreas';
import { bySection } from '../lib/riskMapSections';
import type { ObligationStatus } from '../api/obligations';
import { OutsideFitProviders, type OutsideProvider } from '../components/results/OutsideFitProviders';
import { AnswersDrawer } from '../components/user/AnswersDrawer';
import { AreaInfoNeeded, type AreaHint } from '../components/results/AreaInfoNeeded';
import type { StepKey } from '../components/home/AnimatedWizard';
import { MatchBasis, coverageLine } from '../components/user/PartnerCard';
import { isConfirmedProvider, matchSummary } from '../lib/matchSummary';
import { PartnerDrawer } from '../components/user/PartnerDrawer';
import { loadBookingsByKey, type BookingByKey } from '../components/user/DomainProviders';
import { pdfSupportOf } from '../lib/supportPdf';
import { RowRoleContext, type RowRole } from '../components/results/RowRole';
import { generateRiskMapPdf, type PdfObligation, type PdfSection } from '../lib/riskMapPdf';
import {
  RiskMapStateHero,
  RiskMapDelayedCard,
  IndeterminateProgress,
  RiskMapTableSkeleton,
  RiskMapScopePanel,
  TechnicalDetails,
  scopeOf,
} from '../components/results/RiskMapState';
import {
  ExploreOtherMarkets,
  MarketRequestCard,
  MarketRequestList,
  MarketRequestSent,
  isMarketUnavailable,
  NoProviderMatchCard,
  NoProviderMatchGuest,
  NoVerifiedProvider,
  NotCheckedCard,
  NotCheckedRow,
  PartialMarketNotice,
  partialMarketsOf,
  unavailableMarketsOf,
  useCoverageRequest,
  useMarketRequests,
} from '../components/results/MarketRequest';
import { topMatches } from '../lib/topMatches';
import { priorityOf, type Priority } from '../lib/priority';
import { fetchSavedProviders, saveProvider, forgetProvider } from '../api/savedProviders';
import { slugForSubdomain } from '../lib/areaProfiles';
import { DOMAIN_BY_SLUG } from '../lib/domains';
import { ComplianceDomain, EPR_DE_DUTY_OF_TEMPLATE } from '@complihub/compliance-engine';

/** J3: ab hier gilt das Laden als "laenger als erwartet" (Entscheidung 2026-10-09). */
const DELAYED_AFTER_MS = 8000;

// ─── Results · Risk Map · Figma 1667:215 ────────────────────────────────────
// The generated risk map shown after the wizard. A guest "map" — obligations
// table (severity · obligation · market · due · state), a locked Verified-Partner
// match strip, and a save-to-unlock CTA. Risk shown in the traffic-light tints.

type Severity = 'critical' | 'high' | 'medium' | 'low';
type State =
  | { kind: 'confirmed' }
  | { kind: 'likely' }
  // Wizard-Audit F1: nichts in den Antworten zeigt bisher, dass die Pflicht greift.
  | { kind: 'open' }
  | { kind: 'answer'; count: number };

type Obligation = {
  /** Aus einem Bereich, den der Nutzer NICHT gewaehlt hat (Engine-Auffuellung). */
  outside?: boolean;
  /** Engine-Bereich (TAX, DATA, …) — zaehlt die zusaetzlich geprueften Bereiche. */
  domain?: string;
  /** Bereich als Wizard-Slug — 5A nennt ihn im Hinweis je Bereich. */
  area?: string;
  /** Engine-Template-ID ('tax-vat-registration', …). Nur auf Live-Zeilen —
   *  die Design-Fixture hat keine, ist also nicht abhakbar. */
  id?: string;
  /** Eindeutig je Zeile (`id` wiederholt sich je Rechtsgrundlage und Phase). */
  rowKey?: string;
  /** Geplante Taetigkeit: keine Frist, und die Begruendung sagt "geplant". */
  phase?: 'current' | 'planned';
  severity: Severity;
  title: string;
  detail: string;
  market: string;
  due: string;
  dueSub: string;
  /** Tage bis zur Frist (Engine due_days) — nur auf Live-Zeilen. */
  dueDays?: number;
  state: State;
  /** Verified EU legal basis (EUR-Lex permalink) — rendered as a link so the
   *  claim is checkable instead of just asserted. Absent for purely national
   *  obligations and for the design fixture. */
  sourceLabel?: string;
  sourceUrl?: string;
  /** Amtliche Seiten einer Hinweiszeile: Beispiele, keine vollstaendige Liste. */
  sourceLinks?: Array<{ label: string; url: string }>;
  hint?: boolean;
  /** Adopted law whose start date is past the deadline horizon — shown under
   *  "On the radar" instead of competing with what needs doing this quarter. */
  radar?: boolean;
  /** Die Norm als Klartext. Der Snapshot zeigt sie eigenstaendig unter dem
   *  Titel; aus `detail` liesse sie sich nur raten (dort steht sie mal am
   *  Ende, mal in der Mitte). Statutennamen sind sprachneutral, deshalb
   *  keine eigene i18n-Zeile. */
  law?: string;
  /** Die Engine fuehrt fuer diese Pflicht KEINE Norm (scope 'placeholder').
   *  `law` traegt dann "Noch keine benannte Quelle", gedaempft und kursiv
   *  wie auf den Bereichsseiten — nie den zitatfoermigen Platzhalter. */
  noSource?: boolean;
  /** Geprueft, weil das Unternehmen dort seinen Sitz hat — kein Absatzmarkt. */
  seat?: boolean;
  /** Die Bussgeld-Zeile allein. Mobil steht sie unter der Quelle (Canvas
   *  N1); `detail` bleibt fuer das PDF die zusammengesetzte Zeile. */
  penalty?: string;
  /** Was die Stufe traegt und was noch entscheidet (Engine evidence, F1). */
  supports?: string[];
  decides?: string[];
  /** Rueckfragen, die direkt an der Zeile gestellt werden (Engine `ask`). */
  ask?: string[];
  /** Schon beantwortete Rueckfragen der Zeile (dort korrigierbar). */
  answered?: string[];
  /** Laufende Pflicht (Turnus oder dauerhaft) — "erledigt" beendet sie nicht. */
  recurring?: boolean;
};

/** Whole days from today until an ISO date, or null once the date has passed
 *  (or is absent). Both sides are normalised to local midnight so a duty that
 *  starts the day after tomorrow reads "2 days" regardless of the clock time.
 *  Deliberately lives here and not in the engine: the enrichment map is
 *  deterministic ground truth, and only the render point knows "now". */
function daysUntil(iso?: string | null): number | null {
  if (!iso) return null;
  const target = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  return days > 0 ? days : null;
}

/** Beyond a year out, a start date stops being a deadline and becomes a
 *  roadmap item. The PPWR 2030 tranche is ~1,200 days away: counted as a
 *  deadline it would drag the median stat to "1240 days" and render countdowns
 *  nobody can act on. Past the horizon the row still shows its date — only the
 *  countdown and the deadline stats drop out. */
const DEADLINE_HORIZON_DAYS = 365;
const withinHorizon = (iso?: string | null): number | null => {
  const d = daysUntil(iso);
  return d != null && d <= DEADLINE_HORIZON_DAYS ? d : null;
};

type RiskT = TFunction<['results', 'common']>;

// ─── Eine Abbildung, zwei Flaechen ───────────────────────────────────────────
// Die Risk-Map-Seite und der PDF-Export der Sitzungsseite rechnen mit
// denselben drei Funktionen. Bis 2026-09-22 hatte die Sitzungsseite keine
// eigene Abbildung und nahm deshalb die Design-Fixture — jede Sitzung
// exportierte dieselben acht erfundenen Pflichten.

/** Bereich (Wizard-Slug) einer Pflicht. Die Engine liefert `domain` als
 *  Enum ('TAX', 'PRODUCT' …); PRODUCT teilt sich in Verpackung und Produkt-
 *  Compliance, deshalb ueber die Subdomain (lib/areaProfiles). Ein Slug als
 *  `domain` (aeltere Payloads, Mock) gilt unveraendert. */
function areaSlugOfLaw(l: SearchLaw): string | null {
  if (!l.domain) return null;
  if (DOMAIN_BY_SLUG[l.domain]) return l.domain;
  return (Object.values(ComplianceDomain) as string[]).includes(l.domain)
    ? slugForSubdomain(l.id, l.domain as ComplianceDomain)
    : null;
}

/** Handover 1.0 §5 "Relevant priorities covered": die Pflichten dieser Karte
 *  in Bereichen, die der Anbieter abdeckt, nach Stufe. `rows[i]` gehoert zu
 *  `laws[i]` (liveObligations bildet 1:1 ab). Nicht mit: "On the radar" und
 *  was der Nutzer als erledigt oder nicht zutreffend markiert hat (`settled`)
 *  — sonst stuende dort ein Bedarf, den es nicht mehr gibt. */
export function prioritiesCoveredBy(
  laws: SearchLaw[],
  rows: Pick<Obligation, 'radar'>[],
  p: Pick<AnonProvider, 'match_basis'>,
  settled: ReadonlySet<string> = new Set(),
): Partial<Record<Priority, number>> {
  const matched = new Set(p.match_basis?.domains_matched ?? []);
  const out: Partial<Record<Priority, number>> = {};
  laws.forEach((l, i) => {
    const area = areaSlugOfLaw(l);
    if (!area || !matched.has(area) || !l.severity || rows[i]?.radar || settled.has(l.id)) return;
    const k = priorityOf(l.severity);
    out[k] = (out[k] ?? 0) + 1;
  });
  return out;
}

/** Engine-Pflichten → Tabellenzeilen. Nur Pflichten mit `severity` zaehlen;
 *  die uebrigen sind Knowledge-Treffer ohne Bewertung. */
export function liveObligations(laws: SearchLaw[], t: RiskT, lang: string, locale: string, phases?: Record<string, 'current' | 'planned' | 'both'>): Obligation[] {
  // Fruehere API-Staende lieferten den Platzhalter noch als `source`; die
  // Pruefung haengt deshalb am Scope, nicht daran, dass `source` leer ist.
  const keineNorm = t('common:compliance.area.fact.noNamedSource', { defaultValue: 'No named source yet' });
  return laws.filter((l) => l.severity).map((l) => ({
    id: l.id,
    // Nur ein ausdrueckliches false: aeltere API-Staende kennen `focus` nicht.
    outside: l.focus === false || undefined,
    domain: l.domain,
    area: areaSlugOfLaw(l) ?? undefined,
    noSource: l.source_scope === 'placeholder' || undefined,
    seat: l.basis === 'establishment' || undefined,
    severity: l.severity as Severity,
    // Der Engine-Titel ist englisch; die Sprachdateien fuehren ihn fuer alle
    // Pflichten (markets.obligations.<id>, Waechter: obligationText.test.ts).
    // Wo die Pflicht in einem Land anders heisst (CW-F04: in den USA gibt es
    // keine Mehrwertsteuer), fuehrt die Engine einen eigenen Schluessel.
    title: l.title_key
      ? t(`common:markets.obligationsByMarket.${l.title_key}`, { defaultValue: l.title })
      : obligationLabel(t, l.id, l.title),
    rowKey: l.key ?? l.id,
    phase: l.phase ?? undefined,
    // Rechtsgrundlage zuerst, Bußgeld danach. Das DNA-Addendum V2 verlangt,
    // dass Strafhöhen nicht der primäre Untertitel jeder Pflicht sind —
    // zugänglich bleiben sie, führend sind sie nicht mehr. Der Präfix war
    // ausserdem hartkodiertes Englisch ('Penalty:') im deutschen UI.
    // Die BELEGTE Obergrenze, wo es eine gibt — sonst der redaktionelle
    // Satz. Beide standen bisher nebeneinander in der Welt, ohne dass
    // etwas sie zusammenhielt: hier stand "up to EUR 30,000 per year",
    // waehrend die Obergrenze zu derselben Pflicht 7.500 EUR JE EINHEIT
    // lautete und keinen Deckel hat. Eine Quelle, ein Satz.
    detail: [l.source_links?.length ? `${t('stateSources')} ${l.source_links.map((s) => s.label).join(', ')}` : l.source_url && !l.source_url_label ? null : l.source_scope === 'placeholder' ? keineNorm : l.source, bussgeldZeile(l, t, lang)]
      .filter(Boolean)
      .join(' · '),
    // Beschriftung und Linkziel gehoeren zusammen (CW-F04): oeffnet der Link
    // den EU-Rechtsakt hinter einer nationalen Fundstelle, heisst er auch so,
    // und die nationale Fundstelle steht als Text daneben.
    sourceLabel: l.source_url
      ? (l.source_url_label ? t('euBasis', { act: l.source_url_label, defaultValue: `EU basis: ${l.source_url_label}` }) : (l.source ?? l.celex ?? undefined))
      : undefined,
    sourceUrl: l.source_url ?? undefined,
    sourceLinks: l.source_links?.length ? l.source_links : undefined,
    hint: l.hint === true || undefined,
    // Geplante Laender tragen den Zusatz "(planned)": die Pflicht betrifft dort
    // eine geplante, keine heutige Taetigkeit (Core Wizard Handover v1.1).
    market: l.markets && l.markets.length
      ? l.markets.map((m) => (phases?.[m] === 'planned' ? `${m} (${t('plannedTag')})` : m)).join(' · ')
      : t('euWide'),
    // Die Norm im Klartext, wenn es keine verlinkbare Fundstelle gibt —
    // sonst stuende unter dem Titel nur der Markt (Befund 2026-09-05).
    // Eine Hinweiszeile nennt keine Norm, sondern Beispiele amtlicher Seiten:
    // als Text fuer PDF und Zusammenfassung, als Links in den Ansichten.
    law: l.source_links?.length
      ? `${t('stateSources')} ${l.source_links.map((s) => s.label).join(', ')}`
      : l.source_url && !l.source_url_label ? undefined : l.source_scope === 'placeholder' ? keineNorm : (l.source ?? undefined),
    penalty: bussgeldZeile(l, t, lang) ?? undefined,
    // A duty that has not started yet must not read "Ongoing · Live" — that
    // would tell the user they are already in breach. Until its start date
    // the Due cell shows that date plus the countdown; from the day it
    // applies the row silently reverts to its normal cadence.
    // Haengt der Beginn an einem spaeteren Rechtsakt (PPWR Art. 6, 7, 24),
    // ist das Datum der frueheste Tag — und die Zelle sagt das dazu.
    due: daysUntil(l.applies_from) != null
      ? ((date: string) => (l.applies_from_conditional ? t('earliest', { date, defaultValue: `${date} at the earliest` }) : date))(
          new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })
            .format(new Date(`${l.applies_from}T00:00:00`)))
      : l.due === 'Ongoing' ? t('ongoing') : l.due ? cadenceLabel(t, l.due) : '—',
    dueSub: withinHorizon(l.applies_from) != null
      ? t('appliesIn', { count: withinHorizon(l.applies_from) as number, defaultValue: `applies in ${withinHorizon(l.applies_from)} days` })
      : daysUntil(l.applies_from) != null ? ''   // far future: the date says enough
      // Ein Plan ist nicht faellig (CW-F04): keine Tage, kein "gilt jetzt".
      : l.phase === 'planned' ? t('duePlanned', { defaultValue: 'once you start there' })
      : l.due_days != null ? t('days', { count: l.due_days }) : l.due === 'Ongoing' ? t('dueLive', { defaultValue: 'No fixed date' }) : '',
    dueDays: l.due_days ?? undefined,
    recurring: !!l.due || undefined,
    // Seit F1 (23.10.2026) beruht die Stufe auf den Antworten. Aeltere
    // Antworten ohne 'open' kennen nur confirmed/likely.
    state: { kind: l.state === 'confirmed' ? 'confirmed' : l.state === 'open' ? 'open' : 'likely' },
    supports: l.evidence?.supports ?? [],
    decides: l.evidence?.decides ?? [],
    ask: l.evidence?.ask,
    answered: l.evidence?.answered,
    // Same horizon as the stats: a duty landing in days is "now" even
    // though it has not started; one landing in 2030 is not.
    radar: daysUntil(l.applies_from) != null && withinHorizon(l.applies_from) == null,
  }));
}

/** Near-term deadlines count inside this window. */
const SOON_DAYS = 30;

/** Kennzahlen zu Live-Pflichten. `providers` null heisst: die Engine hat keine
 *  Anbieter geliefert (laedt, Fehler) — dann steht "—" statt einer Zahl. */
export function riskMapStats(laws: SearchLaw[], rowCount: number, providers: number | null, providerBasis: 'matched' | 'area' = 'matched') {
  // A not-yet-applicable duty has a real, dated deadline — the day it starts
  // to apply. Counting it keeps the "near deadlines" stat honest; without it
  // a rule landing in two days would be invisible in the headline numbers.
  // Only inside the horizon, though: the 2030 tranche is a roadmap, and
  // averaging it in would report a median deadline three years out.
  // Nicht mit: was nach Angabe des Nutzers schon besteht. Die Frist des
  // erfuellten Erstschritts ist keine anstehende Frist (Vorgabe 08.12.2026).
  const days = laws.filter((l) => l.severity && !l.evidence?.supports?.includes('epr_reg_in_place')).map((l) => l.due_days ?? withinHorizon(l.applies_from))
    .filter((d): d is number => d != null).sort((a, b) => a - b);
  const median = days.length ? days[Math.floor(days.length / 2)] : null;
  const soon = days.filter((d) => d <= SOON_DAYS).length;
  return [
    { value: String(rowCount), label: 'obligations identified' },
    { value: String(soon), label: `with a deadline in ${SOON_DAYS} days` },
    // Leer heisst in der Anzeige "ongoing" — richtig, wenn es Pflichten ohne
    // Frist gibt, falsch, wenn es gar keine gibt. Dann ein Strich.
    { value: median != null ? String(median) : rowCount ? '' : '—', days: median ?? undefined, label: 'median deadline' },
    // Fachpruefung 22.12.2026: "ready" las sich wie bestaetigte
    // Verfuegbarkeit. Gezaehlt wird, was der Anbieter-Kopf zaehlt: Treffer mit
    // bestaetigter Leistung — sonst die Freigaben fuer den Bereich, so benannt.
    { value: providers != null ? String(providers) : '—', label: providerBasis === 'area' ? 'Verified Providers approved for the area' : 'Verified Providers matched', key: providerBasis === 'area' ? 'stats.3area' : undefined },
  ];
}

/** Tabellenzeilen → PDF-Zeilen. Die Zeilen stehen wortgleich — die Engine
 *  spricht Englisch; uebersetzt werden nur Zustands-Beschriftungen. */
/** Die Kopfzeile der angemeldeten Ansicht und des PDFs: was GEPRUEFT wurde
 *  (heutige Maerkte und Sitz, geplante mit Zusatz), dann die Zahl der Bereiche.
 *  Ohne Auswertung des Servers das Land der Sitzung. */
export function riskMapScopeLine(assessment: AssessmentRecord | undefined, fallbackCountry: string, areas: number, t: RiskT): string {
  const a = assessment?.assessed;
  const now = [...new Set([...(a?.current ?? []), ...(a?.seat ?? [])])];
  const assessed = [...now, ...(a?.planned ?? []).filter((m) => !now.includes(m)).map((m) => `${m} (${t('plannedTag')})`)];
  const markets = assessed.length ? assessed.join(' · ') : fallbackCountry;
  return [markets, areas ? t('snapshot.areas', { count: areas }) : null].filter(Boolean).join(' · ');
}

// ─── Eine Abbildung fuer Seite und Listen-Export ─────────────────────────────
// Aus den Pflichten und der Auswertung des Servers entstehen die Zeilen, ihre
// Abschnitte und die PDF-Abschnitte. Die Risk-Map-Seite und der Export aus der
// Liste der Risk Maps rufen dieselbe Funktion: bis 06.12.2026 baute die Liste
// ihr PDF aus einer eigenen, flachen Abbildung ohne Abschnitte und ohne
// Lager- und VAT-Pruefzeilen (Beta-Feedback EPR A4).
/** Die Quellen einer Zeile fuer das PDF: dieselben Links wie in der Ansicht.
 *  Eine Regel mit mehreren Quellen fuehrt alle, eine Hinweiszeile ihre
 *  Beispielseiten, jede andere ihre eine Rechtsgrundlage. */
export function pdfLinksOf(r: ClusterRow): Array<{ label: string; url: string }> {
  if (r.storage?.sources && r.storage.sources.length > 1) return r.storage.sources.map((s) => ({ label: s.label, url: s.url }));
  if (r.sourceLinks?.length) return r.sourceLinks;
  return r.sourceUrl ? [{ label: r.sourceLabel ?? r.sourceUrl, url: r.sourceUrl }] : [];
}

export function riskMapRows(rows: Obligation[], assessment: AssessmentRecord | undefined, t: RiskT, basis: SelectionBasis = 'areas') {
  // F1: Stufe je Pflicht aus den Antworten. Aeltere Zustaende ('answer')
  // zaehlen als offen — sie sind ebenfalls noch keine Aussage.
  const evidenceOf = (o: Obligation): 'confirmed' | 'likely' | 'open' =>
    o.state.kind === 'confirmed' ? 'confirmed' : o.state.kind === 'likely' ? 'likely' : 'open';
  // Der Versandweg je Markt steht ueber den Abschnitten (`RouteQuestions`),
  // nicht an einer Zeile: Die Zeilen zu Einfuhr und Union OSS entstehen erst
  // mit der Antwort (Vorgabe der Mitgruenderin, 09.12.2026).
  const clusterRows: ClusterRow[] = rows.map((o) => {
    // "Besteht bereits" (Vorgabe der Mitgruenderin, 08.12.2026): Einordnung
    // und Arbeitsstand bleiben. Dringlichkeitsstufe und die Frist des schon
    // erfuellten Erstschritts entfallen; das Bussgeld steht nur noch in den
    // Details, mit Fundstelle. Sichtbar bleibt, was konkret noch zu tun ist.
    const duty = o.id ? EPR_DE_DUTY_OF_TEMPLATE[o.id] : undefined;
    const inPlace = duty && o.supports?.includes('epr_reg_in_place')
      ? { duty, handover: !!o.supports?.includes('epr_reg_handover'), penalty: o.penalty } : undefined;
    return {
      title: o.title, severity: o.severity, market: o.market, due: inPlace ? '—' : o.due, dueSub: inPlace ? '' : o.dueSub,
      sourceLabel: o.sourceLabel, sourceUrl: o.sourceUrl, sourceLinks: o.sourceLinks, hint: o.hint, law: o.law, noSource: o.noSource, seat: o.seat, penalty: inPlace ? undefined : o.penalty,
      radar: o.radar, evidence: evidenceOf(o), supports: o.supports ?? [], decides: o.decides ?? [],
      ask: o.ask, answered: o.answered,
      rowKey: o.rowKey, phase: o.phase,
      outside: o.outside, area: o.area, inPlace,
    };
  });
  // Lagerbezogene Checks aus freigegebenen Lagerregeln (Folgeauftrag Lagerung
  // v1.3): eigene Zeilen in denselben Gruppen, mit Land, Phase und dem, was
  // noch offen ist. Ohne freigegebene Regel entsteht hier keine Zeile — das
  // Register der Engine ist heute leer.
  const storageRows: ClusterRow[] = (assessment?.storage.locations ?? []).flatMap((l) => (l.checks ?? []).map((c): ClusterRow => ({
    title: c.title,
    severity: c.priority,
    market: `${c.country} · ${t(`storage.phase.${c.phase}`)}`,
    due: '—',
    // Ein Plan ist nicht faellig, und ein Lagercheck fuehrt keine Frist.
    dueSub: c.phase === 'planned' ? t('duePlanned', { defaultValue: 'once you start there' }) : '',
    sourceLabel: `${c.source.authority} — ${c.source.provision}`,
    sourceUrl: c.source.url,
    evidence: c.state,
    supports: [],
    decides: [],
    rowKey: `storage:${c.rule_id}@${c.country}:${c.phase}`,
    phase: c.phase,
    storage: {
      explanation: c.explanation,
      // Bestimmt die Ausnahme das Ergebnis, ist ihr Satz schon die Erklaerung.
      exception: c.exception?.text && c.exception.text !== c.explanation ? c.exception.text : undefined,
      note: c.note?.text,
      notes: (c.notes ?? (c.note ? [c.note] : [])).filter((n) => !SCOPE_NOTE_IDS.has(n.id)).map((n) => n.text),
      scope: (c.notes ?? []).filter((n) => SCOPE_NOTE_IDS.has(n.id)).map((n) => n.text),
      guidance: c.source.kind === 'official_guidance',
      // Eine Zeile aus einem Entwurf sagt das auf jeder Flaeche dazu.
      preview: c.draft ? t('vat.preview', { version: c.rule_version }) : undefined,
      open: c.open.map((o) => (o.kind === 'location' ? t(`storage.openItem.location.${c.phase}`)
        : o.kind === 'input' ? (o.text ?? o.key)
        : t(`storage.openItem.answer.${o.key}`, { defaultValue: o.key }))),
    },
  })));
  // VAT-Regeln (Einfuhr und IOSS, deutscher Lieferort, Union OSS): eine Zeile
  // je Regel und Folgepunkt, mit ihren Maerkten. Sie laufen mit den
  // Lagerzeilen durch dieselben Flaechen (Risk Map, Snapshot, PDF). Eine Zeile
  // aus einem Entwurf sagt das auf jeder Flaeche dazu.
  storageRows.push(...(assessment?.vat?.checks ?? []).map((c): ClusterRow => ({
    title: c.title,
    severity: c.priority,
    market: `${c.countries.join(', ')} · ${t(`storage.phase.${c.phase}`)}`,
    due: '—',
    dueSub: c.phase === 'planned' ? t('duePlanned', { defaultValue: 'once you start there' }) : '',
    sourceLabel: c.sources[0] ? `${c.sources[0].authority} — ${c.sources[0].provision}` : undefined,
    sourceUrl: c.sources[0]?.url,
    evidence: c.state,
    supports: [],
    decides: [],
    rowKey: `vat:${c.key}`,
    phase: c.phase,
    area: 'tax-vat',
    storage: {
      explanation: c.explanation,
      note: c.notes.join(' ') || undefined,
      open: c.open.map((o) => o.replace(/\.$/, '')),
      sources: c.sources.map((s) => ({ label: `${s.authority} — ${s.provision}`, url: s.url })),
      preview: c.draft ? t('vat.preview', { version: c.rule_version }) : undefined,
    },
  })));
  clusterRows.push(...storageRows);
  // Ausloeser und offene Punkte einer Lagerzeile in einem Text — fuer die
  // Flaechen ohne "Why is this here?" (Snapshot, PDF). Dieselben Bausteine wie
  // in der Gastansicht, in derselben Reihenfolge.
  const storageText = (r: ClusterRow): string => [
    r.storage?.preview,
    ...(r.storage?.scope ?? []),
    r.storage?.exception ?? r.storage?.explanation,
    ...(r.storage?.notes ?? [r.storage?.note]),
    r.storage?.open.length ? `${t('why.decides')} ${r.storage.open.join('; ')}.` : '',
  ].filter(Boolean).join(' ');
  // Eine Ordnung fuer alle Flaechen (lib/riskMapSections): die Zeilen der
  // angemeldeten Ansicht und des PDFs entstehen aus denselben `clusterRows`
  // wie die Gastansicht, in derselben Abschnittsreihenfolge. `meta` traegt,
  // was nur diese beiden Flaechen brauchen.
  const rowMeta = new Map<ClusterRow, { obligationId?: string; dueDays?: number; recurring?: boolean; detail?: string }>();
  rows.forEach((o, i) => rowMeta.set(clusterRows[i], { obligationId: o.id, dueDays: clusterRows[i].inPlace ? undefined : o.dueDays, recurring: o.recurring, detail: o.detail }));
  // Auch Lager- und VAT-Pruefungen tragen einen Arbeitsstand (Beta-Feedback
  // EPR B6: fuer die Lager-VAT-Zeile gab es keinen Statuswaehler). Der
  // Schluessel entsteht aus Regel, Land und Phase, in der Form, die die API
  // als Pflicht-ID annimmt.
  for (const r of storageRows) {
    const id = (r.rowKey ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
    if (id) rowMeta.set(r, { obligationId: id });
  }
  const sectioned = bySection(clusterRows);
  // Kein Bereich gewaehlt ("I'm not sure what I need"): die Hauptkarte heisst
  // dann nicht "Ihre Auswahl" — Ansicht und PDF lesen dieselben Schluessel.
  const mainCopy = chosenCopy(basis);
  const pdfSections = (tasks?: Record<string, ObligationStatus> | null): PdfSection[] => sectioned.map((sec) => ({
    // Heutige und geplante Massnahmen stehen unter "Ihre Auswahl", wie in
    // der Ansicht.
    group: sec.key === 'current' || sec.key === 'planned' ? t(mainCopy.title) : undefined,
    groupSub: sec.key === 'current' || sec.key === 'planned' ? t(mainCopy.sub) : undefined,
    title: t(`sections.${sec.key}.title`),
    sub: t(sec.key === 'current' ? mainCopy.currentSub : `sections.${sec.key}.sub`),
    rows: sec.items.map((r): PdfObligation => {
      const m = rowMeta.get(r);
      const cls = classificationOf(r, t);
      return {
        severity: r.severity,
        unclearLabel: r.evidence === 'open' ? t('priorityUnclear') : r.inPlace ? t('inPlace.chip') : undefined,
        title: r.title,
        // Lagerzeilen: Ausloeser, offene Punkte und alle Quellen (VAT-Regeln
        // fuehren mehrere). Sonst Rechtsgrundlage und Bussgeld wie bisher,
        // dazu, was noch zu klaeren ist.
        detail: r.storage
          ? [storageText(r), r.storage.sources && r.storage.sources.length > 1 ? r.storage.sources.map((s2) => s2.label).join('; ') : r.sourceLabel].filter(Boolean).join(' ')
          : [m?.detail, r.sourceUrl && r.sourceLabel ? r.sourceLabel : null, r.inPlace ? inPlaceText(r.inPlace, t) : null].filter(Boolean).join(' · '),
        // Die Einordnung in Worten, wie an der Zeile der Ansicht: was darauf
        // hindeutet, was fehlt bzw. die offene Frage, naechster Schritt.
        statusLines: r.storage ? [] : (() => {
          const sp = statusPartsOf(r, t);
          return [
            sp.hints.length ? `${t('status.hints')} ${sp.hints.join('; ')}.` : '',
            sp.answered.length ? `${t('why.answered')} ${sp.answered.join('; ')}.` : '',
            sp.open.length ? `${t(sp.question ? 'status.openQuestion' : 'status.missing')} ${sp.open.join('; ')}.` : '',
            sp.next ? `${t('status.next')} ${sp.next}` : '',
          ].filter(Boolean);
        })(),
        links: pdfLinksOf(r),
        market: r.market,
        // Ob die Pflicht greift, ist offen: dann ist auch nichts faellig.
        due: r.evidence === 'open' ? '—' : r.due,
        dueSub: r.evidence === 'open' ? '' : r.dueSub,
        stateLabel: cls.label,
        statusLabel: tasks && m?.obligationId ? t(`snapshot.task.${tasks[m.obligationId] ?? 'open'}`) : undefined,
      };
    }),
  }));
  return { clusterRows, storageRows, storageText, rowMeta, sectioned, pdfSections };
}

// ─── Warum 87 % 87 % sind ─────────────────────────────────────────────────────
// Das DNA-Addendum V2 (P1) verlangt sichtbare ✓/Lücken-Kriterien hinter der
// Match-Zahl. Die Zahl ist im Backend exakt zerlegbar:
//     match = 60 * Marktabdeckung + 40 * (getroffene / angefragte Bereiche)
// Deshalb wird hier NICHTS geschätzt — es wird nur ausgeschrieben, was der
// Score ohnehin ist. Fehlt match_basis (ältere Payloads), erscheint gar nichts:
// eine erfundene Begründung wäre schlechter als eine nackte Zahl.
/** U3: Unter lg steht der Ablauf-Hinweis im Seitenkopf statt in der Topbar —
 *  ruhig, und bewusst nicht neben dem Speichern-Knopf. */
function GuestExpiryNote() {
  const { t } = useTranslation('results');
  return (
    <p data-testid="guest-expiry-mobile" className="mt-3 inline-flex items-center gap-1.5 text-body-xs text-fg-secondary lg:hidden">
      <Lock size={13} aria-hidden /> {t('topbar.guestBadge')}
    </p>
  );
}

export function ResultsRiskMap() {
  // Zwei Namensraeume: die Seite spricht 'results', die belegte Obergrenze
  // lebt in 'common' und wird von vier weiteren Flaechen genauso gelesen.
  const { t } = useTranslation(['results', 'common']);
  const location = useLocation();
  // Profile survives the magic-link roundtrip via localStorage (Wave A2):
  // router state is lost when the user returns from the e-mail.
  const stateProfile = location.state?.searchProfile as SearchProfile | undefined;
  const storedProfile = (() => {
    try { return JSON.parse(localStorage.getItem('ch360_last_profile') || 'null') as SearchProfile | null; }
    catch { return null; }
  })();
  const profile = stateProfile ?? storedProfile ?? undefined;
  const [saveOpen, setSaveOpen] = useState(false);
  // "Antworten bearbeiten" als Schublade (Canvas-Wahl 1B/2B, 2026-09-05).
  // Nach "Als Variante kopieren" landet man hier auf der Kopie mit
  // openAnswers im Router-State — die Schublade geht sofort auf.
  const [answersOpen, setAnswersOpen] = useState<boolean>(!!location.state?.openAnswers);
  // Die Frage, die "Answer Questions" eines Bereichs in der Schublade aufklappt.
  const [answerFocus, setAnswerFocus] = useState<string | null>(null);
  // Partner oeffnen als Schublade ueber der Sitzung (Canvas 1C, 2026-09-15) —
  // wie auf der Bereichsseite. Kein Seitenwechsel, die Ergebnisse bleiben stehen.
  const [partnerOpen, setPartnerOpen] = useState<AnonProvider | null>(null);
  const [partnerStart, setPartnerStart] = useState<'profil' | 'termin'>('profil');
  // Termine des Nutzers je Anbieter: wo einer liegt, traegt die Karte den
  // Klarnamen statt des Pseudonyms (Stufe 3).
  const [booked, setBooked] = useState<BookingByKey>({});
  const [reloadKey, setReloadKey] = useState(0);
  // "Also review my existing business" (Entscheidung 30.11.2026): Das
  // bestehende Geschaeft kommt erst nach diesem Klick in die Pruefung.
  const [reviewExisting, setReviewExisting] = useState(false);
  const { isLoggedIn, user } = useAuthStore();

  // Nur angemeldet: ein Gast hat keine Termine, und die Anfrage endete fuer
  // ihn in einem 401 (abgefangen, aber im Log und im Netzwerk). Meldet sich
  // jemand auf der Seite an, laedt es nach.
  useEffect(() => {
    if (!isLoggedIn) { setBooked({}); return; }
    let alive = true;
    loadBookingsByKey()
      .then((b) => { if (alive) setBooked(b); })
      .catch(() => { if (alive) setBooked({}); });
    return () => { alive = false; };
  }, [isLoggedIn]);
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || 'en';
  // Phase-3 wiring: one results surface, two entrances (funnel + dashboard).
  // ?session=<id> re-queries /search with that session's stored profile.
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session');

  // Handover 1.0 §5 "Add to Selection": die Merkliste des Nutzers. Laedt sie
  // nicht, gibt es keinen Knopf — ein "Add" fuer etwas schon Gemerktes waere
  // eine falsche Auskunft.
  const [savedRefs, setSavedRefs] = useState<Set<string> | null>(null);
  const [saveFailed, setSaveFailed] = useState<{ ref: string; full: boolean } | null>(null);
  // Je Anbieter hoechstens eine Anfrage unterwegs: ein Doppelklick schickte
  // sonst PUT und DELETE parallel, und der Server haette in beliebiger
  // Reihenfolge entschieden — der Knopf zeigte dann etwas anderes als die Liste.
  const savePending = useRef(new Set<string>());
  useEffect(() => {
    if (!isLoggedIn) return;
    let alive = true;
    fetchSavedProviders()
      .then((list) => { if (alive) setSavedRefs(new Set(list.flatMap((s) => (s.available ? [s.public_ref] : [])))); })
      .catch(() => { if (alive) setSavedRefs(null); });
    return () => { alive = false; };
  }, [isLoggedIn]);
  // Optimistisch umschalten, bei Fehler zurueck und sagen, dass es nicht ging.
  const toggleSave = async (ref: string) => {
    if (!savedRefs || savePending.current.has(ref)) return;
    const was = savedRefs.has(ref);
    const flip = (on: boolean) => setSavedRefs((prev) => {
      const next = new Set(prev ?? []);
      if (on) next.add(ref); else next.delete(ref);
      return next;
    });
    savePending.current.add(ref);
    setSaveFailed(null);
    flip(!was);
    try {
      if (was) await forgetProvider(ref); else await saveProvider(ref, sessionId);
    } catch (err) {
      flip(was);
      setSaveFailed({ ref, full: err instanceof ApiError && err.status === 409 });
    } finally {
      savePending.current.delete(ref);
    }
  };
  // `query` haelt fest, womit tatsaechlich gesucht wurde — der Umfang der
  // leeren Zustaende (welche Maerkte geprueft wurden) muss dieselbe Frage
  // beschreiben, nicht das lokale Profil, wenn eine Sitzung es ersetzt hat.
  const { data: searchData, source: searchSource, loading: searchLoading, error: searchError } = useApiData<{ providers: AnonProvider[]; providersOutside: OutsideProvider[]; laws: SearchLaw[]; basis?: SelectionBasis; heldBackIn?: { id: string; domain: string }[]; coverage?: SearchCoverage; phases?: Record<string, 'current' | 'planned' | 'both'>; assessment?: AssessmentRecord; session: SessionRowData | null; query: Parameters<typeof runSearch>[0] | null }>(async () => {
    let query: Parameters<typeof runSearch>[0] = profile ?? {};
    let session: SessionRowData | null = null;
    if (sessionId) {
      try {
        const s = (await fetchSessions()).find((x) => x.id === sessionId);
        // Mit den Zielmaerkten: bis 2026-10-10 suchte eine gespeicherte
        // Sitzung nur im Heimatmarkt — die Matrix "Limited coverage" (C2)
        // haette dann nur eine Spalte gekannt, und Pflichten der Zielmaerkte
        // fehlten, obwohl der Gast sie fuer dasselbe Profil sieht.
        // Mit den gespeicherten Antworten (D9, 24.10.2026): die Engine leitet
        // aus ihnen die Fakten ab (Operations-Karte, Wizard-v1a-details).
        // Ohne sie stand eine Pflicht, die der Gast als "confirmed" sah,
        // beim Wiederoeffnen wieder als "likely" da. Maerkte und Bereiche
        // kommen weiter aus den Spalten — die sind massgeblich.
        if (s) { session = s; query = { ...(s.answers ?? {}), country: s.country ?? '', markets: s.markets ?? [], categories: s.categories as SearchProfile['categories'] }; }
      } catch { /* handled below */ }
      // Keine Sitzung geladen → Fehlerzustand, nicht das zuletzt lokal
      // gespeicherte Profil. Das gehoerte zu einer anderen Auswertung und
      // haette unter der Adresse dieser Sitzung fremde Ergebnisse gezeigt
      // (Wizard-Audit F4).
      if (!session) throw new Error('session unavailable');
    }
    if (reviewExisting) query = { ...query, details: { ...(query.details ?? {}), reviewExisting: true } as SearchProfile['details'] };
    const res = await runSearch(query);
    // Engine nicht gerechnet → riskMapFailed mit Referenz, nicht "keine
    // Pflichten" und auch keine Anbieter ohne die Pflichten dazu.
    const laws = lawsOf(res);
    return { providers: res.providers, providersOutside: res.providers_outside ?? [], laws, basis: res.laws_basis ?? 'areas', heldBackIn: res.laws_held_back_in ?? [], coverage: res.coverage, phases: res.market_phase, assessment: res.assessment, session, query };
  }, { providers: [], providersOutside: [], laws: [], session: null, query: null }, [sessionId, reloadKey, reviewExisting]);
  // Anbieter zaehlen nur, wenn die Engine sie geliefert hat. Bis 2026-09-22
  // stand hier beim Laden und bei einem API-Fehler eine Design-Fixture mit drei
  // erfundenen Anbietern (100/87/73 %); sie haette einem Nutzer ohne einen
  // einzigen passenden Anbieter drei gezeigt (Entscheidung 2026-09-22,
  // "echte Zahl"; DNA §4.5 "Never give false reassurance").
  const providersLive = searchSource === 'api';
  const anonProviders = providersLive ? searchData.providers : [];
  // F2 (Wizard-Audit, 23.10.2026): kommt nur, wenn niemand einen angefragten
  // Bereich abdeckt. Ohne Match-Prozent, getrennt unter der Luecke.
  const outsideProviders = providersLive && anonProviders.length === 0 ? searchData.providersOutside : [];

  // Vier Zustaende, die bis 2026-09-22 einer waren. Vorher galt: was nicht
  // live ist, ist die Design-Fixture — beim Laden, bei einem API-Fehler und
  // wenn die Engine nichts fand, sah der Nutzer dieselben acht erfundenen
  // Pflichten, als haette die Engine sie gefunden.
  //
  //   live     die Engine hat bewertete Pflichten geliefert → Tabelle
  //   none     die Engine hat geantwortet und nichts gefunden → Zustand
  //   loading  die Engine rechnet noch → Zustand
  //   failed   die Engine hat nicht geantwortet → Zustand, Try Again
  //
  // Die Fixture gibt es seitdem nicht mehr. `useApiData` braucht nur noch
  // die Form; Inhalt kommt ausschliesslich aus der Engine. Live-Zeilen stehen
  // wortgleich (die Engine spricht Englisch).
  const liveLaws = searchData.laws.filter((l) => l.severity);
  const isLive = liveLaws.length > 0;
  const pageState: 'live' | 'none' | 'loading' | 'failed' = isLive
    ? 'live'
    : searchSource === 'api' ? 'none'
    : searchLoading ? 'loading' : 'failed';
  const noRequirements = pageState === 'none';
  // J3: nach ~8 s ohne Ergebnis wechselt der Ladezustand — aber nur, wenn die
  // Antworten nachweislich gespeichert sind. Sonst bleibt es beim Laden; ein
  // gescheitertes Laden zeigt riskMapFailed.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (pageState !== 'loading') return;
    const timer = setTimeout(() => setSlow(true), DELAYED_AFTER_MS);
    return () => clearTimeout(timer);
  }, [pageState, reloadKey]);

  // Wave A1: arriving from the wizard persists the session (the editable
  // dossier). Guest-anchored via guest_key; fire-and-forget — the page renders
  // regardless, and a failed save just means no resume anchor.
  //
  // J3 (Canvas 09.10.2026): seit 2026-10-10 wird das Speichern abgewartet und
  // sein Ausgang gemerkt — "Your answers are saved" im Zustand riskMapDelayed
  // darf nur stehen, wenn es stimmt. Die Seite rendert weiter sofort.
  const savedRef = useRef(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [savedId, setSavedId] = useState<string | null>(null);
  useEffect(() => {
    // Eine geoeffnete Sitzung ist schon gespeichert. Ohne diese Sperre legte
    // jedes Oeffnen aus dem Workspace das alte lokale Profil als neue Sitzung
    // an (Wizard-Audit F4).
    if (!profile || savedRef.current || sessionId) return;
    savedRef.current = true;
    localStorage.setItem('ch360_last_profile', JSON.stringify(profile));
    setSaveState('saving');
    saveWizardSession(profile)
      .then((id) => { setSavedId(id); setSaveState('saved'); })
      .catch(() => setSaveState('failed')); /* offline/demo — kein Anker, kein "saved" */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Angemeldet gehoert die Seite unter die Adresse ihrer Sitzung. Ohne
  // `?session=` oeffnete "Edit answers" einen leeren Wizard, und jedes
  // Neuladen legte dieselben Antworten als weitere Sitzung an (Beta-QA
  // 02.12.2026). Erst wechseln, wenn die Sitzung dem Konto wirklich gehoert —
  // direkt nach dem Signup kann die Uebernahme noch laufen; dann bliebe unter
  // der neuen Adresse nur "session unavailable".
  useEffect(() => {
    if (!isLoggedIn || !savedId || sessionId) return;
    let alive = true;
    fetchSessions()
      .then((list) => {
        if (alive && list.some((x) => x.id === savedId)) navigate(`/${locale}/results?session=${savedId}`, { replace: true });
      })
      .catch(() => { /* die Seite bleibt, wie sie ist */ });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, savedId, sessionId]);
  // Eine Rueckfrage an der Zeile (Entscheidung 06.12.2026): die Antwort geht
  // in `details.ruleInputs` der Auswertung, die Karte rechnet neu. Angemeldet
  // in die Sitzung; als Gast ins lokale Profil und in eine gespeicherte
  // Sitzung mit diesem Stand, damit die Antwort die Anmeldung uebersteht.
  const saveRowAnswer = async (id: string, value: string) => {
    const base = (sessionId ? searchData.session?.answers : profile) as SearchProfile | null | undefined;
    if (!base) throw new Error('no answers to extend');
    const details = { ...(base.details ?? {}), ruleInputs: { ...(base.details?.ruleInputs ?? {}), [id]: value } } as SearchProfile['details'];
    const next = { ...base, details } as SearchProfile;
    if (sessionId) await updateSessionAnswers(sessionId, next);
    else {
      localStorage.setItem('ch360_last_profile', JSON.stringify(next));
      navigate(`${location.pathname}${location.search}`, { replace: true, state: { ...(location.state ?? {}), searchProfile: next } });
      saveWizardSession(next).then((sid) => { setSavedId(sid); setSaveState('saved'); }).catch(() => { /* offline/demo: das lokale Profil traegt die Antwort */ });
    }
    setReloadKey((k) => k + 1);
  };
  // Antworten gelten als gespeichert, wenn das Speichern bestaetigt ist oder
  // die Suche aus einer gespeicherten Sitzung kommt.
  const answersSaved = saveState === 'saved' || !!sessionId;
  const delayed = pageState === 'loading' && slow && answersSaved;

  // marketUnavailable (Canvas D3 · E3 · F3, Figma 3470:2011/2129/2221): die
  // Engine hat geantwortet, aber keinen der angefragten Maerkte pruefen
  // koennen. Dann waere C3 ("No immediate requirements identified") eine
  // Aussage ueber eine Pruefung, die es nicht gab. Gemischte Faelle (DE + BR)
  // bleiben C3 (Entscheidung 2026-09-27), mit I1 · J1 · K3 (unten).
  // Unter der Adresse einer Sitzung nie das lokale Profil: Ist die Sitzung
  // nicht geladen, zeigte der Kopf sonst Maerkte einer anderen Auswertung
  // (Fachpruefung 22.12.2026: TR-Karte mit NL als Markt).
  const scopeProfile = searchData.query ?? (sessionId ? null : profile) ?? null;
  const marketUnavailable = pageState === 'none' && isMarketUnavailable(scopeProfile);
  const unavailable = marketUnavailable && scopeProfile ? unavailableMarketsOf(scopeProfile) : [];
  const requestAreas = scopeProfile ? scopeOf(scopeProfile, 'requested').areas : [];
  // Gemischte Maerkte (Canvas I1 · J1 · K3, Figma 3546:2497/2657/20736): DE
  // geprueft, BR nicht. Die Map darf dann nicht vollstaendig wirken — jede
  // Flaeche nennt den ungeprueften Markt und bietet die Anfrage an.
  const partial = (pageState === 'live' || pageState === 'none') && !marketUnavailable
    ? partialMarketsOf(scopeProfile)
    : [];
  // Als Gast zaehlt, wer kein echtes Konto hat — auch ein Demo-Login: der
  // hat keinen JWT, der Server braucht dann den guest_key (sonst 400).
  const { status: requestStatus, send: sendRequest } = useMarketRequests({ areas: requestAreas, asGuest: !user });
  const allRequested = unavailable.length > 0 && unavailable.every((m) => requestStatus[m] === 'sent');
  // Entscheidung a (11.10.2026), Canvas P1 · Q1: ein gepruefter Markt ohne
  // freigegebenen Anbieter. Ausgeloest aus den Abdeckungsdaten der Suche
  // (coverage), nicht aus der Laenderliste der Engine — die kennt den Markt
  // ja. Aeltere Antworten ohne coverage: der gepruefte Umfang aus dem Profil.
  const noProviderMatch = providersLive && (pageState === 'live' || pageState === 'none') && !marketUnavailable && anonProviders.length === 0;
  const noMatchGaps = useMemo(() => {
    if (!noProviderMatch) return [];
    const fromCoverage = coverageGaps(searchData.coverage);
    if (fromCoverage.length) return fromCoverage;
    const scope = scopeProfile ? scopeOf(scopeProfile, 'checked') : null;
    return scope && scope.areas.length ? scope.markets.map((m) => ({ market: m, areas: scope.areas })) : [];
  }, [noProviderMatch, searchData.coverage, scopeProfile]);
  const coverageRequest = useCoverageRequest(noMatchGaps, !user);
  // Der Block nennt den Markt der Suche und die angefragten Bereiche, die
  // keiner dieser Anbieter abdeckt. "View profile" nur mit Konto (das Profil
  // liegt hinter dem Login); fit=outside blendet dort die Buchung aus.
  const outsideBlock = (stacked: boolean) => outsideProviders.length > 0 && !marketUnavailable ? (
    <OutsideFitProviders
      providers={outsideProviders}
      requested={(scopeProfile?.categories ?? []) as string[]}
      market={scopeProfile?.country ?? ''}
      stacked={stacked}
      onViewProfile={user ? (ref) => {
        const q = new URLSearchParams({ fit: 'outside' });
        const need = (scopeProfile?.categories ?? []) as string[];
        if (need.length) q.set('need', need.join(','));
        if (sessionId) q.set('session', sessionId);
        navigate(`/${locale}/p/${ref}?${q.toString()}`);
      } : undefined}
    />
  ) : null;
  // Entscheidung c (11.10.2026), Canvas S1: "begrenzt" auch fuer Gaeste.
  const guestLimited = !user && providersLive && anonProviders.length > 0 && isLimitedCoverage(anonProviders.length, searchData.coverage);
  // Die Engine hat geantwortet — mit oder ohne Pflichten. Nur dann gibt es
  // eine Map, die man speichern kann, und eine Aussage "what applies to you".
  const hasResult = pageState === 'live' || pageState === 'none';
  const rows: Obligation[] = isLive ? liveObligations(liveLaws, t, i18n.language, locale, searchData.phases) : [];
  // Was ausgewertet wurde, nach Rolle getrennt — so wie gefragt (Handover
  // v1.1, Feedback CW-F03/F05). "Nicht bekannt" ist nicht "noch keine
  // Verkaeufe", und ein geplantes Gruendungsland ist kein geplanter Markt.
  const phaseLine = (() => {
    const q = searchData.query as { markets?: string[]; details?: { marketsStatus?: string; plannedMarkets?: string[]; establishment?: string[]; plannedEstablishment?: string[] } } | null;
    const d = q?.details;
    if (!d) return '';
    const codes = (xs?: string[]) => (xs ?? []).filter((x) => /^[A-Z]{2}$/.test(x));
    const current = codes(q?.markets);
    const planned = codes(d.plannedMarkets);
    const plannedEst = codes(d.plannedEstablishment);
    const undecided = (d.plannedMarkets ?? []).includes('undecided');
    // Ohne Plan und ohne offene Angabe sagt die Zeile nichts Neues.
    if (!planned.length && !plannedEst.length && !undecided && current.length) return '';
    const parts = [
      current.length ? t('header.line.sellingToday', { countries: current.join(', ') })
        : d.marketsStatus === 'not-yet' ? t('header.line.noSalesYet')
        : d.marketsStatus === 'not-sure' ? t('header.line.marketsUnknown')
        : '',
      !current.length && codes(d.establishment).length ? t('header.line.establishedIn', { countries: codes(d.establishment).join(', ') }) : '',
      plannedEst.length ? t('header.line.plannedEstablishment', { countries: plannedEst.join(', ') }) : '',
      planned.length ? t('header.line.plannedMarkets', { countries: planned.join(', ') })
        : undecided ? t('header.line.plannedUndecided')
        : '',
    ].filter(Boolean);
    return parts.join(' · ');
  })();
  // Pruefumfang und Lager (Feedback CW-F01/F02), aus der Antwort des Servers:
  // was fuer heute geprueft wurde, was der gewaehlte Umfang auslaesst, und
  // was zum Lager erfasst, aber nicht ausgewertet ist.
  const scopeLines = (() => {
    const a = searchData.assessment;
    if (!a) return { check: '' };
    const names = (xs: string[]) => xs.join(', ');
    const check = a.check.mode === 'countries'
      ? [t('header.scope.checked', { countries: names(a.check.countries) }), a.check.outside.length ? t('header.scope.outside', { countries: names(a.check.outside) }) : ''].filter(Boolean).join(' ')
      : a.check.mode === 'all-current' && !a.check.current_markets_known ? t('header.scope.allButUnknown')
      : a.check.mode === 'all-current' && a.assessed.current.length ? t('header.scope.all', { countries: names(a.assessed.current) })
      : a.check.mode === 'unknown' ? t(a.check.current_markets_known ? 'header.scope.undecided' : 'header.scope.undecidedUnknown')
      : '';
    return { check };
  })();
  const prioritiesCovered = (p: AnonProvider, settled: ReadonlySet<string>) => prioritiesCoveredBy(liveLaws, rows, p, settled);
  const basis: SelectionBasis = searchData.basis ?? 'areas';
  const { clusterRows, storageText, rowMeta, sectioned, pdfSections } = riskMapRows(rows, searchData.assessment, t, basis);
  // Variante 1 (25.10.2026): Die Engine fuellt auf mindestens vier Bereiche
  // auf. Die Unterzeile nennt diese Bereiche, statt nur die gewaehlten zu
  // zaehlen und fremde Pflichten still darunter zu mischen.
  const extraAreas = new Set(rows.filter((o) => o.outside && o.domain).map((o) => o.domain)).size;
  const evidenceCounts = {
    confirmed: clusterRows.filter((r) => r.evidence === 'confirmed').length,
    likely: clusterRows.filter((r) => r.evidence === 'likely').length,
    open: clusterRows.filter((r) => r.evidence === 'open').length,
  };


  // Stat strip mirrors the table: count, near-term deadlines, median
  // days-to-deadline, matched partners. Fixture values until the API answers.
  //
  // Brand & Marketing Map V1 §5/§11 rules out "fear-first penalty language".
  // The strip used to lead with "€530k total exposure" — the biggest number on
  // screen was a threat. Penalties are still shown per obligation (they are
  // facts, and useful for prioritising), but the headline stat now conveys
  // URGENCY instead of DREAD: how many deadlines are actually near.
  // Kennzahlen nur, wenn die Engine geantwortet hat. Beim Laden und bei einem
  // Fehler gibt es keine — "0 obligations identified" waere dann eine
  // Behauptung ueber ein Ergebnis, das es nicht gibt.
  // Auch nicht bei marketUnavailable: die Engine hat nichts geprueft, "0"
  // waere ein Ergebnis, das es nicht gibt.
  // Checklist v1.0: "one … returns the singular" — auch in der Leiste: bis
  // 2026-10-10 stand hier "1 Verified Providers ready". Zahlwerte zaehlen,
  // "21 days" nicht.
  const statLabel = (i: number, s: { value: string | number; label: string; key?: string }) => {
    const n = /^\d+$/.test(String(s.value)) ? Number(s.value) : undefined;
    const key = s.key ? `${s.key}.label` : `stats.${i}.label`;
    return t(key, n === undefined ? { defaultValue: s.label } : { defaultValue: s.label, count: n });
  };
  const providerCount = matchSummary(anonProviders);
  const providersMatched = ['confirmed', 'legacy'].includes(providerCount.state);
  const stats = isLive || (noRequirements && !marketUnavailable)
    ? riskMapStats(liveLaws, rows.length, providersLive ? (providersMatched ? providerCount.confirmed : anonProviders.length) : null, providersMatched ? 'matched' : 'area')
    : null;

  // Abgenommene Zustands-Copy (Checklist v1.0) fuer alles, was keine Tabelle
  // ist. Alle drei Aussagen stimmen hier:
  //   loading  "We're reviewing your answers…" — die Engine rechnet gerade.
  //            Keine Aktion, der Banner meldet den Fortschritt als role=status.
  //   failed   "Please try again. If the problem continues, contact support." —
  //            Try Again stoesst die Abfrage neu an, Contact Support fuehrt auf
  //            die Kontaktseite.
  //   none     "This does not mean that no obligations apply" — der Grund,
  //            warum eine leere Liste nicht als Entwarnung gelesen wird.
  //            "Review My Answers" nur, wo der Knopf die Antworten zeigt: bei
  //            einer gespeicherten Sitzung. Fuer einen Gast gibt es das nicht —
  //            der Wizard stellt fruehere Antworten nicht wieder her.
  // Die Schublade haengt nur in der eingeloggten Ansicht im Baum.
  // Als Banner erscheint der Zustand nur noch in der eingeloggten Ansicht
  // (SessionSnapshot, Slot emptyState — ohne Figma-Pendant). Die Gast-Seite
  // rendert ihn als ganze Seite nach Figma 3390:14594, s. u.
  const canReviewAnswers = !!(isLoggedIn && sessionId && searchData.session);
  // 5B: Gezaehlt wird nur, was der Knopf auch erreicht. Seit 24.10.2026
  // kennt auch die Antworten-Schublade (gespeicherte Sitzung) alle
  // Wizard-v1a-Fragen — beide Wege erreichen dieselben Fragen.
  // Welche eine Frage am meisten klaert — der Hinweis nennt sie, und der Knopf
  // oeffnet genau sie statt der Uebersicht (Feedback CW-F06).
  const bestQuestion = bestWizardQuestion(clusterRows, { fullWizard: true, profile: searchData.query });
  // 5A: derselbe Massstab je Bereich.
  const factHints = areaHints(clusterRows, { fullWizard: true, profile: searchData.query });
  // Fachfragen der gewaehlten Bereiche (Question Bank). Sind dort Fragen
  // offen, fuehrt "Answer Questions" zur ersten offenen Frage DIESES Bereichs
  // — nicht zu einer allgemeinen Frage. Erst wenn sie beantwortet sind, steht
  // dort wieder der Hinweis, welche allgemeine Antwort Pflichten klaert.
  const domainAnswers = (searchData.query?.details as { domainAnswers?: Record<string, string[]> } | undefined)?.domainAnswers;
  // Allgemeine Antworten, die eine Fachfrage ersetzen (GPSR: Kundengruppe).
  const customerFact = (searchData.query?.details as { customers?: string } | undefined)?.customers;
  const domainFacts = customerFact ? [`cu:${customerFact}`] : [];
  const serviceOpen = openDomainSteps(searchData.query?.categories, domainAnswers, domainFacts);
  const supportAreas = answeredDomainSteps(searchData.query?.categories, domainAnswers, domainFacts);
  const areaInfo: AreaHint[] = [
    ...serviceOpen.map((s) => ({ area: s.area, count: s.open.length, step: s.open[0], kind: 'service' as const })),
    ...factHints.filter((h) => !serviceOpen.some((s) => s.area === h.area)),
  ];
  // Welche Frage die Antworten-Schublade aufklappt: die des angeklickten
  // Bereichs, sonst die eine, die am meisten klaert.
  const answerQuestion = (step: string) => {
    if (canReviewAnswers) { setAnswerFocus(step); setAnswersOpen(true); }
    else navigate(`/${locale}/wizard?refine=1&step=${step}`);
  };

  // Die Rollenangabe an der LUCID-Zeile (Vorgabe der Mitgruenderin,
  // 15.12.2026): dieselbe Antwort wie im Wizard (E04) oder genau diese Frage,
  // nie eine zweite. Die Antwort geht nicht in die Auswertung ein — aus der
  // Rolle allein folgt keine Pflicht.
  const roleOptions = domainCard('E04')?.options ?? [];
  const roleValues = (domainAnswers?.E04 ?? []).filter((o) => roleOptions.includes(o));
  const roleAsked = (searchData.query?.categories ?? []).includes('product-packaging')
    && domainStepsFor('product-packaging', new Set([...selectionOfDomainAnswers(domainAnswers), ...domainFacts])).includes(qStep('E04'));
  const lucidRow = clusterRows.find((r) => rowMeta.get(r)?.obligationId === 'prod-epr' && /\bDE\b/.test(r.market));
  const rowRole: RowRole | null = lucidRow && (roleValues.length > 0 || roleAsked)
    ? { rowKey: lucidRow.rowKey ?? lucidRow.title, values: roleValues, onEdit: roleAsked ? () => answerQuestion(qStep('E04')) : undefined }
    : null;

  // "Leistung nennen" im Kopf der Anbieter (Zustand `open`): zur ersten
  // offenen Fachfrage, sonst zur Leistungsfrage des ersten gewaehlten Bereichs.
  const clarifyNeed = () => {
    const first = serviceOpen[0]?.open[0] ?? domainStepsFor((searchData.query?.categories ?? [])[0] ?? '', new Set())[0];
    if (first) answerQuestion(first); else navigate(`/${locale}/wizard?refine=1`);
  };

  // Bereiche ausserhalb der Auswahl, zu denen die Risk Map Zeilen zeigt und
  // fuer die es Fachfragen gibt. Der Nutzer nimmt einen Bereich ausdruecklich
  // auf; mit gespeicherter Sitzung in der Antworten-Schublade (Bereiche),
  // sonst im Wizard, der mit dem Bereich und dessen erster Fachfrage oeffnet.
  // Uebernommen wird er erst, wenn der Nutzer dort bestaetigt.
  const chosenAreas = new Set<string>(searchData.query?.categories ?? []);
  // Ohne gewaehlten Bereich gibt es kein "ausserhalb": angeboten werden dann
  // die Bereiche, aus denen der Server allgemeine Zeilen weggelassen hat.
  const heldBackAreas = (searchData.heldBackIn ?? []).map((l) => areaSlugOfLaw(l as SearchLaw)).filter((a): a is string => !!a);
  const addableAreas = [...new Set(basis === 'answers' ? heldBackAreas : clusterRows.filter((r) => r.outside && r.area).map((r) => r.area as string))]
    .filter((a) => !chosenAreas.has(a) && domainStepsFor(a, new Set()).length > 0);
  const addArea = (area: string) => {
    if (canReviewAnswers) { setAnswerFocus('domains'); setAnswersOpen(true); }
    else navigate(`/${locale}/wizard?refine=1&add=${area}`);
  };

  // Zurueck zur Marktwahl: mit gespeicherter Sitzung die Antworten-Schublade,
  // sonst der Wizard (wie "Edit answers" im Snapshot).
  const exploreOtherMarkets = () => (canReviewAnswers ? setAnswersOpen(true) : navigate(`/${locale}/wizard`));

  const stateKey = marketUnavailable ? 'marketUnavailable'
    : pageState === 'none' ? 'noRequirements'
    : pageState === 'loading' ? (delayed ? 'riskMapDelayed' : 'riskMapLoading')
    : pageState === 'failed' ? 'riskMapFailed' : null;
  const stateBanner = stateKey && (
    <Banner
      status={pageState === 'failed' ? 'error' : 'info'}
      title={t(`common:states.${stateKey}.heading`)}
      action={
        pageState === 'failed' ? (
          <span className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>
              {t('common:states.actions.tryAgain')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => navigate(`/${locale}/contact`)}>
              {t('common:states.actions.contactSupport')}
            </Button>
          </span>
        ) : delayed ? (
          <span className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>
              {t('common:states.actions.tryAgain')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => (canReviewAnswers ? setAnswersOpen(true) : navigate(`/${locale}/wizard`))}>
              {t('common:states.actions.returnToAssessment')}
            </Button>
          </span>
        ) : pageState === 'none' && canReviewAnswers ? (
          <Button size="sm" variant="secondary" onClick={() => setAnswersOpen(true)}>
            {t('common:states.actions.reviewMyAnswers')}
          </Button>
        ) : undefined
      }
    >
      {t(`common:states.${stateKey}.message`)}
    </Banner>
  );
  // Mit Konto (F3): je Markt eine Karte mit Opt-in fuer das Update. Die
  // Adresse ist die des Kontos; ein Konto ohne Adresse bekommt kein Angebot.
  const stateNode = marketUnavailable ? (
    <div className="flex flex-col gap-4">
      {stateBanner}
      {unavailable.map((m) => (
        <MarketRequestCard
          key={m}
          market={m}
          areas={requestAreas}
          email={user?.email ?? null}
          status={requestStatus[m] ?? 'idle'}
          onRequest={(notify) => sendRequest(m, notify)}
          onExplore={exploreOtherMarkets}
        />
      ))}
    </div>
  ) : stateBanner;


  // ─── Eingeloggt: der Sitzungs-Snapshot ────────────────────────────────────
  // Dieselben Daten, andere Flaeche. Das Gast-Chrome darunter (30-Minuten-
  // Karte, "Karte speichern", das Schluss-Band) lief bis 2026-08-29 auch fuer
  // eingeloggte Nutzer — es haengt jetzt tatsaechlich am Login.
  const snapshotRows: SnapshotRow[] = sectioned.flatMap((sec) => sec.items.map((r): SnapshotRow => {
    const m = rowMeta.get(r);
    const cls = classificationOf(r, t);
    return {
      obligationId: m?.obligationId,
      severity: r.severity,
      inPlace: !!r.inPlace || undefined,
      title: r.title,
      market: r.market,
      due: r.due,
      dueSub: r.dueSub,
      dueDays: m?.dueDays,
      recurring: m?.recurring,
      section: sec.key,
      planned: r.phase === 'planned',
      // Offen heisst hier: ob die Pflicht greift, ist nicht geklaert.
      state: r.evidence === 'open' ? { kind: 'answer', count: Math.max(1, (r.storage?.open ?? r.decides).length) } : { kind: r.evidence },
      sourceLabel: r.sourceLabel,
      sourceUrl: r.sourceUrl,
      sourceLinks: r.sourceLinks,
      // Die nationale Fundstelle als Text; eine Lagerzeile ohne Link zeigt
      // ihre Quelle ebenfalls als Text.
      sourceText: r.storage ? (r.sourceUrl ? undefined : r.sourceLabel) : r.law,
      // Lagerpruefungen bringen Ausloeser und offene Punkte in einem Text mit
      // (seit 03.12.2026 auch hier, Beta-QA 02.12.2026: 23 Zeilen vor dem
      // Signup, 22 danach). Alle anderen Zeilen nennen, was noch zu klaeren ist.
      clarify: r.storage ? undefined : cls.clarify || undefined,
      // Dieselben Bausteine wie an der Zeile der Gastansicht: was darauf
      // hindeutet, was fehlt, naechster Schritt.
      status: r.storage ? undefined : statusPartsOf(r, t),
      note: r.storage ? storageText(r) : undefined,
      rowKey: r.rowKey,
    };
  }));

  // Das PDF fuehrt dieselben Abschnitte, dieselbe Reihenfolge und dieselben
  // Zahlen wie die Ansicht, aus der es exportiert wird — und alle Zeilen,
  // gleich welche Abschnitte im Browser aufgeklappt sind (Beta-Feedback EPR A4).
  const exportPdf = async (tasks?: Record<string, ObligationStatus> | null, scope?: string) => {
    if (!stats) return;
    const openCount = clusterRows.filter((r) => r.evidence === 'open').length;
    await generateRiskMapPdf({
      profile: profile ?? null,
      scope,
      t,
      stats: isLoggedIn ? [
        { value: String(clusterRows.length), label: t('snapshot.kpiTotal') },
        { value: String(Number(stats[1].value) || 0), label: t('snapshot.kpiSoon') },
        { value: String(openCount), label: t('snapshot.kpiOpen') },
      ] : stats.map((s2, i) => ({ value: s2.value, label: statLabel(i, s2) })),
      statusHeading: tasks ? t('snapshot.col.status') : undefined,
      sections: pdfSections(tasks),
      // Die gewuenschte Unterstuetzung als eigener Abschnitt nach den Pflichten.
      support: await pdfSupportOf(searchData.query),
    });
  };

  // A1 · C2 (Canvas 09.10.2026, Figma 3634:2867 / 3634:2989): ueber den
  // Anbieter-Karten mit Konto. Begrenzt geht vor — dann sagt die Matrix, wo
  // es fehlt; sonst der Kopf im Singular oder Plural. Ohne Treffer nichts
  // (dort steht noProviderMatch bzw. partners.none).
  const shownProviders = marketUnavailable ? [] : anonProviders;
  const askedRecord = ((sessionId ? searchData.session?.answers : profile) as SearchProfile | null | undefined)?.freeText ?? null;
  const providerHead = !providersLive || shownProviders.length === 0 ? null
    : searchData.coverage && isLimitedCoverage(shownProviders.length, searchData.coverage) ? (
      <LimitedCoverageCard
        coverage={searchData.coverage}
        asGuest={!user}
        onReviewMatch={() => { setPartnerStart('profil'); setPartnerOpen(shownProviders[0]); }}
      />
    ) : <ProviderStateHead summary={matchSummary(shownProviders)} onClarify={clarifyNeed} shownMatches={topMatches(shownProviders).filter((p) => isConfirmedProvider(p.match_basis)).length} />;

  if (isLoggedIn) {
    const session = searchData.session;
    // Der Untertitel nennt nur, was wirklich bekannt ist: Markt und Bereiche.
    // Eine Versionsnummer stuende hier gern — die API fuehrt keine.
    // Der Kopf nennt, was GEPRUEFT wurde — nicht den Sitz. Bis 06.12.2026
    // stand bei einem US-Unternehmen mit geplantem Markt Deutschland nur
    // "US" (Beta-Befund EPR).
    const metaLine = riskMapScopeLine(searchData.assessment, session?.country ?? (sessionId ? '' : profile?.country) ?? '', session?.categories?.length ?? (sessionId ? 0 : profile?.categories?.length) ?? 0, t);
    return (
      <RowRoleContext.Provider value={rowRole}><SelectionBasisContext.Provider value={basis}><SessionSnapshot
        rows={snapshotRows}
        // H3 (01.10.2026): kein Markt geprueft → keine Anbieter-Karten mit
        // "Does not cover your market", sondern der abgenommene Zustand.
        // Hoechstens drei Karten, volle Treffer zuerst (Nutzer 23.10.2026,
        // lib/topMatches). Die Ueberschrift zaehlt weiter alle Treffer.
        providers={marketUnavailable ? [] : topMatches(anonProviders)}
        providersEmptyState={marketUnavailable ? <NoVerifiedProvider /> : noProviderMatch && noMatchGaps.length ? (
          <>
            <NoProviderMatchCard
              gaps={noMatchGaps}
              email={user?.email ?? null}
              status={coverageRequest.status}
              onRequest={(notify) => coverageRequest.send(notify)}
            />
            {outsideBlock(true)}
          </>
        ) : outsideBlock(true) ?? undefined}
        // K3 (01.10.2026): der ungepruefte Markt steht oben in der Spalte,
        // die Anbieter fuer die geprueften Maerkte bleiben darunter.
        providersTop={partial.length > 0 || providerHead ? (
          <>
            {partial.map((m) => (
              <NotCheckedCard
                key={m}
                market={m}
                email={user?.email ?? null}
                status={requestStatus[m] ?? 'idle'}
                onRequest={(notify) => sendRequest(m, notify)}
              />
            ))}
            {providerHead}
          </>
        ) : undefined}
        rowsBottom={addableAreas.length > 0 ? <AddAreas areas={addableAreas} onAdd={addArea} basis={basis} /> : undefined}
        rowsTop={areaInfo.length > 0 || supportAreas.length > 0 || askedRecord ? (
          <>
            <WhatYouAsked record={askedRecord} />
            {areaInfo.length > 0 && (
              <AreaInfoNeeded hints={areaInfo} mapKey={sessionId ?? 'guest'} onAnswer={answerQuestion} />
            )}
            {supportAreas.length > 0 && <RequestedSupport areas={supportAreas} onEdit={answerQuestion} />}
          </>
        ) : undefined}
        sessionId={sessionId}
        title={session?.label || t('snapshot.fallbackTitle')}
        meta={metaLine}
        kpis={stats ? {
          // Gezaehlt wird, was in der Liste steht — auch die Lagerpruefungen.
          // Vorher: 23 Zeilen sichtbar, 22 im Kopf (Beta-Befund EPR).
          total: snapshotRows.length,
          soon: Number(stats[1].value) || 0,
          open: snapshotRows.filter((r) => r.state.kind === 'answer').length,
          critical: snapshotRows.filter((r) => r.state.kind !== 'answer' && !r.inPlace && r.severity === 'critical').length,
          high: snapshotRows.filter((r) => r.state.kind !== 'answer' && !r.inPlace && r.severity === 'high').length,
          rest: snapshotRows.filter((r) => r.state.kind !== 'answer' && !r.inPlace && (r.severity === 'medium' || r.severity === 'low')).length,
        } : undefined}
        matchBasis={(p) => (p.match_basis ? <MatchBasis basis={p.match_basis} /> : null)}
        bookings={booked}
        onExportPdf={isLive ? (tasks) => { void exportPdf(tasks, metaLine); } : undefined}
        emptyState={stateNode || undefined}
        // Mit gespeicherter Sitzung oeffnet sich die Schublade; ohne (Fixture,
        // Gast-Profil) bleibt der Weg zum Erst-Wizard.
        onEditAnswers={() => (sessionId && session ? setAnswersOpen(true) : navigate(`/${locale}/wizard?refine=1`))}
        onProviderDetails={(ref) => { setPartnerStart('profil'); setPartnerOpen(anonProviders.find((p) => p.public_ref === ref) ?? null); }}
        onProviderBook={(ref) => { setPartnerStart('termin'); setPartnerOpen(anonProviders.find((p) => p.public_ref === ref) ?? null); }}
        providerPriorities={prioritiesCovered}
        savedRefs={savedRefs ?? undefined}
        saveFailed={saveFailed}
        onToggleSave={savedRefs ? toggleSave : undefined}
        partnerDrawer={
          <PartnerDrawer
            startAt={partnerStart}
            open={partnerOpen !== null}
            onClose={() => { setPartnerOpen(null); setPartnerStart('profil'); }}
            provider={partnerOpen}
            basisNode={partnerOpen?.match_basis ? <MatchBasis basis={partnerOpen.match_basis} /> : undefined}
            sessionId={sessionId}
            sessionMessage={session?.label ? t('schedule.messageFromRiskMap', { riskMap: session.label }) : undefined}
            sessionLabel={session?.label ?? null}
            requestScope={scopeProfile ? scopeOf(scopeProfile, 'checked') : null}
            booking={partnerOpen ? booked[partnerOpen.public_ref] ?? null : null}
            onBooked={(key, b) => setBooked((prev) => ({ ...prev, [key]: b }))}
          />
        }
        answersDrawer={sessionId && session ? (
          <AnswersDrawer
            open={answersOpen}
            onClose={() => { setAnswersOpen(false); setAnswerFocus(null); }}
            sessionId={sessionId}
            sessionLabel={session.label || t('snapshot.fallbackTitle')}
            focusStep={(answerFocus ?? bestQuestion.step) as StepKey | null}
            profile={{
              country: session.country ?? '',
              markets: session.markets ?? [],
              categories: (session.categories ?? []) as SearchProfile['categories'],
              ...(session.answers ?? {}),
            }}
            onSaved={() => setReloadKey((k) => k + 1)}
          />
        ) : null}
      /></SelectionBasisContext.Provider></RowRoleContext.Provider>
    );
  }

  return (
    // Unter md klebt "Diese Karte speichern" unten (Canvas T3 · U3, Figma
    // 3577:2831, abgenommen 04.10.2026); der Platz darunter haelt die
    // letzte Zeile der Seite frei.
    <div className={`min-h-screen bg-surface ${hasResult ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-0' : ''}`}>
      {/* Topbar */}
      <header className="sticky top-0 z-30 border-b border-stroke-subtle bg-surface/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] w-full max-w-container-3xl items-center justify-between px-4 md:px-8 lg:px-16">
          <div className="flex min-w-0 items-center gap-0.5 md:gap-4">
            {/* Unter md der Ausweg als Pfeil links vom Logo (U3): vorher gab
                es auf dem Handy gar keinen. Das Logo bleibt voll (T3). */}
            <Link
              to={`/${locale}`}
              aria-label={t('topbar.backHome')}
              data-testid="back-home-mobile"
              className="-ml-2.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-secondary transition-colors hover:text-fg-brand md:hidden"
            >
              <ArrowLeft size={20} />
            </Link>
            <Logo lockup="horizontal" href="/" className="h-[36px]" />
            {/* The guest map deliberately drops the site nav to stay focused, which
                left no visible way out — the logo was the only exit and nobody
                reads a logo as "back". This is that exit, spelled out. */}
            <span aria-hidden className="hidden h-5 w-px bg-stroke md:block" />
            <Link
              to={`/${locale}`}
              className="hidden items-center gap-1.5 whitespace-nowrap text-body-xs font-semibold text-fg-secondary transition-colors hover:text-fg-brand md:inline-flex"
            >
              <ArrowLeft size={14} /> {t('topbar.backHome')}
            </Link>
          </div>
          {/* Ohne Ergebnis gibt es keine Map, die ablaeuft oder gespeichert
              werden koennte — Badge und Knopf behaupteten sonst eine. Auf
              390 px ueberdeckte der Knopf das Logo (DE 27 px, TR 18, ES 9),
              zwischen 640 und ~900 px brach "Zurueck zum Start" in den
              Badge. Darum: Knopf unter md unten, Badge erst ab lg, darunter
              steht der Hinweis im Seitenkopf. */}
          {hasResult && (
            <div className="hidden items-center gap-4 md:flex">
              <span className="hidden items-center gap-2 text-body-2xs font-semibold uppercase tracking-[0.1em] text-fg-tertiary lg:inline-flex">
                <Lock size={13} /> {t('topbar.guestBadge')}
              </span>
              <Button
                variant="primary"
                size="md"
                shape="soft"
                type="button"
                onClick={() => setSaveOpen(true)}
                // Ohne Farbueberschreibung: die Primaer-Flaeche ist seit 2026-09-20
                // Petrol, dunkle Schrift darauf verfehlte den Kontrast (Figma C3: weiss).
                className="transition-transform duration-200 hover:-translate-y-0.5"
              >
                {t('topbar.saveMap')} <ArrowRight size={15} />
              </Button>
            </div>
          )}
        </div>
      </header>

      {/* ─── Leere Zustaende (A3 · B3 · C3, Figma 3390:14594) ──────────────
          Laedt, gescheitert oder nichts gefunden: der Zustand ist die Seite.
          Keine Kennzahlen, keine Anbieter, kein Schluss-Band — "0 obligations
          identified" oder Partner-Karten unter "No immediate requirements"
          wuerden einen Bedarf anbieten, den wir nicht festgestellt haben. */}
      {!isLive && delayed && (
        <main className="mx-auto flex w-full max-w-container-3xl flex-col items-center px-4 pb-20 pt-12 md:px-8 lg:px-16">
          <RiskMapDelayedCard
            markets={scopeProfile ? scopeOf(scopeProfile, 'requested').markets : []}
            areas={requestAreas}
            onTryAgain={() => setReloadKey((k) => k + 1)}
            onReturn={() => navigate(`/${locale}/wizard`)}
          />
        </main>
      )}
      {!isLive && stateKey && !delayed && (
        <main className="mx-auto flex w-full max-w-container-3xl flex-col items-center gap-8 px-4 pb-20 pt-16 md:px-8 lg:px-16">
          <RiskMapStateHero
            heading={t(`common:states.${stateKey}.heading`)}
            // G2 (01.10.2026): Gaeste haben keine Update-Wahl — ihr Satz
            // sagt nur, was fuer sie gilt. Eingeloggt bleibt der abgenommene.
            message={t(marketUnavailable ? 'common:states.marketRequest.guestMessage' : `common:states.${stateKey}.message`)}
          >
            {pageState === 'loading' && <IndeterminateProgress />}
            {/* D3: der Weg zur Marktwahl steht unter dem Satz; nach der
                Anfrage wandert er in die Bestaetigung (E3). */}
            {marketUnavailable && !allRequested && <ExploreOtherMarkets onClick={exploreOtherMarkets} />}
            {pageState === 'none' && <GuestExpiryNote />}
            {pageState === 'failed' && (
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Button size="lg" onClick={() => setReloadKey((k) => k + 1)}>
                  {t('common:states.actions.tryAgain')}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => navigate(`/${locale}/contact`)}
                  className="border-stroke-brand bg-surface text-fg-brand hover:bg-brand-light dark:border-stroke-brand dark:text-fg-brand"
                >
                  {t('common:states.actions.contactSupport')}
                </Button>
              </div>
            )}
          </RiskMapStateHero>
          {pageState === 'loading' && <RiskMapTableSkeleton />}
          {/* Umfang nur mit Profil: gescheitert nennt die Anfrage, nichts
              gefunden nennt, was die Engine tatsaechlich geprueft hat. */}
          {marketUnavailable && (allRequested ? (
            <MarketRequestSent markets={unavailable} onExplore={exploreOtherMarkets} />
          ) : (
            <MarketRequestList
              label={t('common:states.scope.triedToAssess')}
              markets={unavailable}
              areas={requestAreas}
              status={requestStatus}
              onRequest={(m) => sendRequest(m)}
            />
          ))}
          {profile && pageState !== 'loading' && !marketUnavailable && (
            <RiskMapScopePanel
              label={t(`common:states.scope.${pageState === 'failed' ? 'triedToAssess' : 'checked'}`)}
              {...scopeOf(profile, pageState === 'failed' ? 'requested' : 'checked')}
            >
              {/* J1: was angefragt, aber nicht geprueft wurde. */}
              {partial.length > 0 && partial.map((m) => (
                <NotCheckedRow key={m} market={m} status={requestStatus[m] ?? 'idle'} onRequest={() => sendRequest(m)} />
              ))}
            </RiskMapScopePanel>
          )}
          {pageState === 'failed' && <TechnicalDetails reference={referenceOf(searchError)} />}
        </main>
      )}

      {isLive && (
      <main className="mx-auto w-full max-w-container-3xl px-4 pb-20 md:px-8 lg:px-16">
        {/* Header */}
        <div className="mx-auto mt-14 max-w-3xl text-center">
          <span className="text-body-2xs font-semibold uppercase tracking-[0.16em] text-fg-brand">{t('header.eyebrow')}</span>
          {/* 3C: die Ueberschrift sagt nur, was die Antworten tragen. */}
          <h1 className="mt-3 font-title text-[2.75rem] leading-[1.05] tracking-tight text-fg sm:text-[3.25rem]">
            {evidenceCounts.confirmed > 0
              ? [t('header.titleConfirmed', { count: evidenceCounts.confirmed }),
                 evidenceCounts.likely + evidenceCounts.open > 0 ? t('header.titleMore', { count: evidenceCounts.likely + evidenceCounts.open }) : null]
                  .filter(Boolean).join(' ')
              : t('header.titleNoneConfirmed')}
          </h1>
          {/* Nur mit Profil. Der fruehere Standard-Untertitel beschrieb ein
              erfundenes Unternehmen ("Germany · United Kingdom · Netherlands.
              D2C e-commerce, €2M—€5M revenue") — fuer jeden, der ohne Profil
              ankam, als waere es seines. */}
          {profile?.country && (
            <p className="mt-4 text-body-md leading-relaxed text-fg-secondary">
              {/* `count`, nicht `total`: nur so waehlt i18next die Einzahl
                  ("1 Bereich im Fokus" statt "1 Bereiche"). */}
              {extraAreas > 0
                ? t('header.subtitleChosen', { count: profile.categories?.length ?? 0, extra: extraAreas })
                : t('header.subtitleProfile', { count: profile.categories?.length ?? 0 })}
            </p>
          )}
          {/* Heute und geplant getrennt, so wie gefragt (Handover v1.1). Ein
              geplantes Land ersetzt kein heutiges und umgekehrt. */}
          {phaseLine && (
            <p className="mt-1 text-body-md leading-relaxed text-fg-secondary" data-testid="market-phases">{phaseLine}</p>
          )}
          {scopeLines.check && (
            <p className="mt-1 text-body-md leading-relaxed text-fg-secondary" data-testid="check-scope">{scopeLines.check}</p>
          )}
          {rows.length > 0 && evidenceCounts.likely + evidenceCounts.open > 0 && (
            <p className="mt-1 text-body-md leading-relaxed text-fg-secondary">
              {evidenceCounts.likely && evidenceCounts.open
                ? t('header.evidenceCounts', { likely: evidenceCounts.likely, open: evidenceCounts.open })
                : evidenceCounts.likely
                  ? t('header.evidenceOnlyLikely', { count: evidenceCounts.likely })
                  : t('header.evidenceOnlyOpen', { count: evidenceCounts.open })}
            </p>
          )}
          <GuestExpiryNote />
        </div>

        {/* Stat strip — nur, wenn die Engine geantwortet hat */}
        {stats && (
          <div className="mx-auto mt-10 flex max-w-4xl flex-wrap items-center justify-between gap-y-4 rounded-xl border border-stroke-subtle bg-surface px-8 py-6 shadow-[0_18px_44px_-32px_rgba(2,22,17,0.3)]">
            {/* F1: die Gesamtzahl steht nicht mehr hier — die Ueberschrift
                nennt, was feststeht, und die Cards zaehlen je Stufe. */}
            {stats.map((s, i) => i === 0 ? null : (
              <div key={s.label} className="flex items-center">
                {i > 1 && <span className="mr-8 hidden h-8 w-px bg-stroke-subtle sm:block" />}
                <span className="text-[1.5rem] font-bold text-fg">
                  {s.days != null ? t('days', { count: s.days }) : s.value || t('ongoing')}
                </span>
                <span className="ml-2 text-body-sm text-fg-secondary">{statLabel(i, s)}</span>
              </div>
            ))}
          </div>
        )}

        {/* I1: ungepruefte Maerkte zwischen Kennzahlen und Tabelle — die
            Pflichten darunter gelten nur fuer die geprueften. */}
        {partial.length > 0 && (
          <div className="mt-10 flex flex-col gap-3">
            {partial.map((m) => (
              <PartialMarketNotice key={m} market={m} status={requestStatus[m] ?? 'idle'} onRequest={() => sendRequest(m)} />
            ))}
          </div>
        )}

        {/* 5A (Canvas-Wahl 28.11.2026, Figma 4416:7109) ersetzt 5B: der
            abgenommene Zustand "More information needed" je Bereich, nur wo
            eine Frage des heutigen Wizards dort etwas klaert. Der Knopf
            oeffnet genau diese Frage. */}
        {/* "What you asked" (Fachpruefung, 18.12.2026): Frage und erste
            Orientierung, getrennt von den Ergebnissen darunter. */}
        {askedRecord && (
          <div className="mt-10">
            <WhatYouAsked record={askedRecord} />
          </div>
        )}
        {areaInfo.length > 0 && (
          <div className="mt-10">
            <AreaInfoNeeded
              hints={areaInfo}
              mapKey={sessionId ?? 'guest'}
              onAnswer={answerQuestion}
            />
          </div>
        )}
        {supportAreas.length > 0 && (
          <div className={areaInfo.length > 0 ? 'mt-3' : 'mt-10'}>
            <RequestedSupport areas={supportAreas} onEdit={answerQuestion} />
          </div>
        )}

        {/* 4A · 1C · 2B (Canvas 23.10.2026, Figma 3881:6782): die Pflichten
            nach Beleg in drei auf- und zuklappbaren Cards. Die Stufe steht im
            Kartenkopf, nicht mehr als Spalte. */}
        <div className={`${partial.length > 0 || areaInfo.length > 0 || supportAreas.length > 0 ? 'mt-5' : 'mt-12'}`}>
          {/* Lagerorte stehen am Ergebnis, nicht nur im Kopf (Folgeauftrag Lagerung). */}
          <StorageLocations storage={searchData.assessment?.storage} />
          <RowAnswersContext.Provider value={{ inputs: (searchData.query?.details?.ruleInputs ?? {}) as Record<string, string>, save: saveRowAnswer, firstRowFor: firstRowsFor(clusterRows) }}>
            <RouteQuestions route={searchData.assessment?.vat?.route} />
            <RowRoleContext.Provider value={rowRole}><SelectionBasisContext.Provider value={basis}><ObligationClusters rows={clusterRows} /></SelectionBasisContext.Provider></RowRoleContext.Provider>
          </RowAnswersContext.Provider>
          {addableAreas.length > 0 && <div className="mt-4"><AddAreas areas={addableAreas} onAdd={addArea} basis={basis} /></div>}
          {/* Am Ende der Risk Map: das bestehende Geschaeft ist ein Angebot, keine
              stille Zugabe. Erst nach dem Klick kommt seine Pruefung dazu. */}
          {!reviewExisting && (searchData.assessment?.existing_not_assessed?.length ?? 0) > 0 && (
            <div data-testid="existing-business-offer" className="mt-4 flex flex-col gap-3 rounded-lg border border-stroke-subtle bg-surface-primary px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-body-md font-semibold text-fg">{t('existingBusiness.title')}</p>
                <p className="mt-0.5 text-body-sm text-fg-secondary">
                  {t('existingBusiness.text', { countries: (searchData.assessment?.existing_not_assessed ?? []).join(', ') })}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setReviewExisting(true)}>{t('existingBusiness.action')}</Button>
            </div>
          )}
        </div>

        {/* Partners matched — echte Treffer der Engine, sonst nichts.
            Die Karten bleiben gesperrt (Identitaet erst nach Registrierung),
            aber Anzahl und Match-Prozent sind die tatsaechlichen. Bei null
            Treffern gibt es keine Karten und keinen CTA: eine Registrierung,
            hinter der nichts wartet, ist kein Angebot (Checklist v1.0: "Zero,
            one, limited, and multiple match results use the correct singular
            or plural copy"). Solange die Engine noch nicht geantwortet hat,
            bleibt der Abschnitt leer statt etwas zu behaupten. */}
        {providersLive && (
          <div className="mt-16">
            {anonProviders.length === 0 ? (
              noMatchGaps.length ? (
                // P1 (Figma 3693:4040): abgenommener Zustand statt "No provider
                // covers this area yet."
                <div className="flex flex-col gap-8">
                  <NoProviderMatchGuest gaps={noMatchGaps} status={coverageRequest.status} onRequest={() => coverageRequest.send(false)} />
                  {/* F2 (Figma 3894:3): Anbieter ohne Passung, anfangs zu. */}
                  {outsideBlock(false)}
                </div>
              ) : (
                <div className="flex flex-col gap-8">
                  <p className="text-body-sm text-fg-secondary">{t('partners.none')}</p>
                  {outsideBlock(false)}
                </div>
              )
            ) : anonProviders.length === 1 && ['confirmed', 'legacy'].includes(matchSummary(anonProviders).state) ? (
              // B3 (Canvas 09.10.2026, Figma 3634:2931): ein Treffer im
              // Singular, die Fakten offen, Name und Kontakt nicht.
              <div className="flex flex-col gap-5">
                <OneMatchGuest
                  provider={anonProviders[0]}
                  requestedMarkets={searchData.coverage?.markets ?? (scopeProfile ? scopeOf(scopeProfile, 'checked').markets : [])}
                  onReview={() => setSaveOpen(true)}
                />
                {guestLimited && searchData.coverage && (
                  <div className="lg:max-w-[360px] lg:self-end">
                    <LimitedCoverageCard coverage={searchData.coverage} asGuest onReviewMatch={() => setSaveOpen(true)} />
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  {/* A1 fuer Gaeste: der abgenommene Kopf ueber den gesperrten
                      Karten. Gezaehlt werden nur bestaetigte Treffer (Beta-Befund
                      12.12.2026). Der Knopf rechts bleibt "… with a free account". */}
                  <ProviderStateHead summary={matchSummary(anonProviders)} variant="guest" onClarify={clarifyNeed} />
                  <button
                    type="button"
                    onClick={() => setSaveOpen(true)}
                    className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-fg-brand transition-colors hover:text-brand"
                  >
                    <Lock size={14} /> {t(['confirmed', 'legacy'].includes(matchSummary(anonProviders).state) ? 'partners.unlockCta' : 'partners.unlockCtaArea')} <ArrowRight size={14} />
                  </button>
                </div>

                {/* S1 (Figma 3693:4204): begrenzte Abdeckung auch fuer Gaeste —
                    dieselbe Matrix-Karte wie mit Konto (C2), neben den Teasern. */}
                <div className={guestLimited ? 'mt-6 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]' : 'mt-6'}>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                  {topMatches(anonProviders).map((p) => (
                    <div
                      key={p.public_ref}
                      data-testid="teaser-card"
                      className="flex flex-col items-center gap-4 rounded-xl border border-stroke-subtle bg-surface-secondary px-6 py-8"
                    >
                      <Lock size={22} className="text-fg-tertiary" />
                      <div className="w-full space-y-2">
                        <div className="mx-auto h-2.5 w-3/4 rounded-full bg-neutral-200" />
                        <div className="mx-auto h-2.5 w-1/2 rounded-full bg-neutral-200" />
                      </div>
                      {coverageLine(p.match_basis, t) && (
                        <span className="text-center text-body-xs font-bold text-fg-brand">{coverageLine(p.match_basis, t)}</span>
                      )}
                    </div>
                  ))}
                </div>
                {guestLimited && searchData.coverage && (
                  <LimitedCoverageCard coverage={searchData.coverage} asGuest onReviewMatch={() => setSaveOpen(true)} />
                )}
                </div>
                {/* Beta-Feedback 2026-12-11: die Zeile darueber nennt alle Treffer,
                    der Teaser zeigt drei. Die Differenz steht da, statt zu fehlen. */}
                {anonProviders.length > 3 && (
                  <p data-testid="teaser-shown" className="mt-3 text-body-xs text-fg-secondary">
                    {t('partners.shown', { shown: 3, count: anonProviders.length })}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </main>
      )}

      {/* Save CTA band — nur mit Pflichten (s. o.) */}
      {isLive && (
        <section className="border-t border-stroke-subtle bg-surface-secondary py-16">
          <div className="mx-auto max-w-2xl px-4 text-center">
            <ShieldCheck size={26} className="mx-auto text-fg-brand" />
            <h2 className="mt-4 font-title text-[2rem] leading-tight tracking-tight text-fg">
              {t('cta.title')}
            </h2>
            <p className="mx-auto mt-3 max-w-md text-body-md leading-relaxed text-fg-secondary">
              {t('cta.body')}
            </p>
            <Button
              variant="primary"
              size="xl"
              shape="soft"
              type="button"
              // wrap (A11y-Audit 23.10.2026, Reflow 320 px): "Kostenloses Konto
              // erstellen" in xl lief 12 px ueber den Rand.
              wrap
              onClick={() => setSaveOpen(true)}
              className="mt-8 shadow-[0_18px_34px_-14px_rgba(0,77,64,0.55)] transition-transform duration-200 hover:-translate-y-0.5"
            >
              {t('cta.button')} <ArrowRight size={17} />
            </Button>
          </div>
        </section>
      )}

      {/* T3: unter md die Speichern-Leiste unten, volle Breite. Ohne den
          Ablauf-Hinweis daneben — der steht im Seitenkopf, damit aus der
          Information kein Druck am Knopf wird (DNA). */}
      {hasResult && (
        <div
          data-testid="save-bar-mobile"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-stroke-subtle bg-surface/95 px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_30px_-20px_rgba(2,22,17,0.25)] backdrop-blur-xl md:hidden"
        >
          <Button variant="primary" size="lg" shape="soft" type="button" onClick={() => setSaveOpen(true)} className="w-full">
            {t('topbar.saveMap')} <ArrowRight size={15} />
          </Button>
        </div>
      )}
      <FreeAccountDrawer open={saveOpen} onClose={() => setSaveOpen(false)} />
    </div>
  );
}

/** Die Bussgeldzeile einer Pflicht auf der Risikokarte.
 *
 *  Bevorzugt die BELEGTE Obergrenze; der redaktionelle Satz ist nur noch der
 *  Rueckfall. Vorher waren es zwei unabhaengige Quellen zur selben Pflicht,
 *  und sie liefen auseinander, ohne dass es jemandem auffiel — bei der
 *  franzoesischen AGEC-Busse stand hier "up to EUR 30,000 per year", waehrend
 *  die belegte Obergrenze 7.500 EUR je Einheit ohne Deckel lautet.
 *
 *  Die Markenregel bleibt gewahrt: kein Geld in den Kopfzahlen, keine neue
 *  Stelle fuer Betraege. Es ist dieselbe Zeile wie bisher, nur belegt. */
function bussgeldZeile(
  l: { penalty?: string | null; penalty_key?: string | null; penalty_ceiling?: PenaltyCeiling | null },
  t: TFunction<['results', 'common']>,
  locale: string,
): string | null {
  const c = l.penalty_ceiling;
  if (!c) return l.penalty ? t('detail.penalty', { value: penaltyText(t, l.penalty_key, l.penalty) }) : null;

  const d = describeCeiling(c, locale);
  const wert =
    d.form === 'amount'
      ? d.amount
      : d.form === 'perUnit'
        ? t('common:compliance.area.ceiling.perUnit', {
            amount: d.amount,
            per: t(`common:compliance.area.ceiling.perKey.${d.per}`, { defaultValue: d.per }),
          })
        : d.form === 'proportional'
          ? t('common:compliance.area.ceiling.proportional', {
              percent: d.percent,
              of: t(`common:compliance.area.ceiling.ofKey.${d.of}`, { defaultValue: d.of }),
            })
          : d.form === 'turnover'
            ? d.orAmount
              ? t('common:compliance.area.ceiling.turnoverOr', { amount: d.orAmount, percent: d.percent })
              : t('common:compliance.area.ceiling.turnover', { percent: d.percent })
            : d.form === 'subnational'
              ? t('common:compliance.area.ceiling.subnational', {
                  level: t(`common:compliance.area.ceiling.levelKey.${d.level}`, { defaultValue: d.level }),
                })
              : d.form === 'delegated'
                ? t('common:compliance.area.ceiling.delegated')
                : d.form === 'none'
                  ? t('common:compliance.area.ceiling.none')
                  : t('common:compliance.area.ceiling.unlimited');
  return t('detail.penalty', { value: wert });
}
