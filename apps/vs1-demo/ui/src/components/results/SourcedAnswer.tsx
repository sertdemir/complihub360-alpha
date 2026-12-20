import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink } from 'lucide-react';
import type { FreeTextIntent } from '../../lib/freeTextIntent';
import { fetchEyFacts } from '../../lib/eyFacts';
import {
  eyCountryCode, planSource, resolveSource,
  type EyFact, type SourceOutcome, type SourcePlan,
} from '../../lib/sourceAnswer';
import { FreeTextAnswerText } from './FreeTextAnswer';

// ─── Erste Antwort mit Fundstelle — nur Testansicht (Fachpruefung 19.12.2026) ─
//
// Freigabe der Fachpruefung fuer die Umsetzung in Beta, NICHT fuer die
// Veroeffentlichung: Diese Komponente rendert nur, wenn der Aufrufer die
// Testansicht bestaetigt hat (Test-Build + ?rulepreview=1 + Testkonto).
// Zusaetzlich zeigt sie, welche Quelle gewaehlt wurde und warum.
//
// Die EY-Abfrage schickt nur Landescode und Faktenschluessel an Supabase —
// nie den Freitext. Die Tabelle ist oeffentlich lesbar (RLS: SELECT true);
// gelesen wird ohne Sitzung (lib/eyFacts.ts).

type EyState = { key: string; rows: EyFact[] | null; unavailable: boolean };

/** Zeilen gehoeren zu genau einem Plan (Land + Schluessel). Solange fuer den
 *  aktuellen Plan noch keine Antwort da ist, gilt er als ladend — nie werden
 *  die Zeilen der vorigen Frage gegen die neue gelesen (bis 521346fa zeigte
 *  das kurz "keine passende Zeile"). */
