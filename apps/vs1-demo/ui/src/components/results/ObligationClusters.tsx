import { createContext, useContext, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { RiskBadge, type RiskLevel } from '../ui/RiskBadge';
import { DisclosureCard } from './DisclosureCard';
import { PRIORITY_EN, priorityOf } from '../../lib/priority';
import { bySection, type SectionKey } from '../../lib/riskMapSections';
import { RowQuestions } from './RowQuestions';
import { RowRoleNote } from './RowRole';

// ─── Risk Map · Pflichten nach Abschnitt ─────────────────────────────────────
// Bis 06.12.2026 drei Cards nach Beleg (Canvas-Wahl 1C · 2B · 3C · 4A · 5B vom
// 23.10.2026, Figma 3881:6782). Seit dem Beta-Feedback EPR (05.12.2026, A1)
// gruppieren die Cards nach Abschnitt — dieselbe Ordnung wie in der
// angemeldeten Ansicht und im PDF. Geblieben ist: je Pflicht erklaert "Why is
// this here?", was sie traegt und was noch entscheidet (2B), und jede Card
// klappt auf und zu. Die Einordnung (greift / greift wahrscheinlich / offen)
// steht jetzt an der Zeile statt im Kartenkopf.

export type EvidenceState = 'confirmed' | 'likely' | 'open';

export type ClusterRow = {
  title: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  market: string;
  due: string;
  dueSub: string;
  sourceLabel?: string;
  sourceUrl?: string;
  /** Amtliche Seiten einer Hinweiszeile: Beispiele, keine vollstaendige Liste. */
  sourceLinks?: Array<{ label: string; url: string }>;
  /** Hinweiszeile: behauptet keine Pflicht, und der Wizard fragt die offene
   *  Angabe nicht ab. */
  hint?: boolean;
  law?: string;
  noSource?: boolean;
  /** Geprueft, weil das Unternehmen dort seinen Sitz hat — kein Absatzmarkt. */
  seat?: boolean;
  penalty?: string;
  radar?: boolean;
  evidence: EvidenceState;
  supports: string[];
  decides: string[];
  /** Rueckfragen direkt an der Zeile (Engine `ask`, Schluessel aus EPR_DE_QUESTIONS). */
  ask?: string[];
  /** Schon beantwortete Rueckfragen (dort korrigierbar). */
  answered?: string[];
  /** Bereich nicht gewaehlt — die Engine hat ihn fuer die Maerkte aufgefuellt. */
  outside?: boolean;
  /** Bereich als Wizard-Slug ('tax-vat' …) — 5A gruppiert den Hinweis danach. */
  area?: string;
  /** Eindeutig je Zeile; derselbe Titel kann je Land einmal vorkommen. */
  rowKey?: string;
  /** Geplante Taetigkeit — die Begruendung sagt dann "Sie planen". */
  phase?: 'current' | 'planned';
  /** Nach Angabe des Nutzers besteht das schon (LUCID, Systembeteiligung,
   *  Bevollmaechtigter; Vorgabe der Mitgruenderin, 08.12.2026). Die Zeile
   *  traegt dann keine Dringlichkeitsstufe und keine Frist; das Bussgeld
   *  steht nur in den Details. `handover`: ein Anbieterwechsel ist geplant. */
  inPlace?: { duty: 'lucid' | 'system' | 'representative'; handover: boolean; penalty?: string };
  /** Ein lagerbezogener Check aus einer freigegebenen Lagerregel. Seine
   *  Begruendung kommt fertig aus der Regel: Erklaerung, was noch offen ist,
   *  und die Ausnahme, die das Ergebnis bestimmt hat. */
  storage?: {
    explanation: string; open: string[]; exception?: string; note?: string;
    /** Alle Hinweise der Zeile, jeder fuer sich: keiner verdraengt den anderen. */
    notes?: string[]; guidance?: boolean;
    /** Geltungshinweise (z. B. "Nordirland noch nicht geprueft"): sie grenzen
     *  ab, wofuer die Aussage der Zeile gilt, und stehen deshalb VOR ihr
     *  (Befund der Fachpruefung, 14.12.2026). */
    scope?: string[];
    /** Alle Quellen der Regel, wenn es mehr als eine gibt (VAT-Regeln). */
    sources?: Array<{ label: string; url: string }>;
    /** Die Zeile stammt aus einer nicht freigegebenen Regel (Testansicht). */
    preview?: string;
  };
};

/** Antworten, die gegen die Zeile sprechen. Sie stehen als Angabe des Nutzers
 *  da, nicht unter "Spricht dafuer" (Befund der Fachpruefung, 14.12.2026). */
export const ANSWERED_NO: ReadonlySet<string> = new Set(['consumer_use_no']);

/** Hinweise einer Lagerregel, die den Geltungsbereich abgrenzen. */
export const SCOPE_NOTE_IDS: ReadonlySet<string> = new Set(['northern-ireland-too']);

function WhyPanel({ row, id }: { row: ClusterRow; id: string }) {
  const { t } = useTranslation('results');
  const join = (keys: string[], prefix: string) =>
    keys.map((k) => t(`${prefix}.${k}`, { defaultValue: k })).join(', ');
  // Ein geplanter Markt ist kein heutiger Verkauf (CW-F04): wo ein Fakt vom
  // Markt abhaengt, sagt die Begruendung "Sie planen".
  const facts = (keys: string[]) => keys
    .map((k) => (row.phase === 'planned' ? t(`why.factPlanned.${k}`, { defaultValue: t(`why.fact.${k}`, { defaultValue: k }) }) : t(`why.fact.${k}`, { defaultValue: k })))
    .join(', ');
  if (row.storage) {
    return (
      <div id={id} className="mt-2 rounded-md bg-surface-secondary px-3.5 py-3 text-body-2xs leading-relaxed text-fg" data-testid="storage-why">
        {row.storage.preview && <p className="mb-1 font-semibold" data-testid="rule-preview">{row.storage.preview}</p>}
        {(row.storage.scope ?? []).map((n) => <p key={n} className="mb-1" data-testid="storage-scope-note">{n}</p>)}
        <p>{row.storage.explanation}</p>
        {row.storage.exception && <p className="mt-1">{row.storage.exception}</p>}
        {row.storage.open.length > 0 && (
          <p className="mt-1">
            <span className="font-semibold">{t('why.decides')}</span> {row.storage.open.join('; ')}.
          </p>
        )}
        {/* Ein Hinweis neben dem Ergebnis (z. B. Marktplatz): aendert den Status nicht. */}
        {(row.storage.notes ?? (row.storage.note ? [row.storage.note] : [])).map((n) => <p key={n} className="mt-1" data-testid="storage-note">{n}</p>)}
        {row.storage.guidance && <p className="mt-1 text-fg-secondary">{t('storage.guidance')}</p>}
        {row.storage.sources && row.storage.sources.length > 1 && (
          <div className="mt-2" data-testid="rule-sources">
            <p className="font-semibold">{t('vat.sources')}</p>
            <ul className="mt-0.5 list-disc pl-4">
              {row.storage.sources.map((s) => (
                <li key={s.label + s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{s.label}</a></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }
  return (
    <div id={id} className="mt-2 rounded-md bg-surface-secondary px-3.5 py-3 text-body-2xs leading-relaxed text-fg">
      {/* Sitzland: getrennt geprueft, kein Absatzmarkt (Beta-QA 29.11.2026, T02). */}
      {row.seat && <p className="mb-1 font-semibold" data-testid="why-seat">{t('why.seat')}</p>}
      {/* "You chose this area" stimmt nur fuer gewaehlte Bereiche. */}
      {row.outside && <p className="mb-1">{t('why.outside')}</p>}
      {row.supports.filter((k) => k !== 'eu_market' && !ANSWERED_NO.has(k)).length === 0 ? (
        <p>{row.outside ? t('why.nothingYet') : t('why.onlyArea')}</p>
      ) : (
        <p>
          <span className="font-semibold">{t('why.supports')}</span> {facts(row.supports.filter((k) => !ANSWERED_NO.has(k)))}.
        </p>
      )}
      {/* Ein ausdrueckliches Nein ist eine Antwort, kein Beleg fuer die Pflicht. */}
      {row.supports.some((k) => ANSWERED_NO.has(k)) && (
        <p className="mt-1" data-testid="why-answered">
          <span className="font-semibold">{t('why.answered')}</span> {facts(row.supports.filter((k) => ANSWERED_NO.has(k)))}.
        </p>
      )}
      {row.decides.length > 0 && (
        <p className="mt-1">
          <span className="font-semibold">{t('why.decides')}</span> {join(row.decides, 'why.ask')}.
        </p>
      )}
      {/* Uns fehlt die Quelle: fehlende Abdeckung, keine Frage an den Nutzer. */}
      {row.noSource && <p className="mt-1 text-fg-secondary" data-testid="why-no-coverage">{t('why.noCoverage')}</p>}
      {/* Besteht schon: das Bussgeld als Auskunft mit Fundstelle, keine Warnung. */}
      {row.inPlace?.penalty && (
        <p className="mt-1 text-fg-secondary" data-testid="why-penalty">
          <span className="font-semibold text-fg">{t('inPlace.penaltyLabel')}</span> {row.inPlace.penalty}
          {(row.law || row.sourceLabel) && <> · {t('inPlace.penaltySource', { source: row.law ?? row.sourceLabel })}</>}
        </p>
      )}
    </div>
  );
}

/** Was eine Zeile sagt, die nach Angabe des Nutzers schon besteht: die
 *  Angabe, neutral, und was konkret noch zu tun ist. Ein geplanter Wechsel
 *  steht getrennt davon; beim Bevollmaechtigten mit dem Hinweis, dass erst
 *  die Bestaetigung der ZSVR ihn abschliesst. Derselbe Text im PDF. */
export function inPlaceParts(p: NonNullable<ClusterRow['inPlace']>, t: (k: string) => string): { stated: string; remains: string; handover: string | null } {
  return {
    stated: t('inPlace.stated'),
    remains: t(`inPlace.remains.${p.duty}`),
    handover: p.handover ? t(p.duty === 'representative' ? 'inPlace.handover.representative' : 'inPlace.handover.other') : null,
  };
}
export function inPlaceText(p: NonNullable<ClusterRow['inPlace']>, t: (k: string) => string): string {
  const x = inPlaceParts(p, t);
  return [x.stated, x.remains, x.handover].filter(Boolean).join(' ');
}

/** Die Prioritaet einer Zeile — ausser, ob die Pflicht ueberhaupt greift, ist
 *  noch offen. Dann traegt die Zeile keine Warnstufe, sondern sagt neutral,
 *  dass erst zu klaeren ist (Beta-Feedback EPR A2/B4, 05.12.2026: WEEE,
 *  Batterien und Health Claims standen als High bzw. Immediate da, ohne dass
 *  etwas in den Antworten auf sie hindeutete). Die Zeile bleibt sichtbar. */
export function PriorityChip({ severity, unclear, inPlace }: { severity: ClusterRow['severity']; unclear?: boolean; inPlace?: boolean }) {
  const { t } = useTranslation('results');
  // Offen geht vor: ob die Pflicht greift, ist dann die erste Frage. Sonst
  // sagt die Zeile neutral, dass das nach Angabe des Nutzers schon besteht.
  if (unclear || inPlace) {
    return (
      <span data-testid={unclear ? 'priority-unclear' : 'priority-in-place'} className="inline-flex items-center rounded-[4px] border border-stroke-subtle bg-surface-secondary px-[6px] py-[3px] text-[11px] font-semibold text-fg-secondary">
        {t(unclear ? 'priorityUnclear' : 'inPlace.chip')}
      </span>
    );
  }
  return (
    <RiskBadge level={severity as RiskLevel} styleVariant="soft" size="sm">
      {t(`priority.${priorityOf(severity)}`, { defaultValue: PRIORITY_EN[priorityOf(severity)] })}
    </RiskBadge>
  );
}

function Row({ row }: { row: ClusterRow }) {
  const { t } = useTranslation('results');
  const [why, setWhy] = useState(false);
  const whyId = useId();
  return (
    <div
      data-testid="obligation-row"
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-y-2.5 border-t border-stroke-subtle px-4 py-4 lg:grid-cols-[100px_1fr_120px_110px] lg:items-start lg:gap-4 lg:px-6 lg:py-5"
    >
      <span className="col-start-1 row-start-1 self-center lg:col-start-auto lg:row-start-auto lg:self-start lg:pt-0.5">
        <PriorityChip severity={row.severity} unclear={row.evidence === 'open'} inPlace={!!row.inPlace} />
      </span>
      <span className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:row-start-auto">
        <span className="block text-body-md font-bold text-fg">
          {row.title}
          {/* Sichtbar ohne Aufklappen: die Zeile haengt am Sitz, nicht an einem Absatzmarkt. */}
          {row.seat && (
            <span data-testid="row-seat" className="ml-2 inline-flex translate-y-[-1px] items-center rounded-full bg-surface-tertiary px-2 py-0.5 align-middle text-body-3xs font-semibold text-fg-secondary">
              {t('seatTag')}
            </span>
          )}
          {row.outside && (
            <span className="ml-2 inline-flex translate-y-[-1px] items-center whitespace-nowrap rounded-full bg-surface-tertiary px-2 py-0.5 align-middle text-body-3xs font-semibold text-fg-secondary">
              {t('outsideTag')}
            </span>
          )}
        </span>
        <span className="mt-1 block text-body-2xs leading-relaxed text-fg-brand lg:mt-0.5">
          {row.sourceUrl ? (
            <a
              href={row.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-dotted underline-offset-2 hover:decoration-solid"
              title={t('sourceLinkTitle', { defaultValue: 'Open the official text on EUR-Lex' })}
            >
              {row.sourceLabel} ↗
            </a>
          ) : row.sourceLinks?.length ? (
            <span data-testid="row-source-links">
              {t('stateSources')}{' '}
              {row.sourceLinks.map((s, i) => (
                <span key={s.url}>
                  {i > 0 && ' · '}
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:decoration-solid">{s.label} ↗</a>
                </span>
              ))}
            </span>
          ) : row.noSource ? <span className="italic text-fg-tertiary">{row.law}</span> : row.law}
          {/* Nationale Fundstelle als Text, der EU-Rechtsakt dahinter als Link. */}
          {row.sourceUrl && row.law && <span className="ml-1.5 text-fg-secondary">· {row.law}</span>}
          {(row.sourceUrl || row.law) && row.penalty && <span className="hidden lg:inline"> · </span>}
          {row.penalty && <span className="mt-0.5 block text-fg-tertiary lg:mt-0 lg:inline">{row.penalty}</span>}
        </span>
        {/* Die Einordnung steht an der Zeile, seit die Cards nach Abschnitt
            und nicht mehr nach Beleg gruppieren — mit dem, was noch offen ist. */}
        <RowStatus row={row} />
        {row.inPlace && (() => {
          const x = inPlaceParts(row.inPlace, t);
          return (
            <span data-testid="row-in-place" className="mt-1 block text-body-2xs leading-relaxed text-fg-secondary">
              <span className="font-semibold text-fg">{x.stated}</span> {x.remains}
              {x.handover && <span data-testid="row-handover" className="mt-0.5 block">{x.handover}</span>}
            </span>
          );
        })()}
        <button
          type="button"
          aria-expanded={why}
          aria-controls={whyId}
          onClick={() => setWhy((v) => !v)}
          className="mt-1.5 inline-flex min-h-[24px] items-center gap-1 text-body-2xs font-semibold text-fg-brand transition-colors hover:text-brand"
        >
          {t('why.toggle')}
          {why ? <ChevronUp size={13} aria-hidden /> : <ChevronDown size={13} aria-hidden />}
        </button>
        {why && <WhyPanel row={row} id={whyId} />}
        <RowQuestions row={row} />
        <RowRoleNote rowKey={row.rowKey ?? row.title} />
      </span>
      <span className="col-start-1 row-start-3 border-t border-stroke-subtle pt-2.5 text-body-sm text-fg-secondary lg:col-start-auto lg:row-start-auto lg:border-0 lg:pt-0">{row.market}</span>
      <span className="col-start-2 row-start-3 border-t border-stroke-subtle pt-2.5 text-right lg:col-start-auto lg:row-start-auto lg:border-0 lg:pt-0 lg:text-left">
        {/* Ob die Pflicht greift, ist offen: dann ist auch nichts faellig. */}
        <span data-testid="row-due" className="text-body-sm font-semibold text-fg lg:block">{row.evidence === 'open' ? '—' : row.due}</span>
        {row.evidence !== 'open' && row.dueSub && <span className="ml-1.5 text-body-2xs text-fg-tertiary lg:ml-0 lg:block">{row.dueSub}</span>}
      </span>
    </div>
  );
}

/** Die fachliche Einordnung an der Zeile, lesbar ohne Aufklappen
 *  (Redesign nach Beta-Feedback, 12.12.2026):
 *
 *  - "Gilt wahrscheinlich": welche Angabe darauf hindeutet, welche noch fehlt
 *    und was der naechste Schritt ist.
 *  - "Noch nicht geklaert": die konkrete offene Frage — ohne Dringlichkeit.
 *
 *  Die Einordnung sagt, OB etwas gilt. Wie weit der Nutzer damit ist, steht
 *  getrennt als "Ihr Stand" (angemeldete Ansicht). */
/** Die Bausteine der Einordnung einer Zeile — einmal gerechnet, auf allen drei
 *  Flaechen gleich (Gastansicht, angemeldete Ansicht, PDF). */
export type RowStatusParts = {
  /** Angaben, die bei "Gilt wahrscheinlich" darauf hindeuten. */
  hints: string[];
  /** Was noch fehlt bzw. die offene Frage. */
  open: string[];
  /** Ausdrueckliche Antworten, die gegen die Zeile sprechen (ein "Nein"). */
  answered: string[];
  /** Die Zeile ist "Noch nicht geklaert": `open` ist dann die Frage. */
  question: boolean;
  /** Der naechste Schritt, wenn es einen gibt. */
  next: string | null;
};

export function statusPartsOf(row: Pick<ClusterRow, 'evidence' | 'phase' | 'decides' | 'supports' | 'storage' | 'noSource' | 'ask' | 'hint'>, t: (k: string, o?: Record<string, unknown>) => string): RowStatusParts {
  const open = row.evidence === 'confirmed' ? [] : clarifyOf(row, t);
  const hints = row.evidence === 'likely' && !row.storage
    ? row.supports.filter((k) => !ANSWERED_NO.has(k)).map((k) => (row.phase === 'planned' ? t(`why.factPlanned.${k}`, { defaultValue: t(`why.fact.${k}`, { defaultValue: k }) }) : t(`why.fact.${k}`, { defaultValue: k })))
    : [];
  // Eine Hinweiszeile verspricht keine neue Einordnung: die Angabe fragt der
  // Wizard nicht ab.
  const next = !open.length ? null : row.hint ? t('status.nextHint') : row.ask?.length ? t('status.nextRow') : row.storage ? null : t('status.nextAnswers');
  // Ein ausdrueckliches Nein steht als Angabe an der Zeile, damit sie nicht wie
  // eine fehlende Antwort aussieht.
  const answered = row.storage ? [] : row.supports.filter((k) => ANSWERED_NO.has(k)).map((k) => t(`why.fact.${k}`, { defaultValue: k }));
  return { hints, open, question: row.evidence === 'open', next, answered };
}

function RowStatus({ row }: { row: ClusterRow }) {
  const { t } = useTranslation('results');
  const cls = classificationOf(row, t);
  const { hints, open, next, answered } = statusPartsOf(row, t);
  const tone = row.evidence === 'confirmed' ? 'bg-brand-light text-fg-brand' : 'bg-surface-tertiary text-fg';
  return (
    <span data-testid="row-classification" className="mt-2 block text-body-2xs leading-relaxed text-fg-secondary">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-body-3xs font-semibold uppercase tracking-[0.08em] text-fg-tertiary">{t('table.classification')}</span>
        <span data-testid="row-classification-label" className={`inline-flex items-center rounded-full px-2 py-0.5 text-body-3xs font-semibold ${tone}`}>{cls.label}</span>
      </span>
      {(hints.length > 0 || open.length > 0 || answered.length > 0) && (
        <span className="mt-1.5 grid gap-1 border-l-2 border-stroke-subtle pl-3">
          {hints.length > 0 && (
            <span data-testid="row-hints"><span className="font-semibold text-fg">{t('status.hints')}</span> {hints.join('; ')}.</span>
          )}
          {answered.length > 0 && (
            <span data-testid="row-answered"><span className="font-semibold text-fg">{t('why.answered')}</span> {answered.join('; ')}.</span>
          )}
          {open.length > 0 && (
            <span data-testid="row-open">
              <span className="font-semibold text-fg">{row.evidence === 'open' ? t('status.openQuestion') : t('status.missing')}</span> {open.join('; ')}.
            </span>
          )}
          {next && <span data-testid="row-next"><span className="font-semibold text-fg">{t('status.next')}</span> {next}</span>}
        </span>
      )}
    </span>
  );
}

/** Wie viele Zeilen eine Gruppe zeigt, wenn der Nutzer keinen Bereich gewaehlt hat. */
const FIRST_ROWS = 5;

/** Wichtiges zuerst, der Rest hinter "See more checks" (Entscheidung der
 *  Mitgruenderin, 30.11.2026): Seit alle Bereiche in die Karte kommen, stehen
 *  die Zeilen aus gewaehlten Bereichen sofort da; die uebrigen bleiben
 *  sichtbar angekuendigt und einen Klick entfernt. Ohne gewaehlten Bereich
 *  zeigt die Gruppe ihre ersten Zeilen — die Engine sortiert nach Gewicht. */
export function splitRows(items: ClusterRow[]): { first: ClusterRow[]; more: ClusterRow[] } {
  const chosen = items.filter((r) => !r.outside);
  const rest = items.filter((r) => r.outside);
  if (chosen.length === 0) return { first: items.slice(0, FIRST_ROWS), more: items.slice(FIRST_ROWS) };
  // Gar kein Bereich gewaehlt: keine Zeile traegt `outside`, die Liste kann lang sein.
  // Wichtige Schritte stehen nie hinter "See more": die Liste zeigt mindestens
  // alles bis zur letzten Zeile der Stufen Sofort und Hoch.
  if (rest.length === 0 && chosen.length > FIRST_ROWS * 2) {
    const lastImportant = chosen.reduce((n, r, i) => (r.severity === 'critical' || r.severity === 'high' ? i + 1 : n), 0);
    const cut = Math.max(FIRST_ROWS, lastImportant);
    return { first: chosen.slice(0, cut), more: chosen.slice(cut) };
  }
  return { first: chosen, more: rest };
}

function SectionRows({ items }: { items: ClusterRow[] }) {
  const { t } = useTranslation('results');
  const [all, setAll] = useState(false);
  const { first, more } = splitRows(items);
  const shown = all ? [...first, ...more] : first;
  return (
    <>
      {shown.map((r, i) => <Row key={r.rowKey ?? `${r.title}-${i}`} row={r} />)}
      {more.length > 0 && (
        <div className="border-t border-stroke-subtle px-4 py-3 lg:px-6">
          <button
            type="button"
            data-testid="more-checks"
            aria-expanded={all}
            onClick={() => setAll((v) => !v)}
            className="text-body-sm font-semibold text-fg-brand underline-offset-2 hover:underline"
          >
            {all ? t('moreChecks.hide') : t('moreChecks.show', { count: more.length })}
          </button>
        </div>
      )}
    </>
  );
}

/** Was an einer Zeile noch zu klaeren ist, in Worten — fuer die Einordnung
 *  ("Likely applies. Still to clarify: …"). Eine Lagerzeile bringt ihre
 *  offenen Punkte fertig mit; fehlt uns die Quelle, ist das keine Frage an
 *  den Nutzer. */
export function clarifyOf(row: Pick<ClusterRow, 'decides' | 'storage' | 'noSource'>, t: (k: string, o?: Record<string, unknown>) => string): string[] {
  if (row.storage) return row.storage.open;
  if (row.noSource) return [];
  return row.decides.map((k) => t(`why.ask.${k}`, { defaultValue: k }));
}

/** Die fachliche Einordnung einer Zeile in einem Satz. Sie sagt, ob die
 *  Pflicht greift — nicht, wie weit der Nutzer mit ihr ist (Beta-Feedback EPR
 *  A2). Bei einer geplanten Taetigkeit haengt sie am Start, nicht an heute. */
export function classificationOf(row: Pick<ClusterRow, 'evidence' | 'phase' | 'decides' | 'storage' | 'noSource'>, t: (k: string, o?: Record<string, unknown>) => string): { label: string; clarify: string } {
  const label = t(`classification.${row.phase === 'planned' ? 'planned' : 'current'}.${row.evidence}`);
  const open = row.evidence === 'confirmed' ? [] : clarifyOf(row, t);
  return { label, clarify: open.length ? `${t('classification.clarify')} ${open.join('; ')}.` : '' };
}

const TABLE_HEAD = 'hidden grid-cols-[100px_1fr_120px_110px] gap-4 border-t border-stroke-subtle px-6 py-3 text-body-3xs font-semibold uppercase tracking-[0.1em] text-fg-tertiary lg:grid';

function TableHead({ className = 'bg-surface-secondary' }: { className?: string }) {
  const { t } = useTranslation('results');
  return (
    <div className={`${TABLE_HEAD} ${className}`}>
      <span>{t('table.priority')}</span>
      <span>{t('table.obligation')}</span>
      <span>{t('table.market')}</span>
      <span>{t('table.due')}</span>
    </div>
  );
}

function SectionCard({ section, rows, defaultOpen }: { section: SectionKey; rows: ClusterRow[]; defaultOpen: boolean }) {
  const { t } = useTranslation('results');
  return (
    <DisclosureCard
      testId={`section-${section}`}
      title={t(`sections.${section}.title`)}
      count={rows.length}
      sub={t(`sections.${section}.sub`)}
      defaultOpen={defaultOpen}
    >
      <TableHead />
      <SectionRows items={rows} />
    </DisclosureCard>
  );
}

/** Der "Gradient" des Projekts (CLAUDE.md) als Token `bg-gradient-stage`: er
 *  hebt die geplanten Massnahmen ab, ohne sie dringlicher zu machen als die
 *  heutigen, und bringt seine Dark-Mode-Fassung mit. */
export const PLANNED_SURFACE = 'bg-gradient-stage';

/** Worauf die Hauptkarte beruht. 'answers': der Nutzer hat keinen Bereich
 *  gewaehlt ("I'm not sure what I need") — dann waere "Ihre Auswahl" falsch;
 *  die Karte heisst "Was aus Ihren Antworten folgt" (Fachpruefung,
 *  12.12.2026). Gastansicht, angemeldete Ansicht und PDF lesen dasselbe. */
export type SelectionBasis = 'areas' | 'answers';
export const SelectionBasisContext = createContext<SelectionBasis>('areas');
/** Die Textschluessel der Hauptkarte je Grundlage. */
export function chosenCopy(basis: SelectionBasis): { title: string; sub: string; currentSub: string } {
  return basis === 'answers'
    ? { title: 'sections.fromAnswers.title', sub: 'sections.fromAnswers.sub', currentSub: 'sections.fromAnswers.currentSub' }
    : { title: 'sections.chosen.title', sub: 'sections.chosen.sub', currentSub: 'sections.current.sub' };
}

/** "Ihre Auswahl": die gewaehlten Leistungen als eine Card, darin klar
 *  getrennt, was heute gilt und was vor einem geplanten Start stehen sollte
 *  (Redesign nach Beta-Feedback, 12.12.2026). Immer offen — das ist der
 *  Einstieg der Karte. */
function ChosenCard({ current, planned }: { current: ClusterRow[]; planned: ClusterRow[] }) {
  const { t } = useTranslation('results');
  const copy = chosenCopy(useContext(SelectionBasisContext));
  const head = (key: 'current' | 'planned', n: number) => (
    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 px-4 pb-3 pt-5 lg:px-6">
      <h3 className="m-0 font-copy text-[1.0625rem] font-semibold leading-tight text-fg">{t(`sections.${key}.title`)}</h3>
      <span className="rounded-full bg-surface px-2 py-0.5 text-body-3xs font-semibold text-fg-brand ring-1 ring-stroke-subtle">{n}</span>
      <p className="m-0 basis-full text-body-2xs text-fg-secondary">{t(key === 'current' ? copy.currentSub : `sections.${key}.sub`)}</p>
    </div>
  );
  return (
    <section data-testid="section-chosen" className="overflow-hidden rounded-xl border border-stroke-subtle bg-surface">
      <div className="px-4 py-4 lg:px-6">
        <h2 className="m-0 flex items-center gap-2.5">
          <span className="font-copy text-[1.25rem] font-bold leading-tight text-fg">{t(copy.title)}</span>
          <span className="rounded-full bg-brand-light px-2 py-0.5 text-body-3xs font-semibold text-fg-brand">{current.length + planned.length}</span>
        </h2>
        <p className="m-0 mt-0.5 text-body-2xs text-fg-secondary">{t(copy.sub)}</p>
      </div>
      {current.length > 0 && (
        <div data-testid="section-current" className="border-t border-stroke-subtle">
          {head('current', current.length)}
          <TableHead />
          <SectionRows items={current} />
        </div>
      )}
      {planned.length > 0 && (
        <div data-testid="section-planned" className={`border-t border-stroke-subtle ${PLANNED_SURFACE}`}>
          {head('planned', planned.length)}
          <TableHead className="bg-transparent" />
          <SectionRows items={planned} />
        </div>
      )}
    </section>
  );
}

/** Die Abschnitte der Risk Map (lib/riskMapSections): zuerst "Ihre Auswahl"
 *  — heute, dann geplant —, danach was ausserhalb der Auswahl liegt, was erst
 *  spaeter gilt, und zuletzt, was noch offen ist. Ein Abschnitt ohne Zeilen
 *  erscheint nicht. Dieselbe Ordnung haben die angemeldete Ansicht und das
 *  PDF. */
export function ObligationClusters({ rows }: { rows: ClusterRow[] }) {
  const sections = bySection(rows);
  const of = (k: SectionKey) => sections.find((s) => s.key === k)?.items ?? [];
  const current = of('current'), planned = of('planned');
  const hasChosen = current.length + planned.length > 0;
  const rest = sections.filter((s) => s.key !== 'current' && s.key !== 'planned');
  return (
    <div className="flex flex-col gap-4">
      {hasChosen && <ChosenCard current={current} planned={planned} />}
      {/* Ohne gewaehlte Leistung steht der erste Abschnitt offen — sonst
          stuende eine scheinbar leere Seite da. */}
      {rest.map((s, i) => (
        <SectionCard key={s.key} section={s.key} rows={s.items} defaultOpen={!hasChosen && i === 0} />
      ))}
    </div>
  );
}


/** Wizard-Antworten, die eine offene Angabe klaeren (factsFromAnswers in der
 *  Engine), je Frage. Der Hinweis (5B) verspricht "one answer settles N" —
 *  gezaehlt wird deshalb die EINE Frage, die am meisten klaert, nie die Summe
 *  ueber mehrere Fragen (Nutzer-Entscheid 24.10.2026). */
export const WIZARD_ANSWERABLE = new Set(['consumer_sales', 'business_sales', 'online_sales']);

type AnswerContext = {
  /** Der Knopf erreicht die Wizard-v1a-Fragen. Seit 24.10.2026 tun das
   *  Wizard und Antworten-Schublade; false bleibt fuer einen Weg, der nur
   *  Maerkte, Taetigkeit und Bereiche kennt. */
  fullWizard?: boolean;
  /** Das Profil, mit dem gesucht wurde. */
  profile?: {
    categories?: string[];
    details?: { establishment?: string[]; offering?: string[]; customers?: string; channels?: string[] };
  } | null;
};

/** Eine Antwort, die die Frage offen laesst: nichts gewaehlt, "Not sure" oder
 *  "Still deciding". Nur dann kann dieselbe Frage noch etwas klaeren. */
const OPEN_ANSWER = new Set(['', 'not-sure', 'deciding']);
const leftOpen = (answers: readonly string[] | undefined) => !answers?.length || answers.every((a) => OPEN_ANSWER.has(a));

/** Die Wizard-Frage, die einen Fakt klaert — damit "Add answer" genau sie oeffnet. */
export type AnswerStep = 'customers' | 'offering' | 'establishment' | 'eprProducts';
type Question = { facts: Set<string>; step: AnswerStep };

function answerableQuestions({ fullWizard = false, profile }: AnswerContext): Question[] {
  // Eine Frage zaehlt nur, solange ihre Antwort offen ist. Ist sie
  // beantwortet und eine Pflicht bleibt trotzdem offen, klaert dieselbe Frage
  // sie nicht mehr — der Hinweis stuende sonst fuer immer da und fuehrte zu
  // einer Frage, die der Nutzer schon beantwortet hat (Feedback 10.12.2026).
  // Ohne Profil ist nichts bekannt, also ist alles offen.
  const d = profile?.details;
  const questions: Question[] = [];
  // Kundengruppe und Vertriebskanal stehen auf derselben Seite.
  if (!d || leftOpen(d.customers ? [d.customers] : []) || leftOpen(d.channels)) questions.push({ facts: WIZARD_ANSWERABLE, step: 'customers' });
  if (!fullWizard) return questions;
  // Angebot (S04).
  if (!d || leftOpen(d.offering)) questions.push({ facts: new Set(['physical_goods']), step: 'offering' });
  // Sitz (S03) nur, solange er offen ist: bei teilweiser Ueberdeckung bleibt
  // der Fakt nach der Antwort unbekannt, der Hinweis stuende fuer immer da.
  if (!profile?.details?.establishment?.length) questions.push({ facts: new Set(['established_in_market']), step: 'establishment' });
  // EPR 1/2 stellt der Wizard nur mit EPR & Packaging.
  if (profile?.categories?.includes('product-packaging')) questions.push({ facts: new Set(['electronics', 'batteries']), step: 'eprProducts' });
  return questions;
}

/** Wie viele Pflichten die eine Antwort klaeren wuerde, die am meisten klaert. */
export function settledByWizard(rows: ClusterRow[], ctx: AnswerContext = {}): number {
  return bestWizardQuestion(rows, ctx).count;
}

/** Die eine Frage, deren Antwort am meisten klaert, und wie viele Pflichten sie klaert. */
export function bestWizardQuestion(rows: ClusterRow[], ctx: AnswerContext = {}): { count: number; step: AnswerStep | null } {
  const pending = rows.filter((r) => r.evidence !== 'confirmed');
  let best: { count: number; step: AnswerStep | null } = { count: 0, step: null };
  for (const q of answerableQuestions(ctx)) {
    const count = pending.filter((r) => r.decides.some((k) => q.facts.has(k))).length;
    if (count > best.count) best = { count, step: q.step };
  }
  return best;
}

/** 5A (Canvas-Wahl 28.11.2026): je Bereich die eine Frage, die dort am meisten
 *  klaert. Ein Bereich erscheint nur, wenn eine Frage des heutigen Wizards
 *  dort wirklich etwas klaert — sonst waere "Answer the remaining questions"
 *  ein leeres Versprechen. Reihenfolge: was am meisten klaert, zuerst. */
export function areaHints(rows: ClusterRow[], ctx: AnswerContext = {}): Array<{ area: string; count: number; step: AnswerStep }> {
  const byArea = new Map<string, ClusterRow[]>();
  for (const r of rows) if (r.area) byArea.set(r.area, [...(byArea.get(r.area) ?? []), r]);
  const out: Array<{ area: string; count: number; step: AnswerStep }> = [];
  for (const [area, list] of byArea) {
    const best = bestWizardQuestion(list, ctx);
    if (best.count > 0 && best.step) out.push({ area, count: best.count, step: best.step });
  }
  return out.sort((a, b) => b.count - a.count);
}
