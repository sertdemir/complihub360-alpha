import { Link, useParams } from 'react-router-dom';
import { Star } from 'lucide-react';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { AreaPage, Empty, Kpi, Panel, fmtInt, relTime } from './kit';
import { useCockpitStrings, type CockpitStrings } from './strings';

// ─── Qualität & Vertrauen (Mischung 5b + 5c) ─────────────────────────────────
// Offene Fälle als Karten (Einspruch, Maßnahme, Vorfall) und die Anbieter, die
// gerade Aufmerksamkeit brauchen, mit Bewertung von Nutzern. Ton: Fall, nicht
// Anklage — ein Vorfall ist ein Datum mit Art, keine Wertung.

const KIND_TONE: Record<string, BadgeTone> = { dispute: 'warning', enforcement: 'error', incident: 'info' };

export function QualityPage() {
  const { t } = useCockpitStrings();
  const { lang: locale = 'en' } = useParams();
  return (
    <AreaPage area="quality" title={t('qualityTitle')} subtitle={t('qualitySub')}>
      {(d, { lang }) => (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Kpi label={t('cases')} value={fmtInt(d.cases?.length ?? null, lang)} />
            <Kpi label={t('reviewsTotal')} value={fmtInt(d.reviews?.count ?? null, lang)} sub={d.reviews ? `${fmtInt(d.reviews.last30, lang)} · ${t('last30')}` : undefined} />
            <Kpi label={`${t('rating')} ${t('avg')}`} value={d.reviews?.avgRating != null ? d.reviews.avgRating.toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { minimumFractionDigits: 1 }) : '—'} />
          </div>
          <Panel title={t('cases')}>
            {!d.cases ? <Empty>—</Empty> : d.cases.length === 0 ? <Empty>{t('noCases')}</Empty> : (
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {d.cases.map((c, i) => (
                  <li key={`${c.kind}-${c.provider_key}-${i}`} className="rounded-[10px] border border-stroke p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={KIND_TONE[c.kind] ?? 'neutral'} appearance="soft" size="sm">{t(`k_${c.kind}` as keyof CockpitStrings)}</Badge>
                      <span className="text-[11px] text-fg-tertiary">{relTime(c.since, t)}</span>
                    </div>
                    <Link to={`/${locale}/admin/providers/${encodeURIComponent(c.provider_key)}`} className="mt-2 block text-[14px] font-medium text-fg underline-offset-2 hover:underline">{c.provider_key}</Link>
                    <p className="mt-0.5 text-[12px] text-fg-secondary">{t('stage')}: {c.stage}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title={t('profiles')}>
            {!d.providers ? <Empty>—</Empty> : d.providers.length === 0 ? <Empty>{t('none')}</Empty> : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {d.providers.map((p) => (
                  <li key={p.provider_key} className="rounded-[10px] border border-stroke p-3">
                    <Link to={`/${locale}/admin/providers/${encodeURIComponent(p.provider_key)}`} className="text-[14px] font-medium text-fg underline-offset-2 hover:underline">{p.provider_key}</Link>
                    <p className="mt-1 flex items-center gap-1 text-[13px] text-fg">
                      <Star size={14} className="text-fg-accent" aria-hidden="true" />
                      {p.rating != null ? p.rating.toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { minimumFractionDigits: 1 }) : <span className="text-fg-tertiary">{t('noRating')}</span>}
                      <span className="text-fg-tertiary">· {p.reviews} {t('reviews')}</span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone={p.incidents30 ? 'warning' : 'neutral'} appearance="soft" size="xs">{t('incidents')}: {p.incidents30}</Badge>
                      <Badge tone={p.enforcementOpen ? 'error' : 'neutral'} appearance="soft" size="xs">{t('measures')}: {p.enforcementOpen}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </AreaPage>
  );
}
