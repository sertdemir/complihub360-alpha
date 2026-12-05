import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { RiskBadge, type RiskLevel } from '../ui/RiskBadge';
import { DisclosureCard } from './DisclosureCard';
import { PRIORITY_EN, priorityOf } from '../../lib/priority';

// ─── Risk Map · Pflichten nach Beleg (Wizard-Audit F1) ───────────────────────
// Canvas-Wahl 1C · 2B · 3C · 4A · 5B (23.10.2026), Figma Screens-Datei,
// Seite "Risk Map Stufen F1", Rahmen 3881:6782.
//
// Drei Cards statt einer Tabelle mit Status-Spalte: die Stufe steht im
// Klartext im Kartenkopf (1C), je Pflicht erklaert "Why is this here?", was
// sie traegt und was noch entscheidet (2B). Jede Card klappt auf und zu; die
// offenen Pflichten sind anfangs zu — sie sind noch keine Aussage ueber den
// Nutzer, nur ueber den gewaehlten Bereich.

export type EvidenceState = 'confirmed' | 'likely' | 'open';

export type ClusterRow = {
  title: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  market: string;
  due: string;
  dueSub: string;
  sourceLabel?: string;
  sourceUrl?: string;
  law?: string;
  noSource?: boolean;
  /** Geprueft, weil das Unternehmen dort seinen Sitz hat — kein Absatzmarkt. */
  seat?: boolean;
  penalty?: string;
  radar?: boolean;
  evidence: EvidenceState;
  supports: string[];
  decides: string[];
  /** Bereich nicht gewaehlt — die Engine hat ihn fuer die Maerkte aufgefuellt. */
  outside?: boolean;
  /** Bereich als Wizard-Slug ('tax-vat' …) — 5A gruppiert den Hinweis danach. */
  area?: string;
  /** Eindeutig je Zeile; derselbe Titel kann je Land einmal vorkommen. */
  rowKey?: string;
  /** Geplante Taetigkeit — die Begruendung sagt dann "Sie planen". */
  phase?: 'current' | 'planned';
  /** Ein lagerbezogener Check aus einer freigegebenen Lagerregel. Seine
   *  Begruendung kommt fertig aus der Regel: Erklaerung, was noch offen ist,
   *  und die Ausnahme, die das Ergebnis bestimmt hat. */
  storage?: {
    explanation: string; open: string[]; exception?: string; note?: string; guidance?: boolean;
    /** Alle Quellen der Regel, wenn es mehr als eine gibt (VAT-Regeln). */
    sources?: Array<{ label: string; url: string }>;
    /** Die Zeile stammt aus einer nicht freigegebenen Regel (Testansicht). */
    preview?: string;
  };
};

const ORDER: EvidenceState[] = ['confirmed', 'likely', 'open'];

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
        <p>{row.storage.explanation}</p>
        {row.storage.exception && <p className="mt-1">{row.storage.exception}</p>}
        {row.storage.open.length > 0 && (
          <p className="mt-1">
            <span className="font-semibold">{t('why.decides')}</span> {row.storage.open.join('; ')}.
          </p>
        )}
        {/* Ein Hinweis neben dem Ergebnis (z. B. Marktplatz): aendert den Status nicht. */}
        {row.storage.note && <p className="mt-1" data-testid="storage-note">{row.storage.note}</p>}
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
      {row.supports.filter((k) => k !== 'eu_market').length === 0 ? (
        <p>{row.outside ? t('why.nothingYet') : t('why.onlyArea')}</p>
      ) : (
        <p>
          <span className="font-semibold">{t('why.supports')}</span> {facts(row.supports)}.
        </p>
      )}
      {row.decides.length > 0 && (
        <p className="mt-1">
          <span className="font-semibold">{t('why.decides')}</span> {join(row.decides, 'why.ask')}.
        </p>
      )}
      {/* Uns fehlt die Quelle: fehlende Abdeckung, keine Frage an den Nutzer. */}
      {row.noSource && <p className="mt-1 text-fg-secondary" data-testid="why-no-coverage">{t('why.noCoverage')}</p>}
    </div>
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
        <RiskBadge level={row.severity as RiskLevel} styleVariant="soft" size="sm">
          {t(`priority.${priorityOf(row.severity)}`, { defaultValue: PRIORITY_EN[priorityOf(row.severity)] })}
        </RiskBadge>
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
          ) : row.noSource ? <span className="italic text-fg-tertiary">{row.law}</span> : row.law}
          {/* Nationale Fundstelle als Text, der EU-Rechtsakt dahinter als Link. */}
          {row.sourceUrl && row.law && <span className="ml-1.5 text-fg-secondary">· {row.law}</span>}
          {(row.sourceUrl || row.law) && row.penalty && <span className="hidden lg:inline"> · </span>}
          {row.penalty && <span className="mt-0.5 block text-fg-tertiary lg:mt-0 lg:inline">{row.penalty}</span>}
        </span>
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
      </span>
      <span className="col-start-1 row-start-3 border-t border-stroke-subtle pt-2.5 text-body-sm text-fg-secondary lg:col-start-auto lg:row-start-auto lg:border-0 lg:pt-0">{row.market}</span>
      <span className="col-start-2 row-start-3 border-t border-stroke-subtle pt-2.5 text-right lg:col-start-auto lg:row-start-auto lg:border-0 lg:pt-0 lg:text-left">
        <span className="text-body-sm font-semibold text-fg lg:block">{row.due}</span>
        {row.dueSub && <span className="ml-1.5 text-body-2xs text-fg-tertiary lg:ml-0 lg:block">{row.dueSub}</span>}
      </span>
    </div>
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
  if (rest.length === 0 && chosen.length > FIRST_ROWS * 2) return { first: chosen.slice(0, FIRST_ROWS), more: chosen.slice(FIRST_ROWS) };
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

