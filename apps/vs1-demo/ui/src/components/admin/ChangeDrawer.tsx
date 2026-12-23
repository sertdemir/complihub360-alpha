import { useEffect, useRef, useState } from 'react';
import { fieldLabel, useAdminText, type AdminText, type Tx } from '../../pages/admin/adminText';
import { Drawer } from '../ui/Drawer';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Banner } from '../ui/Banner';
import { Textarea } from '../ui/Textarea';
import { Skeleton } from '../ui/Skeleton';
import { ApiError } from '../../api/client';
import { decideChange, fetchChangeDetail, type ChangeDecision, type ChangeDetail } from '../../api/review';

// ─── Change request entscheiden (Canvas E V1, 2026-10-01; gilt ab: E V2) ────
// Drawer aus der Queue: vorher/nachher, Fristklasse, wen es betrifft, dann
// entscheiden. Welche Entscheidung erlaubt ist, haengt an der Wirkung — die
// Regel liegt beim Server (providerReview.ts DECISIONS), hier nur gespiegelt.
// Begruendung ist Pflicht, wo der Partner sie liest. Deutsch und Englisch wie
// der Rest des Admin-Bereichs (adminText.ts).

const DEADLINE: Record<string, { label: AdminText; tone: BadgeTone }> = {
  immediate_24h: { label: '24 hours', tone: 'error' },
  within_3_business_days: { label: 'within 3 business days', tone: 'warning' },
  before_effective_date: { label: 'before effective date', tone: 'warning' },
};
const ACTIONS: Record<string, Array<{ decision: ChangeDecision; label: AdminText; variant: 'primary' | 'secondary' | 'danger'; needsNote: boolean }>> = {
  held: [
    { decision: 'approve', label: 'Approve', variant: 'primary', needsNote: false },
    { decision: 'reject', label: 'Reject with reason', variant: 'danger', needsNote: true },
    { decision: 'require_reverification', label: 'Require re-verification', variant: 'secondary', needsNote: true },
  ],
  applied: [
    { decision: 'approve', label: 'Confirm', variant: 'primary', needsNote: false },
    { decision: 'require_reverification', label: 'Require re-verification', variant: 'secondary', needsNote: true },
  ],
  pause: [
    { decision: 'resume', label: 'Resume services', variant: 'primary', needsNote: false },
    { decision: 'keep_paused', label: 'Keep paused', variant: 'secondary', needsNote: true },
  ],
};
const EFFECT_INFO: Record<string, AdminText> = {
  held: 'Waiting — not live. Users still see the previous value.',
  applied: 'Already live — reported fact (name, address, representative). Confirm or ask for a document.',
  pause: 'Material event — the listed services are paused and out of matching.',
};

const show = (v: unknown, tx: Tx, region: string, field = '') => {
  if (v == null || v === '') return '—';
  if (field.startsWith('price_') && typeof v === 'number') return new Intl.NumberFormat(region, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v);
  if (field === 'completion_days_estimate' && typeof v === 'number') return tx('{n} days', { n: v });
  if (field === 'response_time_hours' && typeof v === 'number') return `${v} h`;
  return Array.isArray(v) ? (v.length ? v.join(', ') : '—') : String(v);
};
const dayIn = (iso: string, region: string) => new Date(iso).toLocaleDateString(region, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
/** Werktage (Mo–Fr) von heute bis zum Datum, ohne heute. Feiertage kennt die Rechnung nicht. */
function businessDaysUntil(iso: string, now = new Date()): number {
  const end = new Date(iso).getTime();
  let n = 0;
  for (let d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)); d.getTime() < end; d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) n++;
  }
  return n;
}