function useEyFacts(plan: SourcePlan): { rows: EyFact[] | null; unavailable: boolean; loading: boolean } {
  const key = plan.kind === 'ey' ? `${plan.country}:${plan.factKeys.join(',')}` : '';
  const [state, setState] = useState<EyState>({ key: '', rows: null, unavailable: false });
  useEffect(() => {
    if (plan.kind !== 'ey') return;
    const ctl = new AbortController();
    fetchEyFacts(plan.country, plan.factKeys, ctl.signal)
      .then((rows) => { if (!ctl.signal.aborted) setState({ key, rows, unavailable: false }); })
      .catch(() => { if (!ctl.signal.aborted) setState({ key, rows: null, unavailable: true }); });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (plan.kind !== 'ey') return { rows: null, unavailable: false, loading: false };
  if (state.key !== key) return { rows: null, unavailable: false, loading: true };
  return { rows: state.rows, unavailable: state.unavailable, loading: false };
}

function useCountryName() {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || 'en';
  return (code: string) => {
    try { return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code; } catch { return code; }
  };
}

export function SourcedAnswer({ intent, query = '' }: { intent: FreeTextIntent; query?: string }) {
  const plan = useMemo(() => planSource(intent, { includeDrafts: true, query }), [intent, query]);
  const { rows, unavailable, loading } = useEyFacts(plan);
  if (loading) return <FreeTextAnswerText intent={intent} />;
  const outcome = resolveSource(plan, rows, unavailable);
  return (
    <div data-testid="sourced-answer" data-source={outcome.kind}>
      <SourcedBody intent={intent} outcome={outcome} />
      <SourcePreviewPanel outcome={outcome} />
    </div>
  );
}

function SourcedBody({ intent, outcome }: { intent: FreeTextIntent; outcome: SourceOutcome }) {
  const { t, i18n } = useTranslation('results');
  const country = useCountryName();
  const lang = (i18n.resolvedLanguage || 'en').startsWith('de') ? 'de' : 'en';

  if (outcome.kind === 'ey') {
    const name = country(outcome.country);
    return (
      <div>
        <p className="text-body leading-relaxed text-fg">{t('freeText.source.eyIntro', { country: name })}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-body leading-relaxed text-fg">
          {outcome.facts.map((f) => (
            <li key={f.fact_key}>
              <span className="font-semibold">{t(`freeText.source.fact.${f.fact_key}`)}:</span> {readableValue(f.value_text, t)}
            </li>
          ))}
        </ul>
        <p className="mt-1 text-body-2xs text-fg-tertiary">{t('freeText.source.eyValueNote')}</p>
        <p className="mt-3 text-body leading-relaxed text-fg">
          {t('freeText.source.missing', {
            missing: t(`freeText.source.eyMissing.${outcome.service === 'vat_registration' && outcome.establishment ? 'vat_registration_known' : outcome.service}`, { country: name }),
          })}
        </p>
        <p className="mt-2 text-body-xs text-fg-secondary">
          {t('freeText.source.eyCitation', { country: name, page: outcome.page ?? '–' })}
        </p>
        <p className="mt-2 text-body-xs leading-relaxed text-fg-tertiary">{t('freeText.limit')}</p>
      </div>
    );
  }

  if (outcome.kind === 'registry') {
    const text = outcome.hit.card.text[lang];
    return (
      <div>
        <p className="text-body leading-relaxed text-fg">{text.point}</p>
        <p className="mt-3 text-body leading-relaxed text-fg">{t('freeText.source.missing', { missing: text.missing })}</p>
        <div className="mt-3 text-body-xs text-fg-secondary">
          <span>{t('freeText.source.cardCitation')}</span>
          <ul className="mt-1 space-y-1">
            {outcome.hit.card.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-fg-brand underline-offset-2 hover:underline">
                  {s.label} <ExternalLink size={12} />
                </a>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-2 text-body-xs leading-relaxed text-fg-tertiary">{t('freeText.limit')}</p>
      </div>
    );
  }

  // US Sales Tax: zuerst der Bundesstaat, keine allgemeine Schwelle.
  const usState = outcome.steps.includes('us_state_missing') ? 'askState'
    : outcome.steps.includes('us_state_no_source') ? 'stateNoSource' : null;
  return (
    <div>
      <FreeTextAnswerText intent={intent} />
      <p className="mt-2 text-body-sm leading-relaxed text-fg-secondary">{t(usState ? `freeText.source.${usState}` : 'freeText.source.noSource')}</p>
    </div>
  );
}

/** "None" aus dem Guide in verstaendliche Worte; alles andere im Wortlaut. */
function readableValue(value: string, t: (k: string) => string): string {
  const v = value.trim();
  if (/^none$/i.test(v)) return t('freeText.source.valueNone');
  if (/^none \(small businesses/i.test(v)) return t('freeText.source.valueNoneSmall');
  return v;
}

/** Fuer den Nachtest: gewaehlte Quelle und die Stufen davor. */
function SourcePreviewPanel({ outcome }: { outcome: SourceOutcome }) {
  const { t, i18n } = useTranslation('results');
  const lang = i18n.resolvedLanguage || 'en';
  const line = outcome.kind === 'ey'
    ? t('freeText.source.preview.ey', { country: eyCountryCode(outcome.country), page: outcome.page ?? '–', keys: outcome.facts.map((f) => f.fact_key).join(', ') })
    : outcome.kind === 'registry'
      ? t('freeText.source.preview.registry', {
        id: outcome.hit.card.id, authority: outcome.hit.card.authority, country: outcome.hit.country, checked: outcome.hit.card.checked,
      })
      : t('freeText.source.preview.none');
  return (
    <div className="mt-4 rounded-lg border border-dashed border-stroke bg-surface px-4 py-3 text-body-2xs text-fg-secondary" data-testid="source-preview">
      <p className="font-bold uppercase tracking-[0.08em] text-fg-tertiary">{t('freeText.source.preview.title')}</p>
      <p className="mt-1 font-semibold text-fg">{line}</p>
      <ol className="mt-1 list-decimal pl-4">
        {outcome.steps.map((s) => <li key={s}>{t(`freeText.source.preview.step.${s}`)}</li>)}
      </ol>
      {outcome.kind === 'registry' && outcome.hit.card.status === 'draft' && (
        <p className="mt-1">{t('freeText.source.preview.draft')}</p>
      )}
      {outcome.kind === 'registry' && !lang.startsWith('de') && !lang.startsWith('en') && (
        <p className="mt-1">{t('freeText.source.preview.langNote')}</p>
      )}
    </div>
  );
}
