import { isConfirmedProvider } from '../../lib/matchSummary';
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useRequestContext } from '../../lib/requestContext';
import { DOMAIN_BY_SLUG } from '../../lib/domains';
import { qAnswerLabel, qAnswerText } from '../home/wizardDomainCards';
import { Check, Bookmark, BookmarkCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { usePriceText } from '../results/ProviderStates';
import type { AnonProvider, RankBasis as RankBasisData } from '../../api/search';
import { PRIORITY_LEVELS, type Priority } from '../../lib/priority';

// ─── Partner-Karte des Arbeitsbereichs ───────────────────────────────────────
// EINE Darstellung fuer Anbieter im Arbeitsbereich (Nutzer-Vorgabe
// 2026-09-13): Sitzungsseite (Canvas G9, gestapelt in der rechten Spalte)
// und Bereichsseite (5D) zeigen dieselbe Karte.
//
// Phase 3 (Canvas-Wahl 2026-09-27, ADR-0004):
//   1A  Monogramm-Kachel mit dem Buchstaben links, Titel „Verified Provider B"
//       und Beschreibung (Bereiche · Region) daneben, Match-Kasten rechts.
//       Der Buchstabe ist die Position in der Antwortliste — der Nutzer redet
//       ueber „B", nicht ueber „die mit 87". Nichts davon schreibt der Anbieter.
//   2B  Eine Hakenliste, zwei Gruppen: „Passt zu Ihrer Anfrage" (Fit, die
//       Prozentzahl) und „Geprueft und gemessen" (warum B ueber C steht).
//       Fakten, keine Gewichte.
//   4B  Hinter einer Buchung traegt die Karte den KLARNAMEN und darunter die
//       Herkunft: „war Verified Provider B" — wer gebucht hat, soll in seiner
//       Liste nicht weiter ein Pseudonym suchen (Nutzer 2026-09-15), aber
//       wiedererkennen, wen er gebucht hat.
//
// Die Verified-Pille entfaellt auf der Karte: sie steckt im Titel, und wer in
// der Liste steht, ist verifiziert — sonst stuende er nicht drin. Der goldene
// Den Match-Kasten gibt es seit 10.12.2026 nicht mehr; `top` bleibt als Prop der Aufrufer, wirkt aber nicht.

const CARD = 'rounded-xl border border-stroke-subtle bg-surface shadow-[0_1px_2px_rgba(11,21,18,0.04),0_8px_24px_-18px_rgba(11,21,18,0.12)]';

/** Buchstaben-Kachel (Canvas 1A). Serif, Petrol-Rand — nimmt den Platz ein,
 *  an dem sonst ein Logo stuende. Compass-Uptake-Kandidat „Monogram". */
export function Monogram({ letter, size = 40, className = '' }: { letter: string; size?: 18 | 22 | 24 | 40 | 48; className?: string }) {
  const font = size >= 40 ? 'text-[18px]' : size >= 24 ? 'text-[12px]' : 'text-[10px]';
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-[10px] border-[1.5px] border-brand/60 bg-surface font-copy font-semibold text-fg-brand ${font} ${className}`}
      style={{ width: size, height: size, borderRadius: size <= 24 ? 6 : 10 }}
    >
      {letter}
    </span>
  );
}

export function PartnerCard({ provider: p, basis, rankBasis, onDetails, onBook, priorities, saved, onToggleSave, saveFailed, booking, className = '' }: {
  provider: AnonProvider;
  /** Bester Match: goldener Match-Kasten. */
  top?: boolean;
  /** Woraus die Match-Zahl besteht — meist <MatchBasis basis={p.match_basis} />. */
  basis?: ReactNode;
  /** Warum der Anbieter an dieser Stelle steht — meist <RankBasis basis={p.rank_basis} />.
   *  Fehlt er, rendert die Karte ihn selbst aus `p.rank_basis`. */
  rankBasis?: ReactNode;
  onDetails: () => void;
  /** Handover 1.0 §5 "Book a Consultation": oeffnet die Schublade direkt im
   *  Termin-Schritt. Ohne ihn bleibt "View details" der einzige Knopf. */
  onBook?: () => void;
  /** Handover 1.0 §5 "Relevant priorities covered": wie viele Pflichten der
   *  Risk Map je Stufe in Bereichen liegen, die der Anbieter abdeckt. Der
   *  Aufrufer kennt die Pflichten, die Karte nicht. */
  priorities?: Partial<Record<Priority, number>>;
  /** Handover 1.0 §5 "Add to Selection": in der Merkliste? Ohne onToggleSave
   *  kein Knopf (Gast, Fixture). */
  saved?: boolean;
  onToggleSave?: () => void;
  /** Der letzte Versuch, die Merkliste zu aendern, ist gescheitert;
   *  'full': die Merkliste ist voll, ein neuer Versuch hilft nicht. */
  saveFailed?: boolean | 'full';
  /** Gibt es einen Termin bei diesem Anbieter, traegt die Karte seinen
   *  KLARNAMEN statt des Titels (Stufe 3, spec §5) — und darunter die
   *  Herkunft „war Verified Provider B". */
  booking?: { name: string | null; slotStart: string } | null;
  className?: string;
}) {
  const { t, i18n } = useTranslation('results');
  const { beschreibung, markt } = useRequestContext();
  const locale = i18n.resolvedLanguage || 'en';
  const when = booking
    ? new Date(booking.slotStart).toLocaleString(locale, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : null;
  const rank = rankBasis ?? (p.rank_basis ? <RankBasis basis={p.rank_basis} /> : null);
  const priceText = usePriceText();
  // Handover 1.0 §5: die Felder der anonymen Karte. Jede Zeile nur mit Daten —
  // eine leere Zeile oder eine erfundene Zahl waere schlechter als keine.
  const specs = (p.specializations ?? []).slice(0, 3);
  // Ländernamen ueber Intl wie die Beschreibung — die Sprachdateien fuehren nur
  // die Engine-Maerkte, ein Anbieter deckt auch andere ab (PT, AT …).
  const markets = (p.markets_covered ?? []).map(markt);
  const prio = PRIORITY_LEVELS
    .filter((k) => (priorities?.[k] ?? 0) > 0)
    .map((k) => `${priorities![k]} ${t(`priority.${k}`)}`);
  const days = p.timeline_days
    ? p.timeline_days.min === p.timeline_days.max
      ? t('card.days', { count: p.timeline_days.min })
      : t('card.daysRange', { min: p.timeline_days.min, max: p.timeline_days.max })
    : null;
  return (
    <div className={`${CARD} flex flex-col p-4 ${className}`}>
      <div className="flex items-center gap-2.5">
        <Monogram letter={p.letter} />
        <div className="min-w-0 flex-1">
          {/* Klarnamen sind laenger als Titel und muessen in einer schmalen
              Spalte umbrechen duerfen, statt aus der Karte zu laufen. */}
          <p className="break-words text-body-xs font-bold leading-snug text-fg">
            {booking?.name ?? p.title}
          </p>
          {booking ? (
            <OriginLine letter={p.letter} title={p.title} />
          ) : (
            <p className="text-[10.5px] leading-snug text-fg-secondary">{beschreibung({ areaCodes: p.area_codes, region: p.descriptor_region, fallback: p.descriptor })}</p>
          )}
          {/* Option nur fuer den Bereich, klar getrennt von Treffern
              (Befund der Fachpruefung, 18.12.2026). */}
          {p.match_basis?.items && !isConfirmedProvider(p.match_basis) && (
            <p className="mt-0.5 text-[10.5px] font-semibold leading-snug text-fg-tertiary" data-testid="option-label">{t('partners.optionLabel')}</p>
          )}
          {p.test_label && (
            <p className="mt-0.5 text-[10.5px] font-semibold leading-snug text-fg-secondary" data-testid="test-profile">{t('partners.testProfile', { name: p.test_label })}</p>
          )}
        </div>
      </div>
      {booking && (
        <p className="mt-2.5 text-[10.5px] font-bold text-fg-brand">{t('snapshot.bookedOn', { when })}</p>
      )}
      <p className={(booking ? 'mt-0.5 ' : 'mt-2.5 ') + 'text-[10.5px] text-fg-tertiary'}>
        {[p.active_since ? t('snapshot.activeSince', { year: p.active_since }) : null,
          p.avg_response_hours != null ? t('snapshot.responseTime', { hours: p.avg_response_hours }) : null,
          t(`snapshot.billing.${p.billing_model}`)].filter(Boolean).join(' · ')}
      </p>
      {specs.length > 0 && (
        <ul aria-label={t('matchStates.factExpertise')} className="mt-2 flex flex-wrap gap-1">
          {specs.map((s) => (
            <li key={s} className="rounded-full bg-surface-secondary px-2 py-[2px] text-[10px] font-semibold text-fg-secondary">{s}</li>
          ))}
        </ul>
      )}
      <dl className="mt-2 flex flex-col gap-0.5 text-[10.5px]">
        {markets.length > 0 && <CardFact label={t('card.markets')}>{markets.join(' · ')}</CardFact>}
        {prio.length > 0 && <CardFact label={t('card.priorities')}>{prio.join(' · ')}</CardFact>}
        {/* Die Preisspanne (EN-Launch Schritt 2): der abgenommene Satz ueber den
            Karten nennt "expected price range" — ohne sie waere er hier unwahr.
            Kein Preis: "Pricing on request.", keine erfundene Zahl. */}
        <CardFact label={t('matchStates.factPrice')}>{priceText(p.price_range)}</CardFact>
        {/* Die Dauer der Leistung beim Anbieter, nicht die Bearbeitungszeit
            einer Behoerde (Handover 1.0 §9). */}
        {days && <CardFact label={t('card.timeline')}>{days}</CardFact>}
        {(p.completed_count ?? 0) > 0 && <CardFact label={t('card.completed')}>{p.completed_count}</CardFact>}
      </dl>
      {/* Die Zahl allein waere eine Behauptung — hier steht, woraus sie
          besteht (DNA-Addendum V2 P1), und darunter, warum der Anbieter an
          dieser Stelle steht (Canvas 2B). */}
      {(basis || rank) && (
        <div className="mt-3 flex flex-col gap-3 border-t border-stroke-subtle pt-3">
          {basis && <Group title={t('matchBasis.groupFit')}>{basis}</Group>}
          {rank && <Group title={t('rankBasis.group')}>{rank}</Group>}
        </div>
      )}
      {/* Der einzige gefuellte Knopf: der Weg zum einzelnen Anbieter. Mit
          onBook (Handover 1.0 §5) ist das die Buchung, die Details stehen
          als Textlink darunter. */}
      <div className="mt-auto flex flex-col items-center gap-2 pt-5">
        {!booking && onBook ? (
          <>
            <Button variant="primary" className="w-full" onClick={onBook}>
              {t('card.book')}
            </Button>
            {onToggleSave && (
              <Button
                variant="outline"
                className="w-full"
                aria-pressed={!!saved}
                onClick={onToggleSave}
              >
                {saved ? <BookmarkCheck size={15} aria-hidden /> : <Bookmark size={15} aria-hidden />}
                {saved ? t('card.inSelection') : t('card.addToSelection')}
              </Button>
            )}
            {saveFailed && <p role="alert" className="text-center text-[10.5px] text-fg-error">{t(saveFailed === 'full' ? 'card.saveFull' : 'card.saveFailed')}</p>}
            <button
              type="button"
              onClick={onDetails}
              className="text-body-3xs font-semibold text-fg-brand underline underline-offset-2 hover:text-brand"
            >
              {t('snapshot.providerDetails')}
            </button>
          </>
        ) : (
          <Button variant={booking ? 'secondary' : 'primary'} className="w-full" onClick={onDetails}>
            {booking ? t('snapshot.providerBooked') : t('snapshot.providerDetails')}
          </Button>
        )}
      </div>
    </div>
  );
}

function CardFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-1">
      <dt className="shrink-0 text-fg-tertiary">{label}:</dt>
      <dd className="min-w-0 text-fg-secondary">{children}</dd>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-fg-tertiary">{title}</p>
      {children}
    </div>
  );
}

/** Herkunftszeile nach der Offenlegung (Canvas 4B): kleine Kachel, der
 *  fruehere Titel durchgestrichen. Ohne Buchstaben — die API kennt ihn nach
 *  der Buchung nicht mehr — steht nur „war Verified Provider". */
export function OriginLine({ letter, title, session, className = '' }: { letter?: string | null; title?: string | null; session?: string | null; className?: string }) {
  const { t } = useTranslation('results');
  const label = title || t('snapshot.verifiedPartner');
  return (
    <p className={`mt-0.5 flex items-center gap-1.5 text-[10.5px] text-fg-tertiary ${className}`}>
      {letter && <Monogram letter={letter} size={18} />}
      <span>
        {session ? t('reveal.wasInRiskMap', { title: label, riskMap: session }) : t('reveal.was', { title: label })}
      </span>
    </p>
  );
}

const Row = ({ hit, partial = false, open = false, children, value }: { hit: boolean; partial?: boolean; open?: boolean; children: ReactNode; value?: ReactNode }) => (
  <li className="flex items-baseline gap-2">
    {open
      // Fuer den Bereich freigegeben, Leistung nicht einzeln bestaetigt.
      ? <span aria-hidden data-state="unconfirmed" className="inline-block h-[9px] w-[9px] shrink-0 translate-y-[1px] rounded-full border border-current text-fg-secondary" />
      : partial
      // Teilabdeckung: halb gefuellter Punkt. Gezeichnet statt als Zeichen —
      // die Schrift fuehrt keinen Halbkreis und schnitt ihn ab.
      ? <span aria-hidden data-state="partial" className="inline-block h-[9px] w-[9px] shrink-0 translate-y-[1px] rounded-full border border-current text-fg-secondary" style={{ background: 'linear-gradient(90deg, currentColor 50%, transparent 50%)' }} />
      : <span aria-hidden className={hit ? 'text-fg-brand' : 'text-fg-tertiary'}>{hit ? '✓' : '–'}</span>}
    <span className={'min-w-0 flex-1 ' + (hit ? 'text-fg-secondary' : 'text-fg-tertiary')}>{children}</span>
    {value !== undefined && <span className="shrink-0 font-semibold tabular-nums text-fg">{value}</span>}
  </li>
);

/** Woraus der Match besteht: Markt abgedeckt oder nicht, dann je angefragtem
 *  Bereich ein Haken oder Strich. Nur der Aufrufer weiss, was der Nutzer
 *  angefragt hat — deshalb kommt `basis` von aussen. */
/**
 * Bestaetigte Abdeckung als Satz: "1 von 2 Leistungen bestaetigt".
 *
 * Seit 10.12.2026 steht auf keiner Flaeche mehr der Prozentwert der Suche.
 * Er mischt Marktabdeckung (60 %) und bestaetigten Anteil (40 %) und las sich
 * als "bestaetigter Anteil" — ein Anbieter ohne Freigabe der angefragten
 * Leistung stand so bei 60 (Befund der Fachpruefung). Der Wert sortiert
 * weiter die Liste; gezeigt wird nur, was bestaetigt ist.
 *
 * Gezaehlt werden alle genannten Leistungen, auch die ohne Leistungscode.
 * Bestaetigt ist eine Leistung nur mit Freigabe in jedem angefragten Markt —
 * eine Bereichsfreigabe zaehlt nicht. Ohne genannte Leistung: null.
 */
export function coverageLine(basis: AnonProvider['match_basis'] | null | undefined, t: TFunction): string | null {
  if (!basis?.items) return null;
  const requested = basis.markets_requested ?? [];
  const services = basis.items.filter((i) => i.kind === 'service');
  const total = services.length + (basis.unverified?.length ?? 0);
  if (total === 0) return null;
  const done = (i: (typeof services)[number]) => (i.routes ? i.routes.filter((r) => r.confirmed).length : i.markets.length);
  const want = (i: (typeof services)[number]) => (i.routes ? i.routes.length : (i.asked ?? requested).length);
  const n = services.filter((i) => want(i) > 0 && done(i) === want(i)).length;
  const key = (requested.length > 1 ? 'confirmedCountMarkets' : 'confirmedCount') + (total === 1 ? 'One' : '');
  // Teilweise bestaetigt: in mindestens einem, aber nicht in jedem Land.
  const partly = services.filter((i) => done(i) > 0 && done(i) < want(i)).length;
  // Bestaetigt ist die Basisleistung, solange ein angefragtes Detail offen
  // ist — und das offene Detail steht direkt beim Zaehler (Befund der
  // Fachpruefung, 14.12.2026).
  const notListed = [...new Set((basis.details_not_listed ?? []).flatMap((u) => u.options.map((o) => detailLabel(t, u, o))))];
  const unchecked = [...new Set((basis.unchecked ?? []).flatMap((u) => u.options.map((o) => detailLabel(t, u, o))))];
  const base = n > 0 && (notListed.length > 0 || unchecked.length > 0);
  const line = t(`results:matchBasis.${base ? key.replace('confirmedCount', 'baseCount') : key}`, { n, total });
  return [
    line,
    partly > 0 ? t('results:matchBasis.partlyCount', { count: partly }) : null,
    base && notListed.length ? t('results:matchBasis.countNotListed', { items: notListed.join(', ') }) : null,
    base && unchecked.length ? t('results:matchBasis.countUnchecked', { items: unchecked.join(', ') }) : null,
  ].filter(Boolean).join(' · ');
}

/** Ein Detail beim Namen. Ein Paar aus Vertragsart und Handlung steht als Paar
 *  da: "Kunden- oder Lieferantenvertrag: Pruefen". */
export function detailLabel(t: TFunction, u: { card: string; with?: { card: string; option: string } }, option: string): string {
  // Die Karte der Handlung nennt ihr Thema (die Vertragsart) schon selbst —
  // im Paar steht es deshalb nur einmal davor (Befund der Fachpruefung,
  // 16.12.2026: "Employment or contractor: Employment or contractor: Review").
  if (!u.with) return qAnswerLabel(t, u.card, option, 'home:');
  return `${qAnswerLabel(t, u.with.card, u.with.option, 'home:')}: ${qAnswerText(t, u.card, option, 'home:')}`;
}

export function MatchBasis({ basis }: { basis: NonNullable<AnonProvider['match_basis']> }) {
  // home traegt die Antworttexte des Wizards.
  const { t } = useTranslation(['results', 'home']);
  const { markt } = useRequestContext();
  const matched = new Set(basis.domains_matched);
  // Kein eigenes Slug→Key-Verzeichnis mehr: lib/domains.ts ist die Quelle.
  // Die frühere Kopie blieb bei acht und zeigte für Umwelt den rohen Slug.
  const label = (slug: string) =>
    t(`domains.${DOMAIN_BY_SLUG[slug]?.i18nKey ?? slug}`, { defaultValue: slug });

  // Aeltere Antworten ohne Aufschluesselung: Markt und Bereiche wie bisher.
  if (!basis.items) {
    return (
      <ul className="flex flex-col gap-1.5 text-body-xs">
        <Row hit={basis.country_covered}>
          {basis.country_covered
            ? t('matchBasis.market', { country: basis.country ?? '' })
            : t('matchBasis.marketMissing')}
        </Row>
        {basis.domains_requested.map((slug) => (
          <Row key={slug} hit={matched.has(slug)}>{label(slug)}</Row>
        ))}
      </ul>
    );
  }

  // Build 2: je geprueftem Markt und je angefragter Leistung. Ein Haken nur
  // bei einer Freigabe fuer genau diese Leistung in jedem Markt; Teilabdeckung
  // steht als solche da. Genannte Leistungen ohne Leistungscode stehen
  // getrennt — weder als abgedeckt noch als Luecke.
  const requested = basis.markets_requested ?? [];
  const covered = new Set(basis.markets_covered ?? []);
  const several = requested.length > 1;
  const names = (codes: string[]) => codes.map((c) => markt(c)).join(', ');
  // Bei mehreren Maerkten steht unter jeder Zeile, wo die Freigabe gilt und
  // wo nicht. Bei einem Markt sagt das der Haken allein.
  // `viaArea`: fuer den Bereich freigegeben, die Leistung nicht einzeln
  // bestaetigt — ein eigener Satz, nie unter "freigegeben" gemischt.
  // Fehlt die Freigabe einer genannten Leistung, steht das als Satz da: es
  // ist keine gespeicherte Ablehnung, nur keine hinterlegte Freigabe.
  // `own`: der Nutzer hat fuer den Bereich eigene Laender genannt. Dann
  // stehen die Laender immer beim Namen — sie sind nicht "Ihre Maerkte".
  const directionText = (ds: Array<{ direction: 'export' | 'import'; countries: string[] }>) =>
    ds.map((d) => (d.countries.length ? t(`matchBasis.direction.${d.direction}`, { countries: names(d.countries) }) : t(`matchBasis.directionOnly.${d.direction}`))).join('; ');
  const scope = (markets: string[], viaArea: string[], isService: boolean, own?: string[]) => {
    if (own) {
      const none = own.filter((m) => !markets.includes(m) && !viaArea.includes(m));
      return [
        markets.length ? t('matchBasis.partApproved', { markets: names(markets) }) : null,
        viaArea.length ? t('matchBasis.partArea', { markets: names(viaArea) }) : null,
        none.length ? t('matchBasis.partNone', { markets: names(none) }) : null,
      ].filter(Boolean).join(' ');
    }
    if (!several) {
      if (viaArea.length) return t('matchBasis.cellAreaOnly');
      return isService && requested.length === 1 && markets.length === 0 ? t('matchBasis.serviceNone') : null;
    }
    if (markets.length === requested.length) return t('matchBasis.cellAll');
    const none = requested.filter((m) => !markets.includes(m) && !viaArea.includes(m));
    if (markets.length === 0 && viaArea.length === 0) return t('matchBasis.cellNone');
    return [
      markets.length ? t('matchBasis.partApproved', { markets: names(markets) }) : null,
      viaArea.length ? t('matchBasis.partArea', { markets: names(viaArea) }) : null,
      none.length ? t('matchBasis.partNone', { markets: names(none) }) : null,
    ].filter(Boolean).join(' ');
  };
  const unverified = basis.unverified ?? [];
  const counted = coverageLine(basis, t);
  // Eine bestaetigte Strecke beruehrt ihr Abgangs- und Zielland. "Keine
  // Freigabe" fuer dieses Land stuende im Widerspruch dazu (Befund der
  // Fachpruefung, 14.12.2026) — die Zeile der Strecke sagt, was bestaetigt ist.
  const routeEnds = new Set(basis.items.flatMap((i) => (i.routes ?? []).filter((r) => r.confirmed).flatMap((r) => [r.from, r.to])));
  // Nachtest 64007f4b (24.12.2026): Nennt der Nutzer fuer JEDE Leistung eigene
  // Laender (Meldeland, Zielland, Strecke), wurde gegen diese Laender geprueft,
  // nicht gegen alle Absatzmaerkte. "Keine Freigabe: USA" neben einem
  // Volltreffer fuer DE wirkte widerspruechlich. Ein Absatzmarkt ausserhalb der
  // genannten Laender steht deshalb als eigener, neutraler Satz da.
  const allOwn = basis.items.length > 0 && basis.items.every((i) => !!i.asked || !!i.routes);
  const askedSomewhere = new Set(basis.items.flatMap((i) => [...(i.asked ?? []), ...(i.routes ?? []).flatMap((r) => [r.from, r.to])]));
  const notAsked = (m: string) => allOwn && !askedSomewhere.has(m);

  return (
    <div className="flex flex-col gap-2.5 text-body-xs" data-testid="match-basis">
      <ul className="flex flex-col gap-1.5">
        {requested.length === 0 && <Row hit={false}>{t('matchBasis.marketMissing')}</Row>}
        {requested.filter((m) => covered.has(m) || !routeEnds.has(m)).map((m) => (
          <Row key={m} hit={covered.has(m)}>
            {covered.has(m) ? t('matchBasis.marketIn', { country: markt(m) }) : notAsked(m) ? t('matchBasis.marketNotAsked', { country: markt(m) }) : t('matchBasis.marketNotIn', { country: markt(m) })}
          </Row>
        ))}
      </ul>
      {counted && (
        <p className="font-semibold text-fg-secondary" data-testid="match-confirmed-count">{counted}</p>
      )}
      <ul className="flex flex-col gap-1.5">
        {basis.items.map((it) => {
          const viaArea = it.area_markets ?? [];
          const req = it.asked ?? requested;
          // Strecken: bestaetigt ist die gerichtete Strecke, nie ein Land.
          const routesOk = it.routes?.filter((r) => r.confirmed).length ?? 0;
          const full = it.routes ? it.routes.length > 0 && routesOk === it.routes.length : req.length > 0 && it.markets.length === req.length;
          const partial = !full && (it.routes ? routesOk > 0 : it.markets.length > 0);
          // Nur ueber den Bereich: offener Punkt — kein Haken, kein Strich.
          const open = !full && !partial && viaArea.length > 0;
          const where = it.routes
            ? it.routes.map((r) => t(r.confirmed ? 'matchBasis.routeConfirmed' : 'matchBasis.routeNone', { route: `${names([r.from])} → ${names([r.to])}` })).join(' ')
            : scope(it.markets, viaArea, it.kind === 'service', it.asked);
          return (
            <Row key={`${it.area}:${it.card ?? ''}:${it.option ?? ''}`} hit={full} partial={partial} open={open}>
              {it.kind === 'service' && it.card && it.option
                ? t('matchBasis.service', { area: label(it.area), service: qAnswerLabel(t, it.card, it.option, 'home:') })
                : label(it.area)}
              {where && <span className="block text-[11px] text-fg-tertiary">{where}</span>}
              {it.directions?.length ? <span className="block text-[11px] text-fg-tertiary" data-testid="match-directions">{t('matchBasis.directionsNote', { directions: directionText(it.directions) })}</span> : null}
            </Row>
          );
        })}
      </ul>
      {unverified.length > 0 && (
        <div className="rounded-md bg-surface-tertiary px-2.5 py-2" data-testid="match-unverified">
          <p className="font-semibold text-fg-secondary">{t('matchBasis.unverifiedTitle')}</p>
          <p className="mt-0.5 text-fg-secondary">
            {unverified.map((u) => {
              const service = qAnswerLabel(t, u.card, u.option, 'home:');
              // Logistik: jede Leistung mit ihrem eigenen Land — oder der
              // Auskunft, dass es offen ist bzw. die Strecke nicht pruefbar.
              if (u.route && u.routes?.length) return t('matchBasis.unverifiedRoutes', { service, routes: u.routes.map((r) => `${names([r.from])} → ${names([r.to])}`).join('; ') });
              if (u.route) return t('matchBasis.unverifiedRoute', { service });
              // Zollanmeldung: das Land steht je genannter Richtung da.
              // Richtung genannt, Land noch offen (Zollvertretung): beides steht da.
              if (u.directions?.length && u.country_open) return t('matchBasis.unverifiedCountryOpen', { service: `${service} (${directionText(u.directions)})` });
              if (u.directions?.length) return t('matchBasis.unverifiedIn', { service, countries: directionText(u.directions) });
              if (u.country_open) return t('matchBasis.unverifiedCountryOpen', { service });
              return u.countries?.length ? t('matchBasis.unverifiedIn', { service, countries: names(u.countries) }) : service;
            }).join(' · ')}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-fg-tertiary">{t('matchBasis.unverifiedSub')}</p>
        </div>
      )}
      {(basis.details_listed?.length ?? 0) > 0 && (
        <div className="rounded-md bg-surface-tertiary px-2.5 py-2" data-testid="match-details-listed">
          <p className="font-semibold text-fg-secondary">{t('matchBasis.detailsListedTitle')}</p>
          <p className="mt-0.5 text-fg-secondary">
            {[...new Set(basis.details_listed!.flatMap((u) => u.options.map((o) => detailLabel(t, u, o))))].join(' · ')}
          </p>
        </div>
      )}
      {(basis.details_not_listed?.length ?? 0) > 0 && (
        <div className="rounded-md bg-surface-tertiary px-2.5 py-2" data-testid="match-details-not-listed">
          <p className="font-semibold text-fg-secondary">{t('matchBasis.detailsNotListedTitle')}</p>
          <p className="mt-0.5 text-fg-secondary">
            {[...new Set(basis.details_not_listed!.flatMap((u) => u.options.map((o) => detailLabel(t, u, o))))].join(' · ')}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-fg-tertiary">{t('matchBasis.detailsNotListedSub')}</p>
        </div>
      )}
      {/* Anbieterwechsel (18.12.2026): nur wenn der Nutzer ihn genannt hat.
          Selbstauskunft, ohne Einfluss auf die Reihenfolge. */}
      {basis.takeover && (
        <div className="rounded-md bg-surface-tertiary px-2.5 py-2" data-testid="match-takeover">
          <p className="font-semibold text-fg-secondary">{t('matchBasis.takeoverTitle')}</p>
          <p className="mt-0.5 text-fg-secondary">
            {t(basis.takeover === 'yes' ? 'matchBasis.takeoverYes' : basis.takeover === 'no' ? 'matchBasis.takeoverNo' : 'matchBasis.takeoverNotStated')}
          </p>
          {basis.takeover !== 'not_stated' && <p className="mt-1 text-[11px] leading-snug text-fg-tertiary">{t('matchBasis.takeoverSub')}</p>}
        </div>
      )}
      {(basis.unchecked?.length ?? 0) > 0 && (
        <div className="rounded-md bg-surface-tertiary px-2.5 py-2" data-testid="match-unchecked">
          <p className="font-semibold text-fg-secondary">{t('matchBasis.uncheckedTitle')}</p>
          <p className="mt-0.5 text-fg-secondary">
            {[...new Set(basis.unchecked!.flatMap((u) => u.options.map((o) => detailLabel(t, u, o))))].join(' · ')}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-fg-tertiary">{t('matchBasis.uncheckedSub')}</p>
        </div>
      )}
    </div>
  );
}

/** Warum der Anbieter an dieser Stelle steht (Canvas 2B): Verifikationstiefe,
 *  Antwortzeit und Bestaetigungsrate, Bewertungen aus Buchungen. Hoechstens
 *  drei Zeilen als Saetze — mehr gehoert in die Schublade. `compact` zeigt
 *  die Werte rechts (Schublade, Detailseite), sonst stehen sie im Satz. */
export function RankBasis({ basis, compact = false }: { basis: RankBasisData; compact?: boolean }) {
  const { t, i18n } = useTranslation('results');
  const locale = i18n.resolvedLanguage || 'en';
  const verified = basis.verification !== 'none';
  const pct = basis.confirmation_rate != null ? Math.round(basis.confirmation_rate * 100) : null;
  const rating = basis.rating != null ? basis.rating.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null;
  const hasReviews = rating !== null && (basis.reviews_count ?? 0) > 0;
  if (compact) {
    return (
      <ul className="flex flex-col gap-1.5 text-body-xs">
        <Row hit={verified} value={`${basis.verified_count}/${basis.required_count}`}>{t(`rankBasis.verification.${basis.verification}`)}</Row>
        {basis.response_hours != null && <Row hit value={t('rankBasis.hours', { hours: basis.response_hours })}>{t('rankBasis.responseLabel')}</Row>}
        {pct !== null && <Row hit value={`${pct} %`}>{t('rankBasis.confirmedLabel')}</Row>}
        <Row hit={hasReviews} value={hasReviews ? `${rating} · ${basis.reviews_count}` : undefined}>
          {hasReviews ? t('rankBasis.reviewsLabel') : t('rankBasis.reviewsNone')}
        </Row>
        <Row hit>{t('rankBasis.planIndependent')}</Row>
      </ul>
    );
  }
  const speed = [
    basis.response_hours != null ? t('rankBasis.response', { hours: basis.response_hours }) : null,
    pct !== null ? t('rankBasis.confirmed', { pct }) : null,
  ].filter(Boolean).join(' · ');
  return (
    <ul className="flex flex-col gap-1.5 text-body-xs">
      <Row hit={verified}>{t(`rankBasis.verificationLine.${basis.verification}`, { verified: basis.verified_count, total: basis.required_count })}</Row>
      {speed && <Row hit>{speed}</Row>}
      <Row hit={hasReviews}>{hasReviews ? t('rankBasis.reviews', { rating, count: basis.reviews_count }) : t('rankBasis.reviewsNone')}</Row>
    </ul>
  );
}

/** Der Petrol-Kasten (Canvas 3B): geprueft, und bewusst ohne Namen — ein
 *  Vertrauenssignal, kein Warnhinweis. Drawer-Kopf und Detailseite an
 *  derselben Stelle. Compass-Uptake-Kandidat „AnonNotice". */
export function AnonNotice({ className = '' }: { className?: string }) {
  const { t } = useTranslation('results');
  return (
    <div className={`flex items-start gap-2.5 rounded-lg border border-brand/40 bg-brand-light px-3.5 py-3 ${className}`}>
      <span aria-hidden className="mt-[1px] grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-brand text-white">
        <Check size={11} strokeWidth={3} />
      </span>
      <p className="text-body-3xs leading-relaxed text-fg-secondary">
        <span className="font-bold text-fg">{t('anonNotice.title')}</span>{' '}
        {t('anonNotice.body')}
      </p>
    </div>
  );
}