export function ChangeDrawer({ providerKey, providerName, changeId, onClose, onDecided }: { providerKey: string; providerName: string; changeId: string | null; onClose: () => void; onDecided: () => void }) {
  const { tx, lang } = useAdminText();
  const region = lang === 'de' ? 'de-DE' : 'en-GB';
  const day = (iso: string) => dayIn(iso, region);
  // Der Ladeeffekt soll beim Sprachwechsel nicht neu laden (die Notiz ginge verloren).
  const txRef = useRef(tx);
  txRef.current = tx;
  const [detail, setDetail] = useState<ChangeDetail | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // V2 (11.10.2026): die Notiz ist das eine Feld. Fehlt sie fuer eine
  // Entscheidung, die der Partner liest, steht der Satz an der Notiz
  // (role="alert") und der Fokus geht hinein — nicht mehr oben im Banner.
  const [noteMissing, setNoteMissing] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setDetail(null); setNote(''); setErr(null); setNoteMissing(false);
    if (changeId) fetchChangeDetail(providerKey, changeId).then(setDetail).catch(() => setErr(txRef.current('This change could not be loaded.')));
  }, [providerKey, changeId]);

  const decide = async (decision: ChangeDecision, needsNote: boolean) => {
    if (!changeId) return;
    if (busy) return;
    if (needsNote && !note.trim()) { setNoteMissing(true); noteRef.current?.focus(); return; }
    setBusy(true); setErr(null); setNoteMissing(false);
    try { await decideChange(providerKey, changeId, decision, note.trim()); onDecided(); onClose(); }
    catch (e) {
      setErr(e instanceof ApiError && e.status === 409 && /live value/i.test(e.message)
        ? tx('The live value changed since this was submitted. Reject it with a note instead.')
        : e instanceof Error ? e.message : tx('The decision could not be saved.'));
    } finally { setBusy(false); }
  };

  const c = detail?.change;
  const dl = c ? DEADLINE[c.deadline_class] : null;
  const fields = c && c.effect !== 'pause' ? Object.keys(c.old_value ?? {}) : [];
  // E V2 (04.10.2026): das "gilt ab"-Datum ist die Frist. Unter drei
  // Werktagen warnt der Drawer; eine Freigabe davor plant die Aenderung ein.
  const open = !!c && ['submitted', 'under_review'].includes(c.status);
  const dated = c && c.effect === 'held' && c.effective_at ? c.effective_at : null;
  const future = !!dated && new Date(dated).getTime() > Date.now();
  const left = future ? businessDaysUntil(dated!) : 0;
  const days = future ? Math.ceil((new Date(dated!).getTime() - Date.now()) / 86400_000) : 0;
  const due = dated && open ? { label: future ? (days === 1 ? tx('due in 1 day') : tx('due in {n} days', { n: days })) : tx('effective date passed'), tone: (future && left >= 3 ? 'neutral' : 'warning') as BadgeTone } : null;
  return (
    <Drawer open={!!changeId} onClose={onClose} size="lg" eyebrow={tx('Change request')} title={`${providerName} · ${c ? fieldLabel(c.event_type ?? c.change_type.split(',')[0], lang) : '…'}`}
      headerExtra={due ? <Badge tone={due.tone} size="sm">{due.label}</Badge> : dl ? <Badge tone={dl.tone} size="sm">{tx(dl.label)}</Badge> : null}
      footer={c && ['submitted', 'under_review'].includes(c.status) ? (
        <div className="flex flex-wrap items-center gap-2">
          {(ACTIONS[c.effect] ?? []).map((a) => {
            // Ein veralteter Live-Wert sperrt die Freigabe — ein Zustand, kein
            // Eingabefehler. Der Grund steht neben den Knoepfen.
            const staleLock = a.decision === 'approve' && c.effect === 'held' && !!detail?.stale;
            return <Button key={a.decision} size="sm" variant={a.variant} disabled={busy || staleLock} aria-describedby={staleLock ? 'change-stale-reason' : undefined} onClick={() => decide(a.decision, a.needsNote)}>{a.decision === 'approve' && c.effect === 'held' && future ? tx('Approve · schedules for {date}', { date: day(dated!) }) : tx(a.label)}</Button>;
          })}
          {c.effect === 'held' && detail?.stale && <p id="change-stale-reason" className="text-[12px] text-fg-tertiary">{tx('Approve is unavailable: the live value changed since this was submitted.')}</p>}
        </div>
      ) : null}>
      {!detail && !err && <Skeleton variant="rect" height={220} />}
      {err && <Banner status="warning" role="alert" title={err} className="mb-4" />}
      {c && detail && (
        <div className="space-y-5 text-[13px]">
          <p className="text-fg-tertiary">
            {detail.service ? `${detail.service.service_name} · ` : ''}{tx('submitted {when}', { when: new Date(c.submitted_at).toLocaleString(region, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) })}
            {dated ? ` · ${tx('effective from {date}', { date: day(dated) })}` : ''}
            {c.status === 'under_review' ? ` · ${tx('under review')}` : ''}
          </p>
          {open && dated && (future ? left < 3 : true) && (
            <Banner status="warning" title={future
              ? tx('Less than 3 business days left. Approved after {date}, the change applies from your approval, never backdated.', { date: day(dated) })
              : tx('The effective date has passed. Approved now, the change applies from your approval, never backdated.')} />
          )}
          <p className="text-fg-secondary">{EFFECT_INFO[c.effect] && tx(EFFECT_INFO[c.effect])}</p>
          {detail.stale && <Banner status="warning" title={tx('The live value changed since this was submitted — approving would overwrite it. Reject with a note instead.')} />}
          {c.effect !== 'pause' ? (
            <div className="overflow-hidden rounded-lg border border-stroke">
              <div className="grid grid-cols-3 bg-surface-secondary px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-tertiary"><span>{tx('Field')}</span><span>{tx('Before')}</span><span>{tx('After')}</span></div>
              {fields.map((k) => (
                <div key={k} className="grid grid-cols-3 border-t border-stroke-subtle px-3 py-2">
                  <span className="text-fg-secondary">{fieldLabel(k, lang)}</span><span>{show(c.old_value?.[k], tx, region, k)}</span><span className="font-semibold text-fg-brand">{show(c.new_value?.[k], tx, region, k)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-stroke p-3">
              <p className="font-medium text-fg">{fieldLabel(c.event_type ?? '', lang)} · {tx('since {date}', { date: show(c.occurred_on, tx, region) })}</p>
              <p className="mt-1 text-fg-secondary">{tx('{n} service(s) paused', { n: (c.affected_service_ids ?? []).length })}</p>
            </div>
          )}
          {c.provider_note && <p className="rounded-lg bg-surface-secondary px-3 py-2 text-fg-secondary"><span className="font-medium text-fg">{tx('Provider note:')}</span> {c.provider_note}</p>}
          <div className="rounded-lg bg-surface-secondary px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-tertiary">{tx('User impact')}</p>
            <p className="mt-1 text-fg-secondary">
              {c.effect === 'pause'
                ? tx('{n} upcoming booking(s) with this provider. Affected users were told by email and see a notice on their appointment.', { n: detail.upcoming_bookings })
                : future && c.effect === 'held'
                  ? tx('{n} upcoming booking(s) keep their booked price (price snapshot). Approved now, the new value is scheduled for {date}; until then users see the current value.', { n: detail.upcoming_bookings, date: day(dated!) })
                  : tx('{n} upcoming booking(s) keep their booked price (price snapshot). New users see the new value after approval.', { n: detail.upcoming_bookings })}
            </p>
          </div>
          {['submitted', 'under_review'].includes(c.status) && (
            <div>
              <label htmlFor="change-note" className="mb-1 block text-[12px] font-medium text-fg-secondary">{tx('Note to the provider (required for reject, re-verification and keeping paused)')}</label>
              <Textarea id="change-note" ref={noteRef} inputSize="sm" rows={3} value={note} maxLength={1000} error={noteMissing}
                onChange={(e) => { setNote(e.target.value); if (e.target.value.trim()) setNoteMissing(false); }}
                aria-invalid={noteMissing || undefined} aria-describedby={noteMissing ? 'change-note-error' : undefined} />
              {noteMissing && <p id="change-note-error" role="alert" className="mt-1.5 text-[12px] leading-snug text-fg-error">{tx('Please add a note — the provider will read it.')}</p>}
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
