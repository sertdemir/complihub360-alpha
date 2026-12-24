import { PAGE_SUB, PAGE_TITLE } from '../../components/ui/PageHeader';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAdminText, type AdminText, type Tx } from './adminText';
import { useTranslation } from 'react-i18next';
import { AlertCircle, CheckCircle2, Clock, ExternalLink, FileText, Info, ShieldCheck, XCircle } from 'lucide-react';
import { AdminShell } from '../../components/admin/AdminShell';
import { Card } from '../../components/ui/Card';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { Banner } from '../../components/ui/Banner';
import { Modal } from '../../components/ui/Modal';
import { Tag } from '../../components/ui/Tag';
import { Skeleton } from '../../components/ui/Skeleton';
import { ApiError } from '../../api/client';
import {
  decideCoverage, decideEvidence, fetchReviewDossier, requestInfo, setLifecycle, withdrawRequest,
  type CellAction, type EvidenceDecision, type Gate, type ReviewDossier, type ReviewEvidence,
} from '../../api/review';
import type { CellLicence, CoverageStatus, LifecycleStatus, MatrixCell } from '../../api/application';
import { LIFECYCLE } from './AdminProvidersPage';
import { cn } from '../../lib/utils';

// ─── Admin · Pruefung (Figma "Admin · Pruefung — Dossier v2", Canvas 7A + 8A) ─
// Split-View: links die Angabe (Rechtsform, Matrix mit Zell-Aktionen), rechts
// Register und Dokument mit Entscheidung. Darueber die Gate-Leiste: sie zeigt
// GENAU die Punkte, die POST …/lifecycle bei active/limited zurueckgibt —
// keine zweite Wahrheit in der UI. Jede Ablehnung, Einschraenkung und
// Nachfrage braucht einen Grund, den der Anbieter liest; die API erzwingt es,
// die Formulare fragen deshalb zuerst danach.

type CellState = CoverageStatus | 'requested';
const CELL: Record<CellState, { tone: BadgeTone; icon: typeof CheckCircle2; color: string; label: AdminText }> = {
  approved: { tone: 'success', icon: CheckCircle2, color: 'text-icon-success', label: 'Approved' },
  limited: { tone: 'info', icon: Info, color: 'text-icon-info', label: 'Limited' },
  pending: { tone: 'neutral', icon: Clock, color: 'text-fg-tertiary', label: 'Requested' },
  requested: { tone: 'warning', icon: AlertCircle, color: 'text-icon-warning', label: 'Evidence requested' },
  rejected: { tone: 'error', icon: XCircle, color: 'text-icon-error', label: 'Rejected' },
  suspended: { tone: 'neutral', icon: Clock, color: 'text-fg-tertiary', label: 'Suspended|cell' },
  expired: { tone: 'neutral', icon: Clock, color: 'text-fg-tertiary', label: 'Expired' },
};
const EVIDENCE_LABEL: Record<string, AdminText> = { incorporation: 'Commercial register extract', vat_id: 'Tax ID', insurance: 'Professional liability insurance', representative_identity: 'Authorized representative', professional_licence: 'Professional license' };
const RESULT: Record<ReviewEvidence['result'], { label: AdminText; tone: BadgeTone }> = { received: { label: 'Received · to review', tone: 'info' }, reviewed: { label: 'Verified', tone: 'success' }, independently_verified: { label: 'Registry-verified', tone: 'success' }, rejected: { label: 'Rejected', tone: 'error' }, expired: { label: 'Expired', tone: 'error' } };
/** Bezeichnung zu einem Code; ein unbekannter Code zeigt sich selbst. */
const known = (map: Record<string, AdminText>, code: string, tx: Tx): string => (map[code] ? tx(map[code]) : code);
const TAX_ID_TYPE: Record<string, AdminText> = { vat: 'VAT ID', tax_number: 'National tax number', other: 'Other tax ID' };
/** Die Angabe zur Steuer-ID in einer Zeile: Land · Art · Nummer. */
const taxIdLine = (e: { issuing_country?: string | null; identifier_type?: string | null; identifier?: string | null }, tx: Tx) =>
  [e.issuing_country, e.identifier_type ? known(TAX_ID_TYPE, e.identifier_type, tx) : null, e.identifier].filter(Boolean).join(' · ') || tx('Tax ID');
