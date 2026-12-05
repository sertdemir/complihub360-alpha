import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MoreHorizontal, Inbox, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useWizardDrawer } from '../../components/user/WizardDrawer';
import { EmptyState } from '../../components/user/EmptyState';
import { Button, outlineBrandClass } from '../../components/ui/Button';
import { RequestCard, type RequestStatus } from '../../components/ui/RequestCard';
import { ThreadDrawer } from '../../components/shared/ThreadDrawer';
import { RequestActionsDrawer, type RequestActionsTarget } from '../../components/user/RequestActionsDrawer';
import { useRequestContext } from '../../lib/requestContext';
import type { UserRequestRow } from '../../api/requests';
import { runSearch, type AnonProvider } from '../../api/search';
import type { SearchProfile } from '../../components/wizard/WizardContext';
import { AlternativeMatchPanel, pickAlternative } from '../../components/user/AlternativeMatchPanel';
import { PartnerDrawer } from '../../components/user/PartnerDrawer';

// ─── Anfragen — der Reiter in der Termine-Seite ──────────────────────────────
// Canvas "Anfragen · Varianten" (Nutzer-Wahl 2026-09-01): 1C — Anfragen ist
// Teil von Termine (eine Beziehung, zwei Lebensphasen: vor und nach der
// Zusage). Die Zeilen kommen als Props aus der TerminePage, die beide Listen
// laedt — der Reiter selbst haelt nur Anzeige-Zustand (Drawer, Rueckzug).
//
//   2B — die Unterzeile sagt, was auf den Nutzer WARTET, nicht wie viele
//        Zeilen es gibt. Der tote CSV-Link ("href=#") ist ersatzlos raus.
//   3B — Abschnitte nach "wer ist am Zug", wie auf dem Termine-Reiter:
//        "Wartet auf Sie" (Antwort liegt vor, abgelaufen, abgelehnt) zuoberst,
//        dann "Wartet auf den Anbieter", dann Abgeschlossen. Die Status-Chips
//        und der Sortier-Knopf ohne Handler entfallen.
//   4B — die Frist steht in der Zeile: Restzeit + schmaler Balken (unter
//        4 Std. gold, abgelaufen rot). Die RequestCard KONNTE das immer —
//        die Nutzer-Seite hat slaValue nur nie uebergeben. Dazu: deutsche
//        Zeitangaben (Intl.RelativeTimeFormat) und uebersetzte Bereichs-/
//        Marktnamen statt roher Slugs ("tax-vat · IT").

// Seit 1 V3 (2026-10-01) gemeinsam mit der Partnerseite in lib/requestContext.
export { SLUG_TO_I18N, relZeit } from '../../lib/requestContext';

const KEEP_WAITING_KEY = 'ch360_keep_waiting';