function ClusterCard({ state, rows, defaultOpen }: { state: EvidenceState; rows: ClusterRow[]; defaultOpen: boolean }) {
  const { t } = useTranslation('results');
  const now = rows.filter((r) => !r.radar);
  const radar = rows.filter((r) => r.radar);
  const sections = radar.length
    ? [{ key: 'now', label: t('groups.now', { defaultValue: 'Now' }), items: now }, { key: 'radar', label: t('groups.radar', { defaultValue: 'On the radar' }), items: radar }].filter((s) => s.items.length)
    : [{ key: 'all', label: '', items: rows }];
  return (
    <DisclosureCard
      testId={`cluster-${state}`}
      title={t(`clusters.${state}.title`)}
      count={rows.length}
      sub={t(`clusters.${state}.sub`)}
      defaultOpen={defaultOpen}
    >
      <div className="hidden grid-cols-[100px_1fr_120px_110px] gap-4 border-t border-stroke-subtle bg-surface-secondary px-6 py-3 text-body-3xs font-semibold uppercase tracking-[0.1em] text-fg-tertiary lg:grid">
        <span>{t('table.priority')}</span>
        <span>{t('table.obligation')}</span>
        <span>{t('table.market')}</span>
        <span>{t('table.due')}</span>
      </div>
      {sections.map((s) => (
        <div key={s.key}>
          {s.label && (
            <div className="flex items-baseline gap-2 border-t border-stroke-subtle bg-surface-secondary/40 px-4 py-2.5 lg:px-6">
              <span className="text-body-3xs font-semibold uppercase tracking-[0.1em] text-fg-secondary">{s.label}</span>
              <span className="text-body-3xs text-fg-tertiary">{s.items.length}</span>
            </div>
          )}
          <SectionRows items={s.items} />
        </div>
      ))}
    </DisclosureCard>
  );
}

/** Die drei Cards; eine Stufe ohne Pflichten erscheint nicht. */
export function ObligationClusters({ rows }: { rows: ClusterRow[] }) {
  // Die offene Card ist anfangs zu — ausser sie ist die einzige; sonst stuende
  // eine scheinbar leere Seite da.
  const onlyOpen = rows.every((r) => r.evidence === 'open');
  return (
    <div className="flex flex-col gap-4">
      {ORDER.map((s) => {
        const items = rows.filter((r) => r.evidence === s);
        return items.length ? <ClusterCard key={s} state={s} rows={items} defaultOpen={s !== 'open' || onlyOpen} /> : null;
      })}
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
  profile?: { categories?: string[]; details?: { establishment?: string[] } } | null;
};

/** Die Wizard-Frage, die einen Fakt klaert — damit "Add answer" genau sie oeffnet. */
export type AnswerStep = 'customers' | 'offering' | 'establishment' | 'eprProducts';
type Question = { facts: Set<string>; step: AnswerStep };

function answerableQuestions({ fullWizard = false, profile }: AnswerContext): Question[] {
  const questions: Question[] = [{ facts: WIZARD_ANSWERABLE, step: 'customers' }];
  if (!fullWizard) return questions;
  // Angebot (S04) fragt der Wizard immer.
  questions.push({ facts: new Set(['physical_goods']), step: 'offering' });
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
