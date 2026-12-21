import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { qAnswerLabel } from '../home/wizardDomainCards';

/** Die Rollenangabe an der LUCID-Zeile (Vorgabe der Mitgruenderin,
 *  15.12.2026): Die Zeile zeigt die Antwort auf die Wizard-Frage E04 oder
 *  oeffnet genau diese Frage. Es gibt keine zweite Frage, und aus der
 *  Antwort allein folgt keine Pflicht — der Satz darunter sagt das. */
export type RowRole = {
  /** Die Zeile, an der die Angabe steht. */
  rowKey: string;
  /** Die gewaehlten Antworten auf E04; leer heisst: noch nicht beantwortet. */
  values: string[];
  /** Oeffnet die Wizard-Frage. Fehlt, wenn sie gerade nicht gestellt wird. */
  onEdit?: () => void;
};
export const RowRoleContext = createContext<RowRole | null>(null);

export function RowRoleNote({ rowKey }: { rowKey?: string }) {
  const { t } = useTranslation(['results', 'home']);
  const role = useContext(RowRoleContext);
  if (!role || !rowKey || role.rowKey !== rowKey) return null;
  if (!role.values.length && !role.onEdit) return null;
  const link = 'font-semibold text-fg-brand underline underline-offset-2 hover:text-brand';
  return (
    <p className="mt-2 text-body-2xs leading-relaxed text-fg-secondary" data-testid="row-role">
      {role.values.length > 0 ? (
        <>
          <span className="font-semibold text-fg">{t('rowRole.label')}:</span>{' '}
          {role.values.map((v) => qAnswerLabel(t, 'E04', v, 'home:')).join(' · ')}{' '}
          {role.onEdit && <button type="button" onClick={role.onEdit} className={link}>{t('rowRole.change')}</button>}
        </>
      ) : (
        <button type="button" onClick={role.onEdit} className={link}>{t('rowRole.ask')}</button>
      )}
      <span className="mt-0.5 block">{t('rowRole.note')}</span>
    </p>
  );
}
