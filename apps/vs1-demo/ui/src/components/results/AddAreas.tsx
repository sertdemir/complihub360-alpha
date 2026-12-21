import { useTranslation } from 'react-i18next';
import { SLUG_TO_I18N } from '../../lib/requestContext';

// ─── Bereich hinzufuegen (Feedback 10.12.2026) ───────────────────────────────
// Die Risk Map zeigt auch Pflichten aus Bereichen, die der Nutzer nicht
// gewaehlt hat ("Ausserhalb Ihrer Auswahl"). Wer dazu Unterstuetzung anfragen
// will, nimmt den Bereich hier ausdruecklich in seine Auswahl auf — erst dann
// erscheinen dessen Fachfragen. Der Schritt ist freiwillig: kein Hinweis
// fuegt einen Bereich still hinzu, und die Copy macht aus dem Angebot keine
// Pflicht ("We do not create needs. We identify them.").

// `basis: 'answers'`: der Nutzer hat keinen Bereich gewaehlt. Dann stehen hier
// die Bereiche, aus denen allgemeine Zeilen weggelassen wurden — mit eigenem
// Text, denn "ausserhalb Ihrer Auswahl" gibt es ohne Auswahl nicht.
export function AddAreas({ areas, onAdd, basis = 'areas' }: { areas: string[]; onAdd: (area: string) => void; basis?: 'areas' | 'answers' }) {
  // userws traegt die Bereichsnamen.
  const { t } = useTranslation(['results', 'userws']);
  if (areas.length === 0) return null;
  const areaName = (slug: string) => (SLUG_TO_I18N[slug] ? t(`userws:domain.${SLUG_TO_I18N[slug]}`) : slug);
  return (
    <section className="rounded-xl border border-dashed border-stroke px-[18px] py-4" data-testid="add-areas" data-basis={basis}>
      <h2 className="text-body-sm font-semibold text-fg">{t(basis === 'answers' ? 'addArea.fromAnswers.title' : 'addArea.title')}</h2>
      <p className="mt-1 max-w-[68ch] text-body-xs leading-relaxed text-fg-secondary">{t(basis === 'answers' ? 'addArea.fromAnswers.sub' : 'addArea.sub')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {areas.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => onAdd(a)}
            className="rounded-full border border-stroke bg-surface px-3 py-1.5 text-body-xs font-semibold text-fg-brand transition-colors hover:border-stroke-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-fg-brand,currentColor)]"
          >
            {t('addArea.add', { area: areaName(a) })}
          </button>
        ))}
      </div>
    </section>
  );
}
