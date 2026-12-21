import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { FilterChip } from '../../components/ui/Badge';
import { Banner } from '../../components/ui/Banner';
import { Logo } from '../../components/ui/Logo';
import { FormErrorSummary, focusField, type FormError } from '../../components/ui/FormErrorSummary';
import { FieldError, errorAria } from '../../components/ui/FieldError';
import { apiFetch } from '../../api/client';
import { errorFieldOf } from '../../lib/serverErrors';
import { activeSinceMax, parseActiveSince } from '../../lib/activeSince';
import { DOMAINS } from '../../lib/domains';
import type { BillingModel } from '../../api/provider';

// ─── Provider Intake (v2 §10, D7) ────────────────────────────────────────────
// Providers are recruited offline/B2B and onboard via THIS token-gated link —
// there is no self-registration. The submitted package lands as
// partner_status='inactive' and goes through manual vetting before activation.
// Without a valid ?token= the page shows the invite-only notice.

export function ProviderIntakePage() {
  const { t } = useTranslation('providerws');
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [countries, setCountries] = useState('');
  const [languages, setLanguages] = useState('');
  const [cats, setCats] = useState<Set<string>>(new Set());
  const [billing, setBilling] = useState<BillingModel>('project');
  const [region, setRegion] = useState('');
  const [activeSince, setActiveSince] = useState('');
  const [certs, setCerts] = useState('');
  const [statutes, setStatutes] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  // V2 (11.10.2026): der Knopf bleibt aktiv. Bis hierher blieb er grau, bis
  // Name und Bestaetigung stimmten — ohne zu sagen, was fehlt. Jetzt prueft
  // das Absenden: Fehler am Feld und gesammelt am Knopf, Fokus aufs erste.
  const [tried, setTried] = useState(false);
  const [serverName, setServerName] = useState(false);
  // Punkt 3: ein Jahr von 1900 bis heute oder leer — vorher machte
  // `parseInt(x) || null` aus „seit 2015" still nichts und aus „15" das Jahr 15.
  const [serverSince, setServerSince] = useState(false);
  const errorsOf = (): FormError[] => {
    const errs: FormError[] = [];
    if (name.trim().length < 2 || serverName) errs.push({ id: 'intake-name', label: t('intake.nameShort'), message: t('intake.errors.name') });
    if (parseActiveSince(activeSince) === 'invalid' || serverSince) errs.push({ id: 'intake-active-since', label: t('settings.activeSinceLabel'), message: t('application.account.activeSinceInvalid', { max: activeSinceMax() }) });
    if (!statutes) errs.push({ id: 'intake-statutes', label: t('intake.statutesShort'), message: t('intake.errors.statutes') });
    return errs;
  };
  const errors = tried ? errorsOf() : [];
  const errFor = (id: string) => errors.find((e) => e.id === id)?.message;

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (state === 'sending') return;
    setTried(true);
    const now = errorsOf();
    if (now.length) { focusField(now[0].id); return; }
    setState('sending');
    try {
      await apiFetch('/api/v1/provider/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intake_token: token,
          name: name.trim(),
          website_url: website.trim() || null,
          countries_supported: countries.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
          languages: languages.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
          categories: [...cats],
          billing_model: billing,
          region: region.trim() || null,
          active_since: parseActiveSince(activeSince) as number | null,
          certifications: certs.split('\n').map((s) => s.trim()).filter(Boolean),
        }),
      });
      setState('done');
    } catch (err) {
      // Der Server bemaengelt den Namen: der Satz steht am Feld. Erkannt am
      // Feld im Fehler, nicht am Server-Text (Punkt 2).
      if (errorFieldOf(err) === 'active_since') {
        setServerSince(true); setState('idle'); focusField('intake-active-since'); return;
      }
      if (errorFieldOf(err) === 'name') {
        setServerName(true); setState('idle'); focusField('intake-name'); return;
      }
      setState('error');
    }
  };

  const shell = (children: React.ReactNode) => (
    <div className="dark min-h-screen bg-[#1F2937] px-6 py-10 text-fg">
      <div className="mx-auto max-w-[720px] space-y-6">
        <div className="flex items-center gap-2.5">
          <Logo lockup="horizontal" tone="on-petrol" href={null} className="h-[36px] w-auto" />
          <span className="text-[11px] font-semibold tracking-[0.12em] text-[#d4af37]">· PARTNER INTAKE</span>
        </div>
        {children}
      </div>
    </div>
  );

  if (!token) {
    return shell(
      <div className="rounded-xl border border-stroke bg-surface-secondary/40 p-8">
        <h1 className="font-copy text-[26px] font-semibold text-fg">{t('intake.inviteOnlyTitle')}</h1>
        <p className="mt-2 text-body-sm leading-relaxed text-fg-secondary">{t('intake.inviteOnlyBody')}</p>
        <p className="mt-4 text-[12px] text-fg-tertiary">{t('intake.inviteOnlyContact')}</p>
      </div>,
    );
  }

  if (state === 'done') {
    return shell(
      <div className="rounded-xl border border-[#097070] bg-surface-secondary/40 p-8">
        <h1 className="font-copy text-[26px] font-semibold text-fg">{t('intake.doneTitle')}</h1>
        <p className="mt-2 text-body-sm leading-relaxed text-fg-secondary">{t('intake.doneBody')}</p>
        <p className="mt-4 text-[12px] text-fg-tertiary">{t('intake.doneNote')}</p>
      </div>,
    );
  }

  const field = (label: string, node: React.ReactNode, htmlFor?: string) => (
    <div>
      {htmlFor
        ? <label htmlFor={htmlFor} className="mb-1 block text-[12px] font-medium text-fg-secondary">{label}</label>
        : <p className="mb-1 text-[12px] font-medium text-fg-secondary">{label}</p>}
      {node}
    </div>
  );

  return shell(
    <form onSubmit={submit} noValidate className="space-y-6">
      <div>
        <h1 className="font-copy text-[28px] font-semibold leading-tight text-fg">{t('intake.title')}</h1>
        <p className="mt-1 text-body-sm leading-relaxed text-fg-secondary">{t('intake.sub')}</p>
      </div>
      {state === 'error' && <Banner status="error" role="alert" title={t('intake.errorTitle')}>{t('intake.errorBody')}</Banner>}
      <div className="space-y-4 rounded-xl border border-stroke bg-surface-secondary/40 p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-fg-tertiary">{t('intake.secFirm')}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {field(t('intake.name'), <>
            <Input id="intake-name" value={name} onChange={(e) => { setName(e.target.value); setServerName(false); }} placeholder="Studio Bianchi SRL"
              error={!!errFor('intake-name')} {...errorAria('intake-name', !!errFor('intake-name'))} />
            <FieldError id="intake-name" message={errFor('intake-name')} className="mt-1.5" />
          </>, 'intake-name')}
          {field(t('intake.website'), <Input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://…" />)}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {field(t('intake.countries'), <Input value={countries} onChange={(e) => setCountries(e.target.value)} placeholder="IT, DE, AT" />)}
          {field(t('intake.languages'), <Input value={languages} onChange={(e) => setLanguages(e.target.value)} placeholder="IT, DE, EN" />)}
        </div>
        {field(t('intake.domains'),
          <div className="flex flex-wrap gap-2">
            {DOMAINS.map((d) => (
              <FilterChip key={d.slug} size="sm" selected={cats.has(d.slug)}
                onClick={() => setCats((s) => { const n = new Set(s); if (n.has(d.slug)) n.delete(d.slug); else n.add(d.slug); return n; })}>
                {d.label}
              </FilterChip>
            ))}
          </div>,
        )}
      </div>
      <div className="space-y-4 rounded-xl border border-stroke bg-surface-secondary/40 p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-fg-tertiary">{t('intake.secMatchmaking')}</p>
        {field(t('settings.billingModelLabel'),
          <div className="flex flex-wrap gap-2">
            {(['abo', 'hourly', 'project', 'mixed'] as BillingModel[]).map((m) => (
              <FilterChip key={m} size="sm" selected={billing === m} onClick={() => setBilling(m)}>{t(`settings.billingModel.${m}`)}</FilterChip>
            ))}
          </div>,
        )}
        {/* Phase 3: kein Pseudonym — der Titel vor der Buchung entsteht im System. */}
        <p className="text-[12px] leading-relaxed text-fg-tertiary">{t('intake.titleNote')}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {field(t('settings.regionLabel'), <Input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="Norditalien" />)}
          {field(t('settings.activeSinceLabel'), <>
            <Input id="intake-active-since" inputMode="numeric" maxLength={4} autoComplete="off" value={activeSince}
              onChange={(e) => { setActiveSince(e.target.value); setServerSince(false); }} placeholder={t('application.account.activeSincePh')}
              aria-describedby="intake-active-since-hint" error={!!errFor('intake-active-since')} {...errorAria('intake-active-since', !!errFor('intake-active-since'))} />
            <FieldError id="intake-active-since" alert message={errFor('intake-active-since')} />
            {!errFor('intake-active-since') && <p id="intake-active-since-hint" className="mt-1.5 text-[12px] text-fg-tertiary">{t('application.account.activeSinceHint')}</p>}
          </>, 'intake-active-since')}
        </div>
      </div>
      <div className="space-y-4 rounded-xl border border-stroke bg-surface-secondary/40 p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-fg-tertiary">{t('intake.secCerts')}</p>
        {field(t('intake.certs'),
          <textarea value={certs} onChange={(e) => setCerts(e.target.value)} rows={4}
            placeholder={t('intake.certsPh')}
            className="w-full rounded-lg border border-stroke bg-transparent px-3.5 py-2.5 text-[13px] text-fg placeholder:text-fg-tertiary focus:outline-none focus:ring-1 focus:ring-focus" />,
        )}
        <div>
          <label htmlFor="intake-statutes" className="flex items-start gap-2.5 text-[12px] leading-relaxed text-fg-secondary">
            <input id="intake-statutes" type="checkbox" checked={statutes} onChange={(e) => setStatutes(e.target.checked)} className="mt-0.5"
              {...errorAria('intake-statutes', !!errFor('intake-statutes'))} />
            {t('intake.statutes')}
          </label>
          <FieldError id="intake-statutes" message={errFor('intake-statutes')} className="mt-1.5 pl-[22px]" />
        </div>
      </div>
      <div className="space-y-4">
        <FormErrorSummary errors={errors} />
        <div className="flex items-center gap-3">
          <Button type="submit" loading={state === 'sending'}>{state === 'sending' ? t('intake.sending') : t('intake.submit')}</Button>
          <p className="text-[11px] text-fg-tertiary">{t('intake.vettingNote')}</p>
        </div>
      </div>
    </form>,
  );
}
