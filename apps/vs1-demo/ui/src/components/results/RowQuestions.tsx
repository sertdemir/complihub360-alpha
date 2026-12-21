import { createContext, useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { EPR_DE_QUESTIONS, VAT_ROUTE } from '@complihub/compliance-engine';
import { countryName } from '../../lib/countries';
import { Button } from '../ui/Button';
import { SECTION_TITLE } from '../ui/PageHeader';

/** Die Rueckfragen an der Zeile (Entscheidung des Nutzers, 06.12.2026): Was
 *  eine einzelne Pflicht noch entscheidet, wird dort gefragt, wo sie steht —
 *  nicht als weitere Wizard-Schritte. Die Seite stellt bereit, was schon
 *  beantwortet ist und wie gespeichert wird; ohne sie zeigt die Zeile keine
 *  Frage (PDF, Vorschau, Stories). */
export type RowAnswers = {
  /** `details.ruleInputs` der Auswertung — fuer das Korrigieren einer Antwort. */
  inputs: Record<string, string>;
  /** Speichert eine Antwort und rechnet die Risk Map neu. */
  save: (id: string, value: string) => Promise<void>;
  /** Jede Frage steht nur an der ersten Zeile, die sie stellt. */
  firstRowFor: Record<string, string>;
};
export const RowAnswersContext = createContext<RowAnswers | null>(null);

/** Welche Zeile eine Frage traegt: die erste in der Reihenfolge der Karte. */
export function firstRowsFor(rows: Array<{ ask?: string[]; answered?: string[]; rowKey?: string; title: string }>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rows) for (const k of [...(r.ask ?? []), ...(r.answered ?? [])]) if (!(k in out)) out[k] = r.rowKey ?? r.title;
  return out;
}

/** Eine Rueckfrage, wie die Zeile sie braucht: wohin die Antwort geht, welche
 *  Texte sie traegt und welche Optionen sie hat. Zwei Quellen: die Fragen zur
 *  deutschen Verpackungs-EPR und der Versandweg je Markt (`ships_from@FR`,
 *  Vorgabe der Mitgruenderin, 08.12.2026). */
type Asked = { id: string; i18n: string; options: readonly string[]; multi: boolean; exclusive: readonly string[]; country?: string };
/** Die Reihenfolge, in der die Mitgruenderin die Antworten genannt hat. */
const ROUTE_OPTIONS = ['eu_stock', 'non_eu', 'both', 'not_sure'] as const;
export const routeKey = (country: string) => `ships_from@${country}`;
function asked(k: string): Asked | null {
  if (k in EPR_DE_QUESTIONS) { const q = EPR_DE_QUESTIONS[k as keyof typeof EPR_DE_QUESTIONS]; return { id: q.id, i18n: k, options: q.options, multi: q.multi, exclusive: q.exclusive }; }
  const m = /^ships_from@([A-Z]{2})$/.exec(k);
  return m ? { id: `${VAT_ROUTE}@${m[1]}`, i18n: 'ships_from', options: ROUTE_OPTIONS, multi: false, exclusive: [], country: m[1] } : null;
}

