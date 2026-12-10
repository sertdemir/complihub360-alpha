import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { Button, outlineBrandClass } from '../ui/Button';
import { SLUG_TO_I18N } from '../../lib/requestContext';
import type { AnswerStep } from './ObligationClusters';
import type { QStep } from '../home/wizardDomainCards';

// ─── More information needed je Bereich (5A, Canvas-Wahl 28.11.2026) ─────────
// Figma 4416:7109. Der abgenommene Zustand 5 aus der Acceptance-Checklist,
// einmal je Bereich statt des frueheren Seitenhinweises 5B. Ein Bereich
// erscheint nur, wenn eine Frage des heutigen Wizards dort etwas klaert
// (areaHints) — die Copy verspricht "the remaining questions", also muss es
// sie geben.
//
// "Do This Later" klappt den Block fuer diese Risk Map zu einer Zeile ein,
// die den Weg zur Frage behaelt. Gemerkt je Browser wie "Keep Waiting" (D1);
// ohne Speicher kommt der Block beim naechsten Laden wieder, das ist harmlos.

const LATER_KEY = 'ch360_info_later';

const readLater = (): string[] => {
  try { return JSON.parse(localStorage.getItem(LATER_KEY) ?? '[]') as string[]; } catch { return []; }
};

/** `kind: 'service'`: offen sind Fachfragen des Bereichs (welche Unterstuetzung
 *  gebraucht wird). Sie beschreiben das Anliegen und aendern die gezeigten
 *  Pflichten nicht — die Copy sagt das, statt eine genauere Pruefung zu
 *  versprechen. Ohne `kind`: eine Wizard-Frage klaert `count` Pflichten. */
export type AreaHint = { area: string; count: number; step: AnswerStep | QStep; kind?: 'service' };

export function AreaInfoNeeded({ hints, mapKey, onAnswer }: {
  hints: AreaHint[];
  /** Kennt die Risk Map (Sitzung oder Gast), damit "spaeter" nur fuer sie gilt. */
  mapKey: string;
  onAnswer: (step: AnswerStep | QStep) => void;
}) {
  // userws traegt die Bereichsnamen; die Risk Map laedt den Namespace sonst nicht.
  const { t } = useTranslation(['results', 'userws']);
  const [later, setLater] = useState<Set<string>>(() => new Set(readLater()));
  if (hints.length === 0) return null;
  const id = (area: string) => `${mapKey}:${area}`;
  const doLater = (area: string) => setLater((prev) => {
    const next = new Set(prev).add(id(area));
    try { localStorage.setItem(LATER_KEY, JSON.stringify([...next])); } catch { /* kein Speicher */ }
    return next;
  });
  const areaName = (slug: string) => (SLUG_TO_I18N[slug] ? t(`userws:domain.${SLUG_TO_I18N[slug]}`) : slug);

  return (
    <div className="flex flex-col gap-3" data-testid="area-info-needed">
      {hints.map((h) => later.has(id(h.area)) ? (
        <div key={h.area} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-stroke px-4 py-2.5">
          <span className="text-body-xs text-fg-secondary">
            {h.kind === 'service'
              ? t('areaHint.serviceLater', { area: areaName(h.area), count: h.count })
              : t('areaHint.later', { area: areaName(h.area), count: h.count })}
          </span>
          <button type="button" onClick={() => onAnswer(h.step)} className="text-body-xs font-semibold text-fg-brand underline underline-offset-[3px] hover:text-fg">
            {t('common:states.actions.answerQuestions')}
          </button>
        </div>
      ) : (
        <div key={h.area} role="status" className="flex items-start gap-3.5 rounded-xl border border-stroke-subtle bg-surface-secondary px-[18px] py-4">
          <Info size={18} className="mt-0.5 shrink-0 text-fg-brand" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-brand">{areaName(h.area)}</p>
            {h.kind === 'service' ? (
              <>
                <p className="mt-1 text-body-sm font-bold text-fg">{t('areaHint.serviceTitle')}</p>
                <p className="mt-1 text-body-xs leading-relaxed text-fg-secondary">{t('areaHint.service', { count: h.count })}</p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-fg-secondary">{t('areaHint.serviceNote')}</p>
              </>
            ) : (
              <>
                <p className="mt-1 text-body-sm font-bold text-fg">{t('common:states.moreInfoNeeded.heading')}</p>
                <p className="mt-1 text-body-xs leading-relaxed text-fg-secondary">{t('common:states.moreInfoNeeded.message')}</p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-fg-secondary">
                  {t(`hint.question.${h.step}`)} {t('hint.message', { count: h.count })}
                </p>
              </>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" className={outlineBrandClass} onClick={() => onAnswer(h.step)}>
                {t('common:states.actions.answerQuestions')}
              </Button>
              <Button size="sm" variant="ghost" className="text-fg-brand" onClick={() => doLater(h.area)}>
                {t('common:states.actions.doThisLater')}
              </Button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
