import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { FieldError, errorAria } from '../ui/FieldError';
import { focusField } from '../ui/FormErrorSummary';
import { submitTaxId, uploadEvidence, type TaxIdType } from '../../api/application';

const TYPES: TaxIdType[] = ['vat', 'tax_number', 'other'];

/**
 * Die Steuer-ID als Angabe (Beta-Befund P01, 05.12.2026): Ausstellungsland,
 * Art der Kennung, Nummer — und, wer mag, ein Beleg dazu. Dasselbe Formular
 * steht in der Checkliste der Bewerbung und an einer Nachfrage des
 * Pruefteams; mit `requestId` beantwortet es genau diese Nachfrage.
 *
 * Nach dem Absenden sagt es, was geschieht: die Angabe ist eingegangen und
 * wird von Hand geprueft. Es verspricht kein Ergebnis.
 */
export function TaxIdForm({ idPrefix, initial, requestId, submitted = false, onDone }: {
  idPrefix: string;
  initial?: { country?: string | null; type?: TaxIdType | null; number?: string | null };
  requestId?: string;
  /** Es liegt schon eine Angabe vor, die auf Pruefung wartet. */
  submitted?: boolean;
  onDone: () => Promise<void> | void;
}) {
  const { t } = useTranslation('providerws');
  const [country, setCountry] = useState(initial?.country ?? '');
  const [type, setType] = useState<TaxIdType>(initial?.type ?? 'vat');
  const [number, setNumber] = useState(initial?.number ?? '');
  const [busy, setBusy] = useState<'send' | 'file' | null>(null);
  const [sent, setSent] = useState(submitted);
  const [proofName, setProofName] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ country?: boolean; number?: boolean }>({});
  const [failed, setFailed] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const cId = `${idPrefix}-country`; const tId = `${idPrefix}-type`; const nId = `${idPrefix}-number`;

  const send = async () => {
    if (busy) return;
    const badCountry = !/^[A-Z]{2}$/.test(country);
    const badNumber = number.replace(/\s+/g, '').length < 4;
    setErrors({ country: badCountry, number: badNumber }); setFailed(null);
    if (badCountry) { focusField(cId); return; }
    if (badNumber) { focusField(nId); return; }
    setBusy('send');
    try {
      await submitTaxId({ issuing_country: country, id_type: type, number: number.trim(), request_id: requestId });
      setSent(true);
      await onDone();
    } catch { setFailed(t('application.taxId.sendError')); } finally { setBusy(null); }
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy('file'); setFailed(null);
    try { await uploadEvidence(f, { evidence_type: 'vat_id' }); setProofName(f.name); await onDone(); }
    catch { setFailed(t('application.evidence.uploadError')); }
    finally { setBusy(null); if (file.current) file.current.value = ''; }
  };

  return (
    <div className="mt-2 space-y-2" data-testid="tax-id-form">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[110px_190px_minmax(0,1fr)]">
        <label htmlFor={cId} className="text-[12px] text-fg-tertiary">{t('application.taxId.country')}
          <Input id={cId} inputSize="sm" value={country} onChange={(e) => { setCountry(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2)); setErrors((x) => ({ ...x, country: false })); }}
            placeholder={t('application.taxId.countryPlaceholder')} autoComplete="off" className="mt-1" error={!!errors.country} {...errorAria(cId, !!errors.country)} />
        </label>
        <label htmlFor={tId} className="text-[12px] text-fg-tertiary">{t('application.taxId.type')}
          <Select id={tId} inputSize="sm" value={type} onChange={(e) => setType(e.target.value as TaxIdType)} className="mt-1">
            {TYPES.map((k) => <option key={k} value={k}>{t(`application.taxId.types.${k}`)}</option>)}
          </Select>
        </label>
        <label htmlFor={nId} className="text-[12px] text-fg-tertiary">{t('application.taxId.number')}
          <Input id={nId} inputSize="sm" value={number} onChange={(e) => { setNumber(e.target.value); setErrors((x) => ({ ...x, number: false })); }}
            autoComplete="off" className="mt-1" error={!!errors.number} {...errorAria(nId, !!errors.number)} />
        </label>
      </div>
      <FieldError id={cId} alert message={errors.country ? t('application.taxId.countryError') : null} />
      <FieldError id={nId} alert message={errors.number ? t('application.taxId.numberError') : null} />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={sent ? 'secondary' : 'primary'} loading={busy === 'send'} onClick={send}>{sent ? t('application.taxId.resubmit') : t('application.taxId.submit')}</Button>
        {sent && (
          <>
            <input ref={file} type="file" accept="application/pdf,image/png,image/jpeg" className="sr-only" aria-label={t('application.taxId.addProof')} onChange={(e) => void onFile(e.target.files?.[0])} />
            <Button size="sm" variant="ghost" loading={busy === 'file'} onClick={() => file.current?.click()}>{t('application.taxId.addProof')}</Button>
          </>
        )}
      </div>
      {sent && <p role="status" className="text-[12px] leading-relaxed text-fg-secondary">{proofName ? t('application.taxId.proofAdded', { name: proofName }) : t('application.taxId.sent')}</p>}
      {failed && <p role="alert" className="text-[12px] text-error-600">{failed}</p>}
    </div>
  );
}