const GATE_LABEL: Record<string, AdminText> = {
  'evidence.incorporation': 'Register extract verified', 'evidence.vat_id': 'Tax ID reviewed', 'evidence.insurance': 'Insurance verified', 'evidence.representative_identity': 'Representative verified',
  'coverage.none_approved': '≥ 1 cell approved', 'agreements.provider_agreement': 'Provider agreement accepted', 'agreements.privacy_notice': 'Privacy notice accepted', 'agreements.billing_authorization': 'Billing authorization accepted',
  'billing.not_ready': 'not ready', 'billing.no_payment_method': 'no payment method', 'billing.incomplete_billing_info': 'billing details incomplete', 'billing.inactive_subscription': 'no active subscription', 'billing.withdrawn_authorization': 'authorization withdrawn', 'billing.overdue_invoice': 'overdue invoice', 'billing.account_paused': 'account paused',
  'plan.category_allowance': 'Plan category allowance', 'lifecycle.terminated': 'Account closed',
};
// Ohne 'billing.not_ready': Zahlungsbereitschaft sperrt die gebuehrenpflichtige
// Buchung, nicht die Aktivierung (Spec A §21.1). Sie steht unter der Leiste als
// Information, damit der Reviewer sie sieht, ohne daran zu scheitern.
const GATE_ITEMS = ['evidence.incorporation', 'evidence.vat_id', 'evidence.insurance', 'evidence.representative_identity', 'coverage.none_approved', 'agreements.provider_agreement', 'agreements.privacy_notice', 'agreements.billing_authorization', 'plan.category_allowance'];

const ACTION: Record<CellAction, AdminText> = { approve: 'Approve', limit: 'Limit', reject: 'Reject', pause: 'Pause', reopen: 'Reopen', request_info: 'Request evidence' };