function Question({ k, initial = [] }: { k: string; initial?: string[] }) {
  const { t, i18n } = useTranslation('results');
  const ctx = useContext(RowAnswersContext)!;
  const q = asked(k)!;
  const vars = q.country ? { country: countryName(q.country, i18n.language) } : undefined;
  const [picked, setPicked] = useState<string[]>(initial);
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const toggle = (v: string) => setPicked((prev) => {
    if (prev.includes(v)) return prev.filter((x) => x !== v);
    if (!q.multi || q.exclusive.includes(v)) return [v];
    return [...prev.filter((x) => !q.exclusive.includes(x)), v];
  });
  const save = async () => {
    if (!picked.length || state === 'busy') return;
    setState('busy');
    try { await ctx.save(q.id, q.options.filter((o) => picked.includes(o)).join(',')); }
    catch { setState('error'); }
  };
  return (
    <fieldset className="mt-3 rounded-md border border-stroke-subtle bg-surface px-3.5 py-3" data-testid={`row-question-${k}`}>
      <legend className="sr-only">{t(`rowAsk.q.${q.i18n}.title`, vars)}</legend>
      <p className="text-body-sm font-semibold text-fg">{t(`rowAsk.q.${q.i18n}.title`, vars)}</p>
      <p className="mt-0.5 text-body-2xs leading-relaxed text-fg-secondary">
        {t(`rowAsk.q.${q.i18n}.help`, vars)}{q.multi ? ` ${t('rowAsk.multi')}` : ''}
      </p>
      <div className="mt-2.5 flex flex-col gap-1.5">
        {q.options.map((o) => {
          const on = picked.includes(o);
          return (
            <button
              key={o}
              type="button"
              role={q.multi ? 'checkbox' : 'radio'}
              aria-checked={on}
              onClick={() => toggle(o)}
              className={`flex min-h-[44px] items-center gap-2.5 rounded-md border px-3 py-2 text-left text-body-sm transition-colors ${on ? 'border-brand bg-brand-light text-fg' : 'border-stroke-subtle bg-surface text-fg hover:border-stroke'}`}
            >
              <span aria-hidden className={`flex h-4 w-4 shrink-0 items-center justify-center border ${q.multi ? 'rounded-[4px]' : 'rounded-full'} ${on ? 'border-brand bg-brand text-fg-on-brand' : 'border-stroke'}`}>
                {on && <Check size={11} strokeWidth={3} />}
              </span>
              <span>{t(`rowAsk.q.${q.i18n}.opt.${o}`)}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={save} disabled={!picked.length || state === 'busy'}>
          {state === 'busy' ? t('rowAsk.saving') : t('rowAsk.save')}
        </Button>
        {state === 'error' && <span role="alert" className="text-body-2xs text-fg-error">{t('rowAsk.error')}</span>}
      </div>
    </fieldset>
  );
}

/** Eine beantwortete Frage: die Antwort steht da und laesst sich aendern. */
function Answered({ k }: { k: string }) {
  const { t, i18n } = useTranslation('results');
  const ctx = useContext(RowAnswersContext)!;
  const [edit, setEdit] = useState(false);
  const q = asked(k)!;
  const vars = q.country ? { country: countryName(q.country, i18n.language) } : undefined;
  const given = (ctx.inputs[q.id] ?? '').split(',').filter((v) => q.options.includes(v));
  if (edit) return <Question k={k} initial={given} />;
  return (
    <p className="mt-2 text-body-2xs leading-relaxed text-fg-secondary" data-testid={`row-answer-${k}`}>
      <span className="font-semibold text-fg">{t(`rowAsk.q.${q.i18n}.short`, vars)}:</span>{' '}
      {given.map((v) => t(`rowAsk.q.${q.i18n}.opt.${v}`)).join(' · ')}{' '}
      <button type="button" onClick={() => setEdit(true)} className="font-semibold text-fg-brand underline underline-offset-2 hover:text-brand">
        {t('rowAsk.change')}
      </button>
    </p>
  );
}

export function RowQuestions({ row }: { row: { ask?: string[]; answered?: string[]; rowKey?: string; title: string } }) {
  const ctx = useContext(RowAnswersContext);
  if (!ctx) return null;
  const here = (k: string) => asked(k) !== null && ctx.firstRowFor[k] === (row.rowKey ?? row.title);
  const open = (row.ask ?? []).filter(here);
  const done = (row.answered ?? []).filter(here);
  if (!open.length && !done.length) return null;
  return (
    <div data-testid="row-questions">
      {done.map((k) => <Answered key={k} k={k} />)}
      {/* Eine Frage nach der anderen: die naechste erscheint nach dem Speichern. */}
      {open.slice(0, 1).map((k) => <Question key={k} k={k} />)}
    </div>
  );
}

/** Der Versandweg je Markt, sichtbar ueber den Abschnitten (Vorgabe der
 *  Mitgruenderin, 09.12.2026): Die Aufforderung haengt an keiner Zeile, weil
 *  die Zeilen zu Einfuhr und Union OSS erst mit der Antwort entstehen. Je
 *  betroffenem Markt eine Aufforderung; "Nicht sicher" bleibt als offen
 *  erkennbar und sieht nie aus, als sei geklaert, dass keine Regel greift. */
export function RouteQuestions({ route }: { route?: { ask: string[]; answered: string[] } }) {
  const { t, i18n } = useTranslation('results');
  const ctx = useContext(RowAnswersContext);
  const [open, setOpen] = useState<string | null>(null);
  if (!ctx || !route || (!route.ask.length && !route.answered.length)) return null;
  const name = (c: string) => countryName(c, i18n.language);
  const unsure = (c: string) => ctx.inputs[`${VAT_ROUTE}@${c}`] === 'not_sure';
  return (
    <section className="mb-6 rounded-xl border border-stroke-subtle bg-surface px-4 py-5 lg:px-6" data-testid="route-questions" aria-label={t('route.title')}>
      <h3 className={SECTION_TITLE}>{t('route.title')}</h3>
      <p className="mt-0.5 text-body-sm text-fg-secondary">{t('route.sub')}</p>
      <ul className="mt-3 flex flex-col gap-3">
        {route.ask.map((c) => (
          <li key={c} data-testid={`route-ask-${c}`}>
            {open === c ? <Question k={routeKey(c)} /> : (
              <button type="button" onClick={() => setOpen(c)} className="inline-flex min-h-[44px] items-center text-body-sm font-semibold text-fg-brand underline underline-offset-2 hover:text-brand">
                {t('route.confirm', { country: name(c) })}
              </button>
            )}
          </li>
        ))}
        {route.answered.map((c) => (
          <li key={c} data-testid={`route-answered-${c}`}>
            {unsure(c) && <p className="text-body-sm font-semibold text-fg" data-testid={`route-open-${c}`}>{t('route.stillOpen', { country: name(c) })}</p>}
            <Answered k={routeKey(c)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
