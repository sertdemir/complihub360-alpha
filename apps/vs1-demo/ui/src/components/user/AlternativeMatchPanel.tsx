import { useTranslation } from 'react-i18next';
import { Users } from 'lucide-react';
import { Button, outlineBrandClass } from '../ui/Button';
import { VerifiedProviderBadge } from '../ui/VerifiedProviderBadge';
import { useRequestContext } from '../../lib/requestContext';
import type { AnonProvider } from '../../api/search';
import { coverageLine } from './PartnerCard';

// ─── Alternative available (11A, Canvas-Wahl 28.11.2026, Figma 4416:6844) ────
// Der abgenommene Zustand 11 aus der Acceptance-Checklist. Er erscheint erst,
// wenn der Nutzer im Ueberfaellig-Hinweis (D1) "See Another Match" waehlt —
// nie ungefragt (DNA: "We do not create needs"). Die Karte ist anonym wie
// jede Trefferkarte: Pseudonym, Beschreibung vom System, Match. Geteilt wird
// erst mit einer Buchung und dem Pruefdialog davor (I2); die Copy sagt genau
// das, und Privacy-Test #5 (api.test.ts) haelt es fest.

export function AlternativeMatchPanel({ provider, onReview, onKeep }: {
  provider: AnonProvider;
  onReview: () => void;
  onKeep: () => void;
}) {
  const { t } = useTranslation();
  const { beschreibung } = useRequestContext();
  return (
    <div role="status" className="flex items-start gap-3.5 rounded-xl border border-stroke-subtle bg-surface-secondary px-[18px] py-4">
      <Users size={18} className="mt-0.5 shrink-0 text-fg-brand" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-body-sm font-bold text-fg">{t('common:states.alternativeAvailable.heading')}</p>
        <p className="mt-1 text-body-xs leading-relaxed text-fg-secondary">{t('common:states.alternativeAvailable.message')}</p>
        <div className="mt-3 flex items-center gap-4 rounded-lg border border-stroke-subtle bg-surface px-3.5 py-3">
          <div className="min-w-0 flex-1">
            <VerifiedProviderBadge />
            <p className="mt-1.5 break-words text-body-sm font-bold text-fg">{provider.title}</p>
            <p className="text-[11px] leading-snug text-fg-secondary">
              {beschreibung({ areaCodes: provider.area_codes, region: provider.descriptor_region, fallback: provider.descriptor })}
            </p>
          </div>
          {coverageLine(provider.match_basis, t) && (
            <span className="shrink-0 text-right text-[11px] font-semibold leading-snug text-fg-brand">{coverageLine(provider.match_basis, t)}</span>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={onReview}>{t('common:states.actions.reviewAlternative')}</Button>
          <Button size="sm" variant="outline" className={outlineBrandClass} onClick={onKeep}>{t('common:states.actions.keepCurrentRequest')}</Button>
        </div>
      </div>
    </div>
  );
}

/** Die beste Alternative zur Anfrage: der erste Treffer der Bereichssuche,
 *  der nicht der angefragte Anbieter ist. Ohne Ref (aelterer Server) gibt es
 *  keine Alternative — sonst koennte sie derselbe Anbieter sein. */
export function pickAlternative(providers: AnonProvider[], currentRef: string | null | undefined): AnonProvider | null {
  if (!currentRef) return null;
  return [...providers].filter((p) => p.public_ref !== currentRef).sort((a, b) => b.match - a.match)[0] ?? null;
}
