import { useTranslation } from 'react-i18next';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';

/**
 * Ladefehler statt leerer Liste (Fachpruefung 23.12.2026): Scheiterte eine
 * Anfrage, zeigte das Dashboard "noch keine Risk Maps" — als waeren die
 * gespeicherten Daten weg. Dieser Hinweis sagt, dass nur das Laden
 * gescheitert ist, und bietet einen neuen Versuch an.
 */
export function LoadFailedNotice({ onRetry, className }: { onRetry: () => void; className?: string }) {
  const { t } = useTranslation('userws');
  return (
    <Banner
      status="warning"
      className={className}
      title={t('loadFailed.title')}
      action={<Button variant="secondary" size="sm" onClick={onRetry}>{t('loadFailed.retry')}</Button>}
      data-testid="load-failed"
    >
      {t('loadFailed.body')}
    </Banner>
  );
}