function fmt(iso: string | null | undefined, locale: string, time = false): string {
  if (!iso) return '—';
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return iso;
  return time ? d.toLocaleString(locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Aktionen einer Zelle. In regulierten Bereichen ohne gepruefte Zulassung
 *  (R1, Entscheidung b) kein Approve und kein Limit — der Server antwortet
 *  dort 422 LICENCE_REQUIRED —, sondern "Request license" als Hauptaktion. */
export function cellActions(st: CellState, licence?: CellLicence): Array<[AdminText, CellAction, 'success' | 'ghost']> {
  const base: Array<[AdminText, CellAction, 'success' | 'ghost']> = st === 'pending' || st === 'requested' ? [['Approve', 'approve', 'success'], ['Limit', 'limit', 'ghost'], ['Reject', 'reject', 'ghost'], ['Request', 'request_info', 'ghost']]
    : st === 'approved' ? [['Limit', 'limit', 'ghost'], ['Pause', 'pause', 'ghost']] : st === 'limited' ? [['Approve', 'approve', 'success'], ['Pause', 'pause', 'ghost']] : [['Reopen', 'reopen', 'ghost']];
  if (!licence?.required || licence.state === 'reviewed' || st === 'rejected' || st === 'suspended' || st === 'expired') return base;
  const rest = base.filter(([, a]) => a !== 'approve' && a !== 'limit' && a !== 'request_info');
  // Ein Dokument liegt schon vor und wartet auf die Pruefung (P01, 02.12.2026):
  // die Hauptaktion ist dann nicht, es noch einmal anzufordern. Anfordern bleibt
  // moeglich, etwa wenn das Dokument nicht passt.
  if (licence.state === 'received') return [...rest, ['Request another', 'request_info', 'ghost']];
  return [['Request license', 'request_info', 'success'], ...rest];
}

/** Zulassungsstand einer Zelle (Entscheidung b). Texte: adminText.ts.
 *  Mit `onOpen` fuehrt die Zeile zum Dokument dahinter (P01-Nachtest
 *  04.12.2026: der Hinweis sah wie ein Link aus und oeffnete nichts). */
export function LicenceLine({ licence, country, locale, onOpen }: { licence: CellLicence; country: string; locale: string; onOpen?: (evidenceIds: string[]) => void }) {
  const { tx } = useAdminText();
  if (!licence.required) return <p className="mt-1 text-[12px] text-fg-tertiary">{tx('No license needed')}</p>;
  const ids = licence.evidence_ids ?? [];
  const open = onOpen && ids.length ? () => onOpen(ids) : null;
  if (licence.state === 'reviewed') {
    return (
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[12px] font-semibold text-fg-brand">
        <ShieldCheck size={13} aria-hidden />{tx('License reviewed')}{licence.expires_at ? ` · ${tx('until {date}', { date: fmt(licence.expires_at, locale) })}` : ''}
        {open && <button type="button" onClick={open} className="font-semibold underline underline-offset-2 hover:no-underline">{tx('View')}</button>}
      </p>
    );
  }
  if (licence.state === 'received') {
    return (
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[12px] font-semibold text-fg-info" data-testid="licence-received">
        <Clock size={13} aria-hidden />{tx('License uploaded · not reviewed yet')}
        {open && <button type="button" onClick={open} data-testid="licence-open" className="font-semibold underline underline-offset-2 hover:no-underline">{ids.length > 1 ? tx('Open {n} documents', { n: ids.length }) : tx('Open document')}</button>}
      </p>
    );
  }
  return (
    <p className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-fg-warning">
      <Info size={13} aria-hidden />
      {licence.state === 'expired' ? `${tx('License expired')}${licence.expires_at ? ` · ${fmt(licence.expires_at, locale)}` : ''}` : tx('No reviewed license for {country}', { country })}
    </p>
  );
}

function KV({ k, v, ok }: { k: string; v: React.ReactNode; ok?: boolean }) {
  return <div className="flex items-start gap-3 text-[13px]"><span className="w-[150px] shrink-0 text-[12px] text-fg-tertiary">{k}</span><span className="min-w-0 flex-1 text-fg">{v ?? '—'}</span>{ok && <CheckCircle2 size={14} className="mt-0.5 text-icon-success" />}</div>;
}

export function AdminProviderReviewPage() {
  const { tx } = useAdminText();
  const { key = '' } = useParams();
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || 'en';
  const base = `/${locale}/admin/providers`;
  const [d, setD] = useState<ReviewDossier | null>(null);
  const [error, setError] = useState<AdminText | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [gate, setGate] = useState<Gate | null>(null);
  // Dokumente einer Zelle: gesetzt, wenn der Reviewer aus der Tabelle kommt.
  const [focus, setFocus] = useState<{ ids: string[]; label: string } | null>(null);
  const documentsRef = useRef<HTMLDivElement | null>(null);
  const [dialog, setDialog] = useState<{ kind: 'cell'; cell: MatrixCell; action: CellAction } | { kind: 'lifecycle'; to: LifecycleStatus } | { kind: 'request' } | null>(null);

  const reload = useCallback(() => fetchReviewDossier(key).then((x) => { setD(x); setGate(x.gate); setError(null); if (!selected) setSelected(x.evidence.find((e) => e.source === 'document' && e.result === 'received')?.id ?? x.evidence[0]?.id ?? null); })
    .catch((e: unknown) => setError(e instanceof ApiError && e.status === 404 ? 'Provider not found.' : 'The dossier could not be loaded. The API answers 403 without an admin login.')), [key, selected]);
  useEffect(() => { void reload(); }, [reload]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setNote(null);
    try { await fn(); setNote(ok); await reload(); }
    catch (e) {
      if (e instanceof ApiError && e.status === 422) { setNote(e.message); void reload(); }
      else setNote(e instanceof Error ? e.message : tx('That did not work.'));
    }
  };

  const requestedCells = new Set((d?.open_requests ?? []).filter((r) => r.country_code).map((r) => `${r.service_id ?? '*'}:${r.country_code}`));
  const countries = d ? Array.from(new Set(d.matrix.flatMap((r) => r.cells.map((c) => c.country_code)))).sort() : [];
  const ev = d?.evidence.find((e) => e.id === selected) ?? null;
  const serviceName = (code: string) => d?.matrix.find((r) => r.service_code === code)?.service_name ?? code;
  const openDocuments = (ids: string[], label: string | null) => {
    const known = ids.filter((id) => d?.evidence.some((e) => e.id === id));
    if (!known.length) return;
    setFocus(label && known.length < (d?.evidence.length ?? 0) ? { ids: known, label } : null);
    setSelected(known[0]);
    documentsRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    documentsRef.current?.focus?.({ preventScroll: true });
  };
  const listed = d ? (focus ? d.evidence.filter((e) => focus.ids.includes(e.id)) : d.evidence) : [];
  const waitingDocs = d ? d.evidence.filter((e) => e.source === 'document' && e.result === 'received').length : 0;
  const lc = d ? (LIFECYCLE[d.provider.lifecycle_status] ?? { label: d.provider.lifecycle_status as AdminText, tone: 'neutral' as BadgeTone }) : null;
  const canActivate = !!gate?.ok;

  return (
    <AdminShell>
      <div className="mx-auto flex max-w-[1140px] flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <Link to={base}><Button size="sm" variant="ghost">{tx('← Queue')}</Button></Link>
          <span className="ml-auto flex items-center gap-2">
            {lc && <Badge tone={lc.tone} appearance="solid" size="md">{tx(lc.label)}</Badge>}
            {d?.matrix.some((r) => r.regulated) && <Badge tone="error" appearance="outline" size="md">{tx('High risk · regulated area')}</Badge>}
          </span>
        </div>
        {error && <Banner status="warning" title={tx(error)} />}
        {!d && !error && <div className="space-y-4"><Skeleton variant="rect" height={60} /><Skeleton variant="rect" height={160} /><Skeleton variant="rect" height={400} /></div>}
        {d && (
          <>
            <div>
              <h1 className={PAGE_TITLE}>{d.provider.name}</h1>
              <p className={PAGE_SUB}>{d.provider.provider_key} · {d.services.map((s) => s.service_code.split('.')[0]).filter((v, i, a) => a.indexOf(v) === i).join(', ') || tx('no services')} · {countries.join(', ') || tx('no countries')} · {tx('since {date}', { date: fmt(d.provider.lifecycle_status_since, locale) })}{d.has_dashboard_user ? '' : ` · ${tx('no dashboard login linked')}`}</p>
            </div>
            {note && <Banner status="info" title={note} onClose={() => setNote(null)} />}

            {/* Gate-Leiste (8A) */}
            <Card styleVariant="outlined" className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-[15px] font-semibold text-fg">{tx('Activation gate')}</h2>
                <Badge tone={gate?.ok ? 'success' : 'warning'} size="sm">{GATE_ITEMS.length - (gate?.missing.filter((m) => GATE_ITEMS.includes(m)).length ?? 0)} {tx('of {n} conditions', { n: GATE_ITEMS.length })}</Badge>
                <span className="ml-auto text-[12px] text-fg-tertiary">{tx('Target on activation today:')} <strong className="text-fg">{gate?.target ? tx(LIFECYCLE[gate.target].label) : '—'}</strong> ({tx('{a} of {n} cells approved', { a: gate?.approved_cells ?? 0, n: gate?.total_cells ?? 0 })})</span>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
                {GATE_ITEMS.map((g) => {
                  const missing = gate?.missing.includes(g) ?? true;
                  const reasons = g === 'plan.category_allowance' && gate?.allowance ? [gate.allowance.plan ? tx('over: {list}', { list: gate.allowance.over.join(', ') }) : tx('no plan chosen')] : [];
                  return (
                    <div key={g} className={cn('rounded-md px-3 py-2 text-[12px]', missing ? 'bg-warning-bg text-fg' : 'bg-surface-secondary text-fg-secondary')}>
                      <span className="flex items-center gap-1.5">{missing ? <AlertCircle size={14} className="text-icon-warning" /> : <CheckCircle2 size={14} className="text-icon-success" />}{tx(GATE_LABEL[g])}</span>
                      {missing && reasons.length > 0 && <span className="block pl-5">{reasons.join(' · ')}</span>}
                    </div>
                  );
                })}
              </div>
              {gate && !gate.billing.ready && (
                <div className="rounded-md border border-stroke-subtle bg-surface-secondary px-3 py-2 text-[12px] text-fg-secondary">
                  <strong className="font-medium text-fg">{tx('Not chargeable for bookings yet')}</strong>
                  {gate.billing.blocks_chargeable_booking.filter((r) => r !== 'not_ready').length > 0 && (
                    <> — {gate.billing.blocks_chargeable_booking.filter((r) => r !== 'not_ready').map((r) => known(GATE_LABEL, `billing.${r}`, tx).replace(/^billing\./, '')).join(' · ')}</>
                  )}
                  {tx('. This does not block activation: billing readiness blocks the chargeable booking, not the status (Spec A §21.1). A booking attempt answers 409 PROVIDER_NOT_BOOKABLE (the user does not see the reason).')}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-auto max-w-xl text-[12px] text-fg-tertiary">{tx('Activation is possible only once every condition is met. The API returns the same points — this bar is not a copy, it is the same state.')}</span>
                <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'request' })}>{tx('Request evidence')}</Button>
                {d.provider.lifecycle_status === 'submitted' && <Button size="sm" variant="secondary" onClick={() => act(() => setLifecycle(key, 'under_verification'), tx('Moved to under review.'))}>{tx('Start review')}</Button>}
                {['active', 'limited'].includes(d.provider.lifecycle_status) ? (
                  <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'lifecycle', to: 'paused' })}>{tx('Pause')}</Button>
                ) : (
                  <Button size="sm" disabled={!canActivate} onClick={() => setDialog({ kind: 'lifecycle', to: gate?.target ?? 'limited' })}>{gate?.target === 'active' ? tx('Activate') : tx('Activate as limited')}</Button>
                )}
              </div>
            </Card>

            {/* Dokumente und Nachweise — volle Breite, direkt unter dem Gate
                (P01-Nachtest 04.12.2026). Bis dahin stand die Liste in der
                rechten Spalte und rutschte auf schmalen Fenstern ans Seitenende;
                die Zelle sagte "review it under Evidence" und fuehrte nirgends
                hin. Je Dokument: Art, Land, Leistung, Datei, Pruefstand.
                Hochgeladen ist nicht geprueft, geprueft ist nicht freigegeben. */}
            <Card styleVariant="outlined" className="space-y-3 p-5 outline-none" data-testid="documents">
              <div ref={documentsRef} tabIndex={-1} id="documents" className="flex scroll-mt-4 flex-wrap items-center gap-3 outline-none">
                <h2 className="text-[15px] font-semibold text-fg">{tx('Documents / Evidence')}</h2>
                <Badge tone={d.checklist.every((c) => c.state === 'reviewed') ? 'success' : 'warning'} size="sm">{d.checklist.filter((c) => c.state === 'reviewed').length} {tx('of {n} required verified', { n: d.checklist.length })}</Badge>
                {waitingDocs > 0 && <Badge tone="info" size="sm">{tx('{n} uploaded · not reviewed', { n: waitingDocs })}</Badge>}
                {focus && <span className="ml-auto flex items-center gap-2 text-[12px] text-fg-secondary" data-testid="documents-focus">{tx('Showing {label}', { label: focus.label })}<Button size="sm" variant="ghost" onClick={() => setFocus(null)}>{tx('Show all')}</Button></span>}
              </div>
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
                <div className="overflow-x-auto rounded-md border border-stroke-subtle">
                  <table className="w-full text-[13px]">
                    <thead className="bg-surface-secondary text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-tertiary"><tr>{(['Document', 'Country', 'Service', 'File', 'Review status'] as const).map((h) => <th key={h} className="px-3 py-2 text-left font-semibold">{tx(h)}</th>)}</tr></thead>
                    <tbody>
                      {listed.map((e) => (
                        <tr key={e.id} data-testid="document-row" aria-selected={selected === e.id} className={cn('border-t border-stroke-subtle align-top', selected === e.id ? 'bg-selected/10' : 'hover:bg-surface-hover')}>
                          <td className="px-3 py-2.5"><button type="button" onClick={() => setSelected(e.id)} className="flex items-center gap-2 text-left font-medium text-fg underline-offset-2 hover:underline"><FileText size={14} className="shrink-0 text-fg-tertiary" aria-hidden />{known(EVIDENCE_LABEL, e.evidence_type, tx)}</button></td>
                          <td className="px-3 py-2.5 text-fg-secondary">{e.supports_countries?.length ? e.supports_countries.join(', ') : tx('All')}</td>
                          <td className="px-3 py-2.5 text-fg-secondary">{e.supports_service_codes?.length ? e.supports_service_codes.map(serviceName).join(', ') : tx('All')}</td>
                          <td className="max-w-[170px] truncate px-3 py-2.5 text-fg-secondary" title={e.original_name ?? undefined}>{e.original_name ?? (e.source === 'registry_check' ? taxIdLine(e, tx) : '—')}{e.uploaded_at ? <span className="block text-[12px] text-fg-tertiary">{fmt(e.uploaded_at, locale, true)}</span> : null}</td>
                          <td className="px-3 py-2.5"><Badge tone={RESULT[e.result].tone} size="sm">{tx(RESULT[e.result].label)}</Badge></td>
                        </tr>
                      ))}
                      {listed.length === 0 && <tr><td colSpan={5} className="px-3 py-3 text-[12px] text-fg-tertiary">{tx('No evidence uploaded yet.')}</td></tr>}
                    </tbody>
                  </table>
                </div>
                <div>
                  {ev ? <EvidenceDecision key={ev.id} providerKey={key} ev={ev} locale={locale} onDone={(msg) => act(async () => undefined, msg)} onRequest={() => setDialog({ kind: 'request' })} />
                    : <p className="text-[12px] text-fg-tertiary">{tx('Select a document to open and review it.')}</p>}
                </div>
              </div>
              <p className="text-[12px] text-fg-tertiary">{tx('Uploaded is not reviewed, and a reviewed document is not an approval: a service and country is approved in the table below, after its documents are verified.')}</p>
            </Card>

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_440px]">
              {/* Links: Angabe */}
              <div className="space-y-4">
                <Card styleVariant="outlined" className="space-y-2.5 p-5">
                  <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold text-fg">{tx('Claimed · legal entity & representation')}</h2><Badge tone="neutral" size="sm">{tx('confidential')}</Badge></div>
                  <KV k={tx('Company')} v={d.provider.name} ok={d.checklist.find((c) => c.type === 'incorporation')?.state === 'reviewed'} />
                  <KV k={tx('Legal form')} v={d.confidential?.entity_type} />
                  <KV k={tx('Registration no.')} v={d.confidential?.registration_number} ok={d.checklist.find((c) => c.type === 'incorporation')?.state === 'reviewed'} />
                  <KV k={tx('Registered address')} v={d.confidential?.registered_address} />
                  <KV k={tx('Representative')} v={[d.confidential?.representative_name, d.confidential?.representative_title].filter(Boolean).join(' · ')} ok={d.checklist.find((c) => c.type === 'representative_identity')?.state === 'reviewed'} />
                  <KV k={tx('Insurance')} v={[d.confidential?.insurance_type, d.confidential?.insurance_provider, d.confidential?.insurance_valid_until ? tx('valid until {date}', { date: d.confidential.insurance_valid_until }) : null].filter(Boolean).join(' · ')} ok={d.checklist.find((c) => c.type === 'insurance')?.state === 'reviewed'} />
                  <KV k={tx('Contact')} v={d.provider.contact_email ?? '—'} />
                  <KV k={tx('Agreements')} v={`${tx('{a} of {n}', { a: d.agreements.length, n: d.required_agreements.length })} · ${d.agreements.map((a) => `${a.agreement_type} ${a.version}`).join(', ') || '—'}`} ok={d.required_agreements.every((r) => d.agreements.some((a) => a.agreement_type === r))} />
                  <p className="pt-1 text-[12px] text-fg-tertiary">{tx('Check mark = matches a verified piece of evidence. The representative is decided on the register extract (identity service to follow).')}</p>
                </Card>

                <Card styleVariant="outlined" className="space-y-3 p-5">
                  <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold text-fg">{tx('Approvals per service and country')}</h2><Badge tone={gate?.approved_cells ? 'success' : 'warning'} size="sm">{tx('{a} of {n} approved', { a: gate?.approved_cells ?? 0, n: gate?.total_cells ?? 0 })}</Badge></div>
                  <div className="overflow-x-auto rounded-md border border-stroke-subtle">
                    <table className="w-full text-[13px]">
                      <thead className="bg-surface-secondary text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-tertiary"><tr><th className="px-3 py-2 text-left font-semibold">{tx('Service')}</th>{countries.map((c) => <th key={c} className="w-[210px] px-3 py-2 text-left font-semibold"><Tag tone="neutral">{c}</Tag></th>)}</tr></thead>
                      <tbody>
                        {d.matrix.map((row) => (
                          <tr key={row.service_id} className="border-t border-stroke-subtle align-top">
                            <td className="px-3 py-3"><p className="font-medium text-fg">{row.service_name}</p><p className="text-[12px] text-fg-tertiary">{row.service_code}</p></td>
                            {countries.map((c) => {
                              const cell = row.cells.find((x) => x.country_code === c);
                              if (!cell) return <td key={c} className="px-3 py-3 text-fg-tertiary">—</td>;
                              const st: CellState = cell.status === 'pending' && (requestedCells.has(`${row.service_id}:${c}`) || requestedCells.has(`*:${c}`)) ? 'requested' : cell.status;
                              const Icon = CELL[st].icon;
                              // R1 (Figma 3705:4311): in regulierten Bereichen nur mit gepruefter
                              // Zulassung fuer dieses Land freigebbar — sonst steht "Request
                              // licence" statt Approve/Limit (der Server antwortet 422).
                              const lic = cell.licence;
                              const actions = cellActions(st, lic);
                              return (
                                <td key={c} className="px-3 py-3">
                                  <span className="flex items-center gap-2"><Icon size={15} className={CELL[st].color} /><Badge tone={CELL[st].tone} size="sm">{tx(CELL[st].label)}</Badge></span>
                                  <p className="mt-1 text-[12px] text-fg-tertiary">{cell.limitations ?? (cell.approved_at ? tx('since {date}', { date: fmt(cell.approved_at, locale) }) : '')}</p>
                                  {lic && <LicenceLine licence={lic} country={c} locale={locale} onOpen={(ids) => openDocuments(ids, `${row.service_name} · ${c}`)} />}
                                  <div className="mt-1.5 flex flex-wrap gap-1">{actions.map(([l, a, v]) => <Button key={a} size="sm" variant={v} onClick={() => a === 'approve' || a === 'reopen' ? act(() => decideCoverage(key, cell.coverage_id, { action: a }), `${tx(l)}: ${row.service_name} · ${c}`) : setDialog({ kind: 'cell', cell, action: a })}>{tx(l)}</Button>)}</div>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[12px] text-fg-tertiary">{tx('Cell actions: approve · limit (with note) · reject (with reason) · pause · request evidence. Reject, limit and request need a reason the provider reads.')}</p>
                </Card>

                {d.open_requests.length > 0 && (
                  <Card styleVariant="outlined" className="space-y-2 p-5">
                    <h2 className="text-[15px] font-semibold text-fg">{tx('Open requests')}</h2>
                    {d.open_requests.map((r) => (
                      <div key={r.id} className="flex items-start gap-3 text-[13px]"><AlertCircle size={15} className="mt-0.5 text-icon-warning" /><span className="min-w-0 flex-1"><span className="font-medium text-fg">{known(EVIDENCE_LABEL, r.evidence_type, tx)}{r.country_code ? ` · ${r.country_code}` : ''}{r.service_name ? ` · ${r.service_name}` : ''}</span><span className="block text-[12px] text-fg-tertiary">{r.message} · {fmt(r.requested_at, locale, true)}</span></span><Button size="sm" variant="ghost" onClick={() => act(() => withdrawRequest(key, r.id), tx('Request withdrawn.'))}>{tx('Withdraw')}</Button></div>
                    ))}
                  </Card>
                )}

                {/* Beantwortet, Nachweis wartet auf Pruefung (P01-Befund 02.12.2026):
                    der Reviewer findet den Upload bei SEINER Nachfrage — Land,
                    Leistung, Datei. Entschieden wird weiter am Nachweis unten. */}
                {(d.answered_requests?.length ?? 0) > 0 && (
                  <Card styleVariant="outlined" className="space-y-2 p-5" data-testid="answered-requests">
                    <h2 className="text-[15px] font-semibold text-fg">{tx('Answered requests · waiting for review')}</h2>
                    {d.answered_requests!.map((r) => (
                      <div key={r.id} className="flex items-start gap-3 text-[13px]"><Clock size={15} className="mt-0.5 text-icon-info" /><span className="min-w-0 flex-1"><span className="font-medium text-fg">{known(EVIDENCE_LABEL, r.evidence_type, tx)}{r.country_code ? ` · ${r.country_code}` : ''}{r.service_name ? ` · ${r.service_name}` : ''}</span><span className="block text-[12px] text-fg-tertiary">{r.evidence.original_name ?? tx('Document')}{r.evidence.uploaded_at ? ` · ${tx('uploaded {when}', { when: fmt(r.evidence.uploaded_at, locale, true) })}` : ''} · {tx('not reviewed yet')}</span></span><Button size="sm" variant="ghost" onClick={() => openDocuments([r.evidence.id], null)}>{tx('Open document')}</Button></div>
                    ))}
                    <p className="text-[12px] text-fg-tertiary">{tx('Review each document under Documents / Evidence. An upload is not an approval.')}</p>
                  </Card>
                )}

                <Card styleVariant="outlined" className="space-y-2 p-5">
                  <h2 className="text-[15px] font-semibold text-fg">{tx('Decision log')}</h2>
                  {d.history.length === 0 && <p className="text-[12px] text-fg-tertiary">{tx('Nothing decided yet.')}</p>}
                  {d.history.map((h) => (
                    <div key={h.id} className="flex gap-3 text-[13px]"><span className="w-[120px] shrink-0 text-[12px] text-fg-tertiary">{fmt(h.created_at, locale, true)}</span><span className="min-w-0 flex-1"><span className="block font-medium text-fg">{h.subject} · {h.action}{(h.to ?? h.to_value) ? ` → ${h.to ?? h.to_value}` : ''}</span>{h.reason && <span className="block text-[12px] text-fg-tertiary">{h.reason}</span>}</span><span className="w-[70px] shrink-0 text-right text-[12px] text-fg-tertiary">{h.actor_kind}</span></div>
                  ))}
                </Card>
              </div>

              {/* Rechts: Register + Dokument */}
              <div className="space-y-4">
                <Card styleVariant="outlined" className="space-y-2.5 p-5">
                  <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold text-fg">{tx('Tax ID')}</h2><Badge tone="neutral" size="sm">VIES · {d.registry.vat.status === 'unsupported' ? tx('not applicable') : d.registry.vat.status ?? tx('not checked')}</Badge></div>
                  <KV k={tx('Number')} v={d.registry.vat.vat_id} />
                  <KV k={tx('Issuing country')} v={d.registry.vat.issuing_country ?? null} />
                  <KV k={tx('Kind of ID')} v={d.registry.vat.id_type ? known(TAX_ID_TYPE, d.registry.vat.id_type, tx) : null} />
                  <KV k={tx('Submitted')} v={fmt(d.registry.vat.checked_at, locale, true)} />
                  <p className="text-[12px] text-fg-tertiary">{tx('The provider enters the tax ID; you decide on it in the document list. A VIES answer is a hint for your review, not a decision.')}</p>
                </Card>

              </div>
            </div>
          </>
        )}

        {/* Dialoge: Zell-Aktion mit Grund · Lifecycle mit Grund · Nachfrage */}
        <ReasonDialog dialog={dialog} onClose={() => setDialog(null)} onSubmit={async (reason, extra) => {
          if (!dialog) return;
          if (dialog.kind === 'cell') await act(() => decideCoverage(key, dialog.cell.coverage_id, { action: dialog.action, reason, limitations: dialog.action === 'limit' ? reason : undefined, evidence_type: dialog.action === 'request_info' ? (extra || 'professional_licence') : undefined }), `${tx(ACTION[dialog.action])} · ${dialog.cell.country_code}`);
          if (dialog.kind === 'lifecycle') await act(() => setLifecycle(key, dialog.to, reason), `Status → ${tx(LIFECYCLE[dialog.to].label)}`);
          if (dialog.kind === 'request') await act(() => requestInfo(key, { evidence_type: extra || 'professional_licence', message: reason }), tx('Evidence requested — the provider is notified.'));
          setDialog(null);
        }} />
      </div>
    </AdminShell>
  );
}

function EvidenceDecision({ providerKey, ev, locale, onDone, onRequest }: { providerKey: string; ev: ReviewEvidence; locale: string; onDone: (msg: string) => Promise<void>; onRequest: () => void }) {
  const { tx } = useAdminText();
  const [expires, setExpires] = useState(ev.expires_at ?? '');
  const [next, setNext] = useState('');
  const [notes, setNotes] = useState(ev.reviewer_notes ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const decide = async (result: EvidenceDecision) => {
    if (result === 'rejected' && !notes.trim()) { setErr(tx('A rejection needs a reason the provider can act on.')); return; }
    setBusy(true); setErr(null);
    try { await decideEvidence(providerKey, ev.id, { result, notes: notes.trim() || undefined, expires_at: expires || undefined, next_review_at: next || undefined }); await onDone(`${tx(RESULT[result].label)}: ${known(EVIDENCE_LABEL, ev.evidence_type, tx)}`); }
    catch (e) { setErr(e instanceof Error ? e.message : tx('That did not work.')); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <div className="rounded-md bg-surface-tertiary p-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] text-fg-secondary">
          <span>{ev.original_name ?? (ev.source === 'registry_check' ? taxIdLine(ev, tx) : '—')}{ev.size_bytes ? ` · ${Math.round(ev.size_bytes / 1000)} KB` : ''}{ev.uploaded_at ? ` · ${fmt(ev.uploaded_at, locale)}` : ''}</span>
          {ev.download_url && <a href={ev.download_url} target="_blank" rel="noreferrer" data-testid="document-open" className="flex items-center gap-1 font-semibold text-fg-brand underline underline-offset-2 hover:no-underline">{tx('Open file in a new tab · link valid {n} min', { n: Math.round((ev.download_expires_in_sec ?? 600) / 60) })} <ExternalLink size={12} /></a>}
        </div>
        {ev.source === 'document' && (
          ev.download_url ? <iframe title={ev.original_name ?? tx('Document')} src={ev.download_url} className="mt-2 h-[280px] w-full rounded border border-stroke bg-surface" /> : <div className="mt-2 grid h-[120px] place-items-center rounded border border-dashed border-stroke text-[12px] text-fg-tertiary">{ev.upload_confirmed ? tx('No signed link available.') : tx('Upload not confirmed yet — nothing to show.')}</div>
        )}
      </div>
      <p className="text-[13px] font-medium text-fg">{tx('Decision on this evidence')}</p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="text-[12px] text-fg-tertiary">{tx('Valid until')}<Input type="date" inputSize="sm" value={expires} onChange={(e) => setExpires(e.target.value)} className="mt-1" /></label>
        <label className="text-[12px] text-fg-tertiary">{tx('Next review')}<Input type="date" inputSize="sm" value={next} onChange={(e) => setNext(e.target.value)} className="mt-1" /></label>
      </div>
      <label className="block text-[12px] text-fg-tertiary">{tx('Note (required for a rejection — the provider reads it)')}<Textarea inputSize="sm" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" /></label>
      {err && <p className="text-[12px] text-fg-error">{err}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="success" disabled={busy || (ev.source === 'document' && !ev.upload_confirmed)} onClick={() => decide('reviewed')}>{tx('Verified')}</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => decide('rejected')}>{tx('Reject')}</Button>
        <Button size="sm" variant="secondary" className="ml-auto" onClick={onRequest}>{tx('Request evidence')}</Button>
      </div>
    </div>
  );
}

function ReasonDialog({ dialog, onClose, onSubmit }: { dialog: { kind: 'cell'; cell: MatrixCell; action: CellAction } | { kind: 'lifecycle'; to: LifecycleStatus } | { kind: 'request' } | null; onClose: () => void; onSubmit: (reason: string, extra?: string) => Promise<void> }) {
  const { tx } = useAdminText();
  const [reason, setReason] = useState('');
  const [type, setType] = useState('professional_licence');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setReason(''); setType('professional_licence'); }, [dialog]);
  if (!dialog) return null;
  const title = dialog.kind === 'cell' ? `${tx(ACTION[dialog.action])} · ${dialog.cell.country_code}` : dialog.kind === 'lifecycle' ? tx('Set status → {status}', { status: tx(LIFECYCLE[dialog.to].label) }) : tx('Request evidence');
  const needsType = dialog.kind === 'request' || (dialog.kind === 'cell' && dialog.action === 'request_info');
  const needsReason = dialog.kind === 'request' || (dialog.kind === 'cell' && dialog.action !== 'approve' && dialog.action !== 'reopen') || (dialog.kind === 'lifecycle' && ['paused', 'suspended', 'terminated', 'more_info_required'].includes(dialog.to));
  return (
    <Modal open onClose={onClose} title={title} size="md" footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>{tx('Cancel')}</Button><Button disabled={busy || (needsReason && !reason.trim())} onClick={async () => { setBusy(true); try { await onSubmit(reason.trim(), type); } finally { setBusy(false); } }}>{tx('Confirm')}</Button></div>}>
      <div className="space-y-3">
        {needsType && (
          <label className="block text-[12px] text-fg-tertiary">{tx('Evidence type')}
            <select value={type} onChange={(e) => setType(e.target.value)} className="mt-1 w-full rounded-md border border-stroke bg-surface px-3 py-2 text-[13px] text-fg">
              {Object.entries(EVIDENCE_LABEL).map(([k, l]) => <option key={k} value={k}>{tx(l)}</option>)}
            </select>
          </label>
        )}
        <label className="block text-[12px] text-fg-tertiary">{needsReason ? tx('Reason — the provider reads this') : tx('Note (optional)')}
          <Textarea inputSize="sm" rows={4} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1" placeholder={dialog.kind === 'request' ? tx('e.g. Please provide the tax-advisory license for Austria (chamber certificate or register extract).') : ''} />
        </label>
        <p className="text-[12px] text-fg-tertiary">{tx('Plain, actionable, no deadline threats. The provider sees exactly this text in the Verification Center and by email.')}</p>
      </div>
    </Modal>
  );
}
