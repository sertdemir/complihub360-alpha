import { useTranslation } from 'react-i18next';
import { SLUG_TO_I18N } from '../../lib/requestContext';
import { qAnswerLabel, qStep, qTitle } from '../home/wizardDomainCards';

// ─── Gewuenschte Unterstuetzung je Bereich (Question Bank, Build 1) ─────────
// Zeigt in der Risk Map, was der Nutzer zu den Fachfragen seiner Bereiche
// angegeben hat — als seine Angabe, nicht als Ergebnis einer Pruefung. Die
// Antworten beschreiben das Anliegen; ob eine Pflicht gilt, entscheiden sie
// nicht. "Not sure" bleibt sichtbar offen.

export type SupportArea = { area: string; cards: Array<{ id: string; options: string[] }> };

export function RequestedSupport({ areas, onEdit }: {
  areas: SupportArea[];
  /** Oeffnet die erste Fachfrage des Bereichs. */
  onEdit: (step: string) => void;
}) {
  // home traegt die Fragen- und Antworttexte des Wizards, userws die Bereichsnamen.
  const { t } = useTranslation(['results', 'home', 'userws']);
  if (areas.length === 0) return null;
  const areaName = (slug: string) => (SLUG_TO_I18N[slug] ? t(`userws:domain.${SLUG_TO_I18N[slug]}`) : slug);
  return (
    <section className="rounded-xl border border-stroke-subtle bg-surface px-[18px] py-4" data-testid="requested-support">
      <h2 className="text-body-sm font-semibold text-fg">{t('support.title')}</h2>
      <p className="mt-1 text-body-xs leading-relaxed text-fg-secondary">{t('support.sub')}</p>
      <ul className="mt-3 flex flex-col gap-3">
        {areas.map((a) => (
          <li key={a.area} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-t border-stroke-subtle pt-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-brand">{areaName(a.area)}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {a.cards.flatMap((c) => c.options.map((o) => (
                  <span
                    key={`${c.id}:${o}`}
                    className={'inline-flex rounded-full px-2.5 py-[3px] text-[11.5px] '
                      + (o === 'not_sure' ? 'bg-surface-tertiary font-semibold text-fg-secondary' : 'bg-brand-light font-semibold text-fg-brand')}
                  >
                    {o === 'not_sure'
                      ? t('support.open', { question: qTitle(t, c.id, 'home:') })
                      : qAnswerLabel(t, c.id, o, 'home:')}
                  </span>
                )))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onEdit(qStep(a.cards[0].id))}
              className="shrink-0 text-body-xs font-semibold text-fg-brand underline underline-offset-[3px] hover:text-fg"
              aria-label={t('support.editFor', { area: areaName(a.area) })}
            >
              {t('support.edit')}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