export function AnfragenTab({ rows }: { rows: UserRequestRow[] | null }) {
  const { t } = useTranslation('userws');
  const { openWizard } = useWizardDrawer();
  const [threadFor, setThreadFor] = useState<string | null>(null);
  // Deep-Link (Glocke, Suche): ?thread=<uuid> oeffnet den Verlauf direkt.
  const [searchParams, setSearchParams] = useSearchParams();
  const deepThread = searchParams.get('thread');
  if (deepThread && threadFor !== deepThread) setThreadFor(deepThread);
  const [actionsFor, setActionsFor] = useState<RequestActionsTarget | null>(null);
  const [withdrawnIds, setWithdrawnIds] = useState<Set<string>>(new Set());
  const navigate = useNavigate();
  const { locale = 'en' } = useParams();
  // "Keep Waiting" blendet den Hinweis fuer diese Anfrage aus — je Browser,
  // die Frist bleibt in der Zeile stehen. Ohne Speicher (privates Fenster)
  // kommt er beim naechsten Laden wieder; das ist harmlos.
  const [waiting, setWaiting] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(KEEP_WAITING_KEY) ?? '[]') as string[]); } catch { return new Set(); }
  });
  const keepWaiting = (uuid: string) => setWaiting((prev) => {
    const next = new Set(prev).add(uuid);
    try { localStorage.setItem(KEEP_WAITING_KEY, JSON.stringify([...next])); } catch { /* kein Speicher */ }
    return next;
  });

  // 11A (Canvas-Wahl 28.11.2026): "See Another Match" sucht im Bereich und
  // Markt der Anfrage einen anderen Anbieter und zeigt ihn hier, anonym.
  // Findet die Suche keinen (oder kennt die Anfrage den Ref nicht), bleibt es
  // beim bisherigen Weg zur Bereichsseite — die Copy "Another provider may be
  // available" erscheint nur, wenn es wirklich einen gibt.
  const [alternatives, setAlternatives] = useState<Record<string, AnonProvider | 'loading'>>({});
  const [review, setReview] = useState<{ provider: AnonProvider; area: string; country: string } | null>(null);
  const seeAnotherMatch = async (r: UserRequestRow) => {
    const toArea = () => navigate(`/${locale}/dashboard/workbench/${r.category ?? ''}`);
    if (!r.category || !r.country || !r.providerRef) { toArea(); return; }
    setAlternatives((prev) => ({ ...prev, [r.uuid]: 'loading' }));
    let alt: AnonProvider | null = null;
    try {
      const res = await runSearch({ country: r.country, categories: [r.category] as SearchProfile['categories'] });
      alt = pickAlternative(res.providers ?? [], r.providerRef);
    } catch { alt = null; }
    setAlternatives((prev) => { const next = { ...prev }; if (alt) next[r.uuid] = alt; else delete next[r.uuid]; return next; });
    if (!alt) toArea();
  };
  const keepCurrent = (uuid: string) => {
    setAlternatives((prev) => { const next = { ...prev }; delete next[uuid]; return next; });
    keepWaiting(uuid);
  };

  const effective = (rows ?? []).map((r) => {
    if (withdrawnIds.has(r.uuid)) {
      return { ...r, status: 'closed' as RequestStatus, statusLabel: 'Withdrawn', bucket: 'closed' as const, rawStatus: 'withdrawn', slaDeadline: null };
    }
    // Matrix-Befund 4 (2026-09-05): reisst der Anbieter nach der Bestaetigung
    // die Antwortfrist, blieb die Zeile fuer immer "wartet auf den Anbieter".
    // Jetzt wandert sie zu "wartet auf Sie" — Ihre Entscheidung steht an.
    if (r.bucket === 'confirmed' && r.slaDeadline && new Date(r.slaDeadline).getTime() <= Date.now()) {
      return { ...r, bucket: 'overdue' as const, replyOverdue: true };
    }
    return r;
  });

  // 3B: drei Abschnitte, sortiert danach, wer am Zug ist.
  const aufSie = effective.filter((r) => r.bucket === 'replied' || r.bucket === 'overdue');
  const aufAnbieter = effective.filter((r) => r.bucket === 'confirm' || r.bucket === 'confirmed');
  const abgeschlossen = effective.filter((r) => r.bucket === 'closed' || r.bucket === 'active');

  const { kontext, anbieter } = useRequestContext();

  // 4B: die gerade laufende Frist als Restzeit + Balkenanteil.
  const frist = (r: UserRequestRow) => {
    // 2B (2026-09-05): Fristen gehoeren immer dem Anbieter (24 h bestaetigen,
    // 48 h antworten). "verpasst" statt "abgelaufen" — sonst las es sich, als
    // haetten SIE etwas versaeumt.
    // D1 (Canvas 09.10.2026): verpasst in Amber, nicht Rot — Rot las sich wie
    // ein Fehler des Nutzers. Der Balken bleibt voll, damit die Frist sichtbar
    // abgelaufen ist und nicht leer wirkt.
    if (r.bucket === 'overdue') return { label: t('requests.slaMissed'), tone: 'warn' as const, pct: 100 };
    if (!r.slaDeadline) return null;
    const left = new Date(r.slaDeadline).getTime() - Date.now();
    if (left <= 0) return { label: t('requests.slaMissed'), tone: 'warn' as const, pct: 100 };
    const h = Math.floor(left / 3_600_000);
    const m = Math.floor((left % 3_600_000) / 60_000);
    return {
      label: h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`,
      tone: left <= 4 * 3_600_000 ? ('warn' as const) : ('ok' as const),
      pct: Math.max(3, Math.min(100, Math.round((left / (r.slaWindowMs ?? 24 * 3_600_000)) * 100))),
    };
  };

  const oeffnen = (r: UserRequestRow) => setThreadFor(r.uuid);
  const knopf = (r: UserRequestRow) => {
    const label = r.bucket === 'replied' ? t('requests.actionRead') : t('requests.actionOpen');
    const variant = r.bucket === 'replied' ? 'primary' as const : 'secondary' as const;
    // Unter 600 px (Compass Request Card, Layout=Mobile): volle Breite, 44 px hoch.
    return <Button size="sm" variant={variant} className="max-sm:h-[44px] max-sm:flex-1" onClick={() => oeffnen(r)}>{label}</Button>;
  };

  // warn in der Status-Skala, nicht im Gold: Gold traegt Verified Provider (Compass).
  const FRIST_TONE = { ok: 'text-fg-brand', warn: 'text-warning-text dark:text-warning-300', err: 'text-error-700 dark:text-error-300' };
  const BALKEN_TONE = { ok: 'bg-brand', warn: 'bg-warning-500', err: 'bg-error-500' };

  const karte = (r: UserRequestRow & { replyOverdue?: boolean }) => {
    const f = frist(r);
    const overduePanel = r.replyOverdue && !waiting.has(r.uuid);
    const alt = alternatives[r.uuid];
    return (
      <div key={r.uuid}>
      <RequestCard
        className="rounded-none border-0 border-t border-stroke-subtle bg-transparent px-5 sm:px-5"
        context={kontext({ category: r.category, country: r.country, createdAt: r.createdAt, ref: r.id }) || r.meta}
        status={r.status}
        statusLabel={r.statusLabel ? t(`status.${STATUS_KEY[r.statusLabel] ?? ''}`, r.statusLabel) : r.statusLabel}
        company={anbieter(r)}
        slaLabel={t('requests.slaLabelProvider')}
        slaValue={f ? (
          <span className="block">
            <span className={`text-[12px] font-medium sm:text-[15px] ${FRIST_TONE[f.tone]}`}>{f.label}</span>
            <span aria-hidden="true" className="mt-0.5 block h-1 overflow-hidden rounded-full bg-surface-tertiary sm:mt-1">
              <span className={`block h-full rounded-full ${BALKEN_TONE[f.tone]}`} style={{ width: `${f.pct}%` }} />
            </span>
          </span>
        ) : undefined}
        action={
          <div className="flex items-center gap-2 sm:gap-1.5">
            {knopf(r)}
            <button
              type="button"
              aria-label={t('requests.requestActionsAria')}
              onClick={() => setActionsFor({ uuid: r.uuid, idLine: r.id, company: anbieter(r), statusLabel: String(r.statusLabel), rawStatus: r.rawStatus })}
              className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-xl border border-stroke bg-surface text-fg-tertiary transition-colors hover:border-elevate/25 hover:text-fg sm:h-8 sm:w-8 sm:rounded-lg sm:border-elevate/10 sm:bg-transparent"
            >
              <MoreHorizontal aria-hidden="true" className="h-6 w-6 sm:h-[15px] sm:w-[15px]" />
            </button>
          </div>
        }
      />
      {/* D1 (Figma 3634:3053): der abgenommene Zustand unter der Anfrage.
          "See Another Match" zeigt eine Alternative an Ort und Stelle (11A,
          Figma 4416:6844) — geteilt wird dabei nichts; das passiert erst bei
          einer neuen Buchung mit der Pruefung davor (I2). */}
      {overduePanel && alt && alt !== 'loading' && (
        <div className="px-5 pb-4">
          <AlternativeMatchPanel
            provider={alt}
            onReview={() => setReview({ provider: alt, area: r.category ?? '', country: r.country ?? '' })}
            onKeep={() => keepCurrent(r.uuid)}
          />
        </div>
      )}
      {overduePanel && (!alt || alt === 'loading') && (
        <div className="px-5 pb-4">
          <div role="status" className="flex items-start gap-3.5 rounded-xl border border-stroke-subtle bg-surface-secondary px-[18px] py-4">
            <Clock size={18} className="mt-0.5 shrink-0 text-warning-text dark:text-warning-300" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-body-sm font-bold text-fg">{t('common:states.providerResponseOverdue.heading')}</p>
              <p className="mt-1 text-body-xs leading-relaxed text-fg-secondary">{t('common:states.providerResponseOverdue.message')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" className={outlineBrandClass} onClick={() => keepWaiting(r.uuid)}>{t('common:states.actions.keepWaiting')}</Button>
                <Button size="sm" variant="ghost" className="text-fg-brand" disabled={alt === 'loading'} onClick={() => { void seeAnotherMatch(r); }}>
                  {t('common:states.actions.seeAnotherMatch')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    );
  };

  const abschnitt = (key: string, liste: UserRequestRow[], warn = false) => (
    liste.length > 0 && (
      <section>
        <p className={`px-5 pb-1.5 pt-3.5 text-[10.5px] font-bold uppercase tracking-[0.05em] ${warn ? 'text-warning-800 dark:text-amber-300' : 'text-fg-tertiary'}`}>
          {t(key)} · {liste.length}
        </p>
        {liste.map(karte)}
      </section>
    )
  );

  // 1C (2026-09-05): Anfragen sind der Posteingang UNTER den Terminen — eine
  // Karte mit Zaehlern im Kopf statt einer eigenen H1. Die Unterzeile zaehlt,
  // wer am Zug ist; wartet etwas auf Sie, steht sie fett.
  const counts = { you: aufSie.length, provider: aufAnbieter.length, done: abgeschlossen.length };

  // Leerzustand ohne Posteingangs-Rahmen (Nutzer-Vorgabe 2026-09-05): die
  // Karte steht dann genau wie die Termine-Leerkarte darueber — gleiche
  // Breite, gleiche Form, kein breiter Kasten mit Kopfzeile drumherum.
  const leer = rows !== null && effective.length === 0;

  return (
    <section id="anfragen" className="scroll-mt-6">
      {leer ? (
        <EmptyState
          icon={Inbox}
          title={t('requests.emptyTitle')}
          body={t('requests.emptyBody')}
          cta={{ label: t('requests.emptyCta'), onClick: () => openWizard() }}
          steps={[
            { title: t('requests.emptyStep1Title'), body: t('requests.emptyStep1Body') },
            { title: t('requests.emptyStep2Title'), body: t('requests.emptyStep2Body') },
            { title: t('requests.emptyStep3Title'), body: t('requests.emptyStep3Body') },
          ]}
        />
      ) : (
      <div className="overflow-hidden rounded-xl border border-stroke bg-surface">
        <div className="flex items-start justify-between gap-4 border-b border-stroke-subtle bg-surface-secondary px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-copy text-[20px] font-bold leading-tight text-fg">{t('requests.inboxTitle')}</h2>
            <p className={`mt-0.5 text-[12px] ${aufSie.length > 0 ? 'font-semibold text-fg' : 'text-fg-secondary'}`}>
              {rows === null ? '…' : t('requests.inboxCounts', counts)}
            </p>
          </div>
          <button type="button" onClick={() => openWizard()} className="shrink-0 text-[12px] font-bold text-fg-brand underline underline-offset-2 hover:text-fg">
            {t('requests.findProvider')}
          </button>
        </div>
        <div className="pb-1.5">
          {abschnitt('requests.secYou', aufSie, true)}
          {abschnitt('requests.secProvider', aufAnbieter)}
          {abschnitt('requests.secDone', abgeschlossen)}
        </div>
      </div>
      )}

      <PartnerDrawer
        open={review !== null}
        onClose={() => setReview(null)}
        provider={review?.provider ?? null}
        opportunity={review ? { areaCode: review.area, countries: [review.country] } : null}
      />
      <ThreadDrawer open={!!threadFor} engagementId={threadFor} viewer="user" onClose={() => { setThreadFor(null); if (deepThread) { searchParams.delete('thread'); setSearchParams(searchParams, { replace: true }); } }} />
      <RequestActionsDrawer
        target={actionsFor}
        onClose={() => setActionsFor(null)}
        onOpenThread={(uuid) => setThreadFor(uuid)}
        onWithdrawn={(uuid) => setWithdrawnIds((prev) => new Set(prev).add(uuid))}
      />
    </section>
  );
}

// Live/fixture UI labels → userws keys (display only; raw values untouched).
export const STATUS_KEY: Record<string, string> = {
  'Awaiting confirmation': 'awaitingConfirmation', 'Active': 'active',
  'Provider replied': 'providerReplied', 'Provider confirmed': 'providerConfirmed', 'Withdrawn': 'withdrawn',
  'Declined': 'declined', 'Expired': 'expired',
};
