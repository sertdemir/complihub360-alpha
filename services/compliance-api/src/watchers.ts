import * as crypto from "node:crypto";
import { structuredLog } from "@complihub360/types";
import { supabaseApi } from "./supabase.js";
import { runBillingReadinessTick, runChargeReconcileTick } from "./leadCharge.js";
import { runInvoiceRetryTick, runInvoiceSyncTick } from "./invoiceRetry.js";
import { runApiRequestLogRetentionTick } from "./apiRoutes.js";
import { runSubscriptionPeriodTick } from "./subscriptions.js";
import { runScheduledChanges } from "./changeSchedule.js";
import { runAppointmentReminderTick, runRebookTick } from "./attendanceWatch.js";
import { isKnownCountry } from "@complihub/compliance-engine";
import { accountLocale, providerLocale } from "./mailLocale.js";
import { sendMagicLinkMail, sendReviewMail, sendMarketCoveredMail, sendProviderCoveredMail, type MagicLinkMailOutcome } from "./mailer.js";
import { notify } from "./notifications.js";
import { runDisclosureAuditTick } from "./disclosure.js";
import { recordWatcherRun } from "./opsLog.js";

// ─── SLA Watchers (Beta) ──────────────────────────────────────────────────────
// An in-process scheduler that makes the SLA/Trust loop autonomous on Staging,
// where inbound webhooks (Stripe, n8n) are blocked by Basic Auth. One tick every
// WATCHERS_TICK_MS runs three passes against Supabase:
//
//   1. reminder — a request awaiting confirm whose deadline is within
//      SLA_REMINDER_LEAD_HOURS gets a fresh magic-link nudge (reuses issueReminder,
//      i.e. the same core as the manual POST /remind route).
//   2. breach   — a past-deadline still-open request records an `sla_breach` and
//      bumps providers.breach_count; at SLA_BREACH_DOWNGRADE_THRESHOLD the partner
//      is downgraded (partner_status='downgraded').
//   3. expiry   — a request past its confirm deadline transitions to 'expired' and
//      its open magic-link tokens are burned.
//
// Idempotency is the event_log: every action writes a marker event and every pass
// skips engagements that already have their marker. SHADOW mode writes `*_shadow`
// markers and performs NO side effects (no mail, no status/provider mutation) — and
// guards only against shadow markers, so flipping WATCHERS_SHADOW=false later lets
// the real actions fire exactly once.
//
// Single-container assumption for Beta; a Postgres advisory lock for multi-replica
// safety is a follow-up (noted in docs/n8n-sla-watchdog.md).

const OPEN_CONFIRM = ["created", "delivered", "viewed"] as const;

const bool = (v: string | undefined, dflt: boolean): boolean =>
    v === undefined ? dflt : /^(1|true|yes|on)$/i.test(v);

const num = (v: string | undefined, dflt: number): number => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : dflt;
};

export const watcherConfig = {
    get enabled() { return bool(process.env.WATCHERS_ENABLED, true); },
    get shadow() { return bool(process.env.WATCHERS_SHADOW, true); },
    get tickMs() { return num(process.env.WATCHERS_TICK_MS, 5 * 60 * 1000); },
    get reminderLeadMs() { return num(process.env.SLA_REMINDER_LEAD_HOURS, 4) * 60 * 60 * 1000; },
    get downgradeThreshold() { return num(process.env.SLA_BREACH_DOWNGRADE_THRESHOLD, 3); },
    // Review watchdog (decision 2026-08-06): both sides review within 2 days.
    get reviewDeadlineMs() { return num(process.env.REVIEW_DEADLINE_HOURS, 48) * 60 * 60 * 1000; },
};

type Engagement = {
    id: string;
    // Der Anfragende. Gebraucht, um ihn zu benachrichtigen, wenn seine Anfrage
    // ablaeuft — das ist der eine Fall im Waechter, der jemanden etwas angeht.
    user_id?: string | null;
    provider_key: string;
    country: string;
    category: string;
    message?: string;
    status: string;
    sla_confirm_deadline?: string | null;
    sla_reply_deadline?: string | null;
};

type EventRow = { type: string; payload?: Record<string, unknown> | null };

export interface TickSummary {
    shadow: boolean;
    /** Ein vorheriger Lauf war noch nicht fertig — dieser hat nichts getan. */
    skipped?: boolean;
    scanned: number;
    reminders: number;
    breaches: number;
    downgrades: number;
    expiries: number;
    errors: number;
    reviewRequests: number;
    reviewWarnings: number;
    reviewDowngrades: number;
    evidenceExpiringNotices: number;
    evidenceExpired: number;
    reverificationDue: number;
    marketCoveredNotices: number;
    providerCoveredNotices: number;
    billingSynced: number;
    subscriptionPeriodsRolled: number;
    scheduledChangesApplied: number;
    scheduledChangesStale: number;
    billingChanged: number;
    /** B1: offene Belastungsausgaenge, die mit Stripe abgeglichen wurden. */
    chargesReconciled: number;
    chargesRefunded: number;
    appointmentReminders: number;
    rebookReminders: number;
    creditsIssued: number;
    rebookDeadlinesClosed: number;
    invoiceRetryNotices: number;
    invoiceRetryAttempts: number;
    invoiceRetryPaid: number;
    invoicesSynced: number;
    apiRequestLogPruned: number;
    disclosureAudited: number;
    disclosureReleased: number;
}

// ─── Shared reminder core ─────────────────────────────────────────────────────
// Extracted from POST /api/v1/engagement/:id/remind so the route and the watcher
// issue reminders through one code path. Returns a coarse outcome the caller maps
// to HTTP (route) or counts (watcher).
export async function issueReminder(
    engagementId: string,
    opts: { auto: boolean } = { auto: false },
): Promise<"ok" | "not_found" | "invalid_state" | "error"> {
    try {
        const eng = (await supabaseApi.select("engagement_requests", { id: engagementId }, { limit: 1 })) as Engagement[];
        if (!eng[0]) return "not_found";
        if (!OPEN_CONFIRM.includes(eng[0].status as typeof OPEN_CONFIRM[number])) return "invalid_state";

        // Zuerst alles lesen, was der Versand braucht: der Marker unten sperrt
        // die automatische Erinnerung fuer diese Anfrage. Scheiterte ein Lesen
        // erst danach, stuende "gesendet" im Protokoll, ohne dass eine Mail
        // ging — und kein Lauf versuchte es wieder.
        const provRows = (await supabaseApi.select("providers", { provider_key: eng[0].provider_key }, { limit: 1 })) as
            Array<{ name: string; contact_email?: string | null }>;

        const correlationId = crypto.randomUUID();
        const magicLinks: Record<string, string> = {};
        for (const action of ["confirm", "reply", "decline"] as const) {
            const rawToken = crypto.randomBytes(32).toString("base64url");
            const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
            await supabaseApi.insert("magic_link_tokens", {
                engagement_id: engagementId,
                action,
                token_hash: tokenHash,
                expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            });
            magicLinks[action] = `?id=${engagementId}&token=${rawToken}`;
        }

        await supabaseApi.insert("event_log", {
            type: "sla_reminder_sent",
            // `stage` ist der Schluessel, auf den der Erinnerungs-Pass prueft
            // (`<id>:confirm`). Ohne ihn erkannte der Pass seine eigene
            // Erinnerung nicht und schickte sie bei jedem Lauf neu — auf
            // Staging 84 Mails an zwei Anbieter in zwei Tagen (1./2.9.2026).
            // Eine Erinnerung von Hand zaehlt nicht als die automatische.
            payload: { engagementId, provider_key: eng[0].provider_key, auto: opts.auto, stage: opts.auto ? "confirm" : "manual" },
        });
        const mailed = await sendMagicLinkMail({
            engagementId,
            providerKey: eng[0].provider_key,
            providerName: provRows[0]?.name || eng[0].provider_key,
            contactEmail: provRows[0]?.contact_email ?? null,
            country: eng[0].country,
            category: eng[0].category,
            message: eng[0].message || "",
            magicLinks,
            correlationId,
            reminder: true,
            locale: await providerLocale(supabaseApi, eng[0].provider_key),
        }).catch((): MagicLinkMailOutcome => "failed");

        // Die Notiz erst nach dem Versuch, und nur, was feststeht: der Link
        // ist ausgestellt — ob die Mail ankam, wissen wir nicht. Bis 23.10.2026
        // stand hier vor dem Versand "the provider received", auch ohne
        // Adresse (DNA: Unsicherheit nie hinter selbstsicherer Sprache).
        await supabaseApi.insert("engagement_messages", {
            engagement_id: engagementId,
            author: "system",
            body: mailed === "no_address"
                ? "No reminder could be sent — the provider has no contact address on file."
                : opts.auto
                    ? "Automated reminder — a fresh confirmation link was issued to the provider."
                    : "A fresh confirmation link was issued to the provider.",
        }).catch(() => { /* thread note is best-effort */ });

        return "ok";
    } catch {
        structuredLog("error", "issueReminder failed", { correlationId: engagementId, errorCode: "ERR_REMIND_CORE", severity: "error", route: "watchers/issueReminder" });
        return "error";
    }
}

// ─── Idempotency helpers ──────────────────────────────────────────────────────
// Build a Set of "engagementId:stage" keys already marked for a given event type,
// so a pass can skip what it already acted on. Mode decides the marker namespace:
// live checks the real type, shadow checks `<type>_shadow`.
function markerType(base: string, shadow: boolean): string {
    return shadow ? `${base}_shadow` : base;
}

async function loadMarkers(base: string, shadow: boolean): Promise<Set<string>> {
    // Neueste zuerst: offene Anfragen sind die juengsten, und ueber der
    // Lesegrenze lieferte PostgREST sonst eine beliebige Teilmenge — ein
    // fehlender Marker hiesse eine zweite Erinnerung.
    const rows = (await supabaseApi.select("event_log", { type: markerType(base, shadow) }, { order: "timestamp.desc", limit: 5000 })) as EventRow[];
    const set = new Set<string>();
    for (const r of rows) {
        const id = r.payload?.engagementId;
        const stage = (r.payload?.stage as string | undefined) ?? "_";
        if (typeof id === "string") set.add(`${id}:${stage}`);
    }
    return set;
}

async function mark(base: string, shadow: boolean, payload: Record<string, unknown>): Promise<void> {
    await supabaseApi.insert("event_log", { type: markerType(base, shadow), payload });
}

// ─── The tick ─────────────────────────────────────────────────────────────────
// Nie zwei Laeufe zugleich (Takt und POST /admin/watchers/tick teilen sich
// den Prozess): beide laden dieselben Marker, bevor einer schreibt, und
// verschickten jede faellige Erinnerung doppelt. Eine Lese-Abfrage ohne
// Timeout kann einen Lauf ueber den naechsten Takt hinaus halten.
// Haengt ein Lauf ueber drei Takte, ist das kein Gedraenge mehr, sondern ein
// Fehler: dann faellt jeder weitere Lauf aus, auch der aus dem Workflow.
let tickStartedAt: number | null = null;

export async function runWatcherTick(): Promise<TickSummary> {
    if (tickStartedAt !== null) {
        const runningForMs = Date.now() - tickStartedAt;
        const stuck = runningForMs > 3 * watcherConfig.tickMs;
        structuredLog(stuck ? "error" : "warn", "Watcher tick skipped — previous tick still running", {
            correlationId: "watchers", errorCode: stuck ? "ERR_WATCHER_TICK_STUCK" : "WATCHER_TICK_BUSY",
            severity: stuck ? "error" : "warn", route: "watchers/tick", runningForMs,
        });
        return { ...emptySummary(watcherConfig.shadow), skipped: true };
    }
    tickStartedAt = Date.now();
    try {
        return await tick();
    } finally {
        tickStartedAt = null;
    }
}

function emptySummary(shadow: boolean): TickSummary {
    return { shadow, scanned: 0, reminders: 0, breaches: 0, downgrades: 0, expiries: 0, errors: 0, reviewRequests: 0, reviewWarnings: 0, reviewDowngrades: 0, evidenceExpiringNotices: 0, evidenceExpired: 0, reverificationDue: 0, marketCoveredNotices: 0, providerCoveredNotices: 0, billingSynced: 0, billingChanged: 0, chargesReconciled: 0, chargesRefunded: 0, subscriptionPeriodsRolled: 0, scheduledChangesApplied: 0, scheduledChangesStale: 0, appointmentReminders: 0, rebookReminders: 0, creditsIssued: 0, rebookDeadlinesClosed: 0, invoiceRetryNotices: 0, invoiceRetryAttempts: 0, invoiceRetryPaid: 0, invoicesSynced: 0, apiRequestLogPruned: 0, disclosureAudited: 0, disclosureReleased: 0 };
}

async function tick(): Promise<TickSummary> {
    const shadow = watcherConfig.shadow;
    const now = Date.now();
    const summary = emptySummary(shadow);

    // Offenlegung ohne Audit nachholen (disclosure.ts) — zuerst, vor allem
    // anderen: das ist ein Grenzuebertritt, und das Laden darunter kann den
    // Lauf frueh beenden.
    try {
        // Nicht am Shadow-Schalter — Begruendung in disclosure.ts.
        const dc = await runDisclosureAuditTick();
        summary.disclosureAudited = dc.audited;
        summary.disclosureReleased = dc.released;
        summary.errors += dc.errors;
    } catch { summary.errors++; }

    // Die SLA-Passes auf den alten Anfragen (engagement_requests). Eigener
    // Block wie alle anderen: bis 23.10.2026 stand das Laden direkt hier, und
    // ein Ladefehler beendete den ganzen Lauf — Bewertungen, Nachweise,
    // Zahlungen und Terminerinnerungen fielen mit aus, ohne eigenen Fehler.
    try {
        const sla = await runSlaTick(shadow, now);
        summary.scanned = sla.scanned;
        summary.reminders = sla.reminders;
        summary.breaches = sla.breaches;
        summary.downgrades = sla.downgrades;
        summary.expiries = sla.expiries;
        summary.errors += sla.errors;
    } catch { summary.errors++; }

    // Review watchdog (decision 2026-08-06) — mandatory provider reviews with
    // warning → downgrade escalation; incentivized user reviews.
    try {
        const rv = await runReviewTick(shadow);
        summary.reviewRequests = rv.requests;
        summary.reviewWarnings = rv.warnings;
        summary.reviewDowngrades = rv.downgrades;
        summary.errors += rv.errors;
    } catch { summary.errors++; }

    // Nachweis-Ablauf (Phase 2 Onboarding): Vorwarnung, Ablauf, Reverifizierung.
    try {
        const ev = await runEvidenceTick(shadow);
        summary.evidenceExpiringNotices = ev.expiringNotices;
        summary.evidenceExpired = ev.expired;
        summary.reverificationDue = ev.reverificationDue;
        summary.errors += ev.errors;
    } catch { summary.errors++; }

    // Zahlungsbereitschaft (Phase 4): die aeltesten Pruefungen zuerst, ohne
    // Stripe-Schluessel ein No-op. Shadow schreibt nur Marker.
    try {
        const br = await runBillingReadinessTick(shadow);
        summary.billingSynced = br.synced;
        summary.billingChanged = br.changed;
        summary.errors += br.errors;
    } catch { summary.errors++; }

    // B1: Belastungen ohne verwertbare Stripe-Antwort nachschauen und, wo
    // Stripe belastet hat, erstatten (leadCharge.ts). Shadow schreibt Marker.
    try {
        const rc = await runChargeReconcileTick(shadow);
        summary.chargesReconciled = rc.checked;
        summary.chargesRefunded = rc.refunded;
        summary.errors += rc.errors;
    } catch { summary.errors++; }

    // Abo-Perioden fortschreiben: ohne diesen Pass bliebe
    // `current_period_end` in der Vergangenheit stehen — und weil der
    // Rabattzyklus am Periodenbeginn haengt, wuerde der Zaehler der
    // Lead-Rabatte nie zuruecksetzen. Kein Geld, nur Daten.
    try {
        const sp = await runSubscriptionPeriodTick(shadow);
        summary.subscriptionPeriodsRolled = sp.rolled;
        summary.errors += sp.errors;
    } catch { summary.errors++; }

    // "Gilt ab": faellige geplante Konditionsaenderungen uebernehmen
    // (changeSchedule.ts). Shadow zaehlt die faelligen, schreibt nichts.
    try {
        const sc = await runScheduledChanges(shadow);
        summary.scheduledChangesApplied = shadow ? sc.due : sc.applied;
        summary.scheduledChangesStale = sc.stale;
        summary.errors += sc.errors;
    } catch { summary.errors++; }

    // Phase 5: Terminerinnerungen (T-24h/T-1h) und Neubuchungsfrist mit
    // Guthaben (attendanceWatch.ts). Shadow schreibt nur Marker.
    try {
        const ar = await runAppointmentReminderTick(shadow);
        summary.appointmentReminders = ar.appointmentReminders;
        summary.errors += ar.errors;
    } catch { summary.errors++; }
    try {
        const rb = await runRebookTick(shadow);
        summary.rebookReminders = rb.rebookReminders;
        summary.creditsIssued = rb.creditsIssued;
        summary.rebookDeadlinesClosed = rb.deadlinesClosed;
        summary.errors += rb.errors;
    } catch { summary.errors++; }

    // Zahlungsstatus offener Rechnungen bei Stripe nachziehen (stuendlich).
    // Vor dem Einzug: eine laengst bezahlte Rechnung soll niemand noch einmal versuchen.
    try {
        const is = await runInvoiceSyncTick(shadow);
        summary.invoicesSynced = is.changed;
        summary.errors += is.errors;
    } catch { summary.errors++; }

    // ADR-0008 B2a: offene Abo-Rechnungen in der Kulanzfrist (Tag 1/3/6)
    // einziehen; der Stichtag bleibt. Nur mit INVOICE_RETRY_ENABLED=1.
    try {
        const ir = await runInvoiceRetryTick(shadow);
        summary.invoiceRetryNotices = ir.notices;
        summary.invoiceRetryAttempts = ir.attempts;
        summary.invoiceRetryPaid = ir.paid;
        summary.errors += ir.errors;
    } catch { summary.errors++; }

    // Phase 7 (ADR-0010): das API-Protokoll haelt 90 Tage — danach weg.
    try {
        const rt = await runApiRequestLogRetentionTick(shadow);
        summary.apiRequestLogPruned = rt.deleted;
        summary.errors += rt.errors;
    } catch { summary.errors++; }

    // Markt-Update: angefragte Maerkte, die die Engine inzwischen prueft —
    // und angefragte Bereiche, die dort inzwischen ein Anbieter abdeckt.
    try {
        const mc = await runMarketCoverageTick(shadow);
        summary.marketCoveredNotices = mc.notices;
        summary.providerCoveredNotices = mc.providerNotices;
        summary.errors += mc.errors;
    } catch { summary.errors++; }

    structuredLog("info", "Watcher tick complete", {
        correlationId: "watchers", route: "watchers/tick", severity: "info", errorCode: "NONE",
        ...summary,
    } as Record<string, unknown>);
    return summary;
}

// ─── SLA passes (engagement_requests) ─────────────────────────────────────────
// Reminder, breach und expiry aus dem Kopfkommentar. Laeuft im eigenen Block
// von runWatcherTick: ein Fehler hier zaehlt als Fehler, haelt die anderen
// Passes aber nicht auf.
export interface SlaTickCounts { scanned: number; reminders: number; breaches: number; downgrades: number; expiries: number; errors: number }

export async function runSlaTick(shadow: boolean, now: number = Date.now()): Promise<SlaTickCounts> {
    const summary: SlaTickCounts = { scanned: 0, reminders: 0, breaches: 0, downgrades: 0, expiries: 0, errors: 0 };

    let engagements: Engagement[];
    try {
        engagements = (await supabaseApi.select("engagement_requests", {}, { order: "created_at.desc", limit: 500 })) as Engagement[];
    } catch (err) {
        structuredLog("error", "Watcher tick: engagement load failed", { correlationId: "watchers", errorCode: "ERR_WATCHER_LOAD", severity: "error", route: "watchers/tick", detail: String(err).slice(0, 200) });
        summary.errors++;
        return summary;
    }
    summary.scanned = engagements.length;

    // Preload idempotency markers once per tick. Ohne Marker kein Pass: sonst
    // ginge jede Erinnerung und jeder Verstoss ein zweites Mal raus.
    let remindMarks: Set<string>, breachMarks: Set<string>, expiryMarks: Set<string>;
    try {
        [remindMarks, breachMarks, expiryMarks] = await Promise.all([
            loadMarkers("sla_reminder_sent", shadow),
            loadMarkers("sla_breach", shadow),
            loadMarkers("engagement_expired", shadow),
        ]);
    } catch (err) {
        structuredLog("error", "Watcher tick: SLA marker load failed", { correlationId: "watchers", errorCode: "ERR_WATCHER_MARKERS", severity: "error", route: "watchers/tick", detail: String(err).slice(0, 200) });
        summary.errors++;
        return summary;
    }

    const openConfirm = engagements.filter(e => OPEN_CONFIRM.includes(e.status as typeof OPEN_CONFIRM[number]));
    const confirmed = engagements.filter(e => e.status === "confirmed");

    // 1. Reminder pass — awaiting confirm, deadline within lead window, not past.
    for (const e of openConfirm) {
        if (!e.sla_confirm_deadline) continue;
        const deadline = new Date(e.sla_confirm_deadline).getTime();
        const inWindow = now >= deadline - watcherConfig.reminderLeadMs && now < deadline;
        if (!inWindow) continue;
        if (remindMarks.has(`${e.id}:confirm`)) continue;
        try {
            if (shadow) {
                await mark("sla_reminder_sent", true, { engagementId: e.id, provider_key: e.provider_key, stage: "confirm", auto: true });
            } else {
                const r = await issueReminder(e.id, { auto: true });
                if (r !== "ok") { summary.errors++; continue; }
            }
            summary.reminders++;
        } catch { summary.errors++; }
    }

    // 2. Breach pass — past deadline while still open (confirm stage) or awaiting
    //    reply past reply deadline (reply stage). Records breach + escalates.
    const breachCandidates: Array<{ e: Engagement; stage: "confirm" | "reply"; deadline: number }> = [];
    for (const e of openConfirm) {
        if (!e.sla_confirm_deadline) continue;
        const d = new Date(e.sla_confirm_deadline).getTime();
        if (now > d) breachCandidates.push({ e, stage: "confirm", deadline: d });
    }
    for (const e of confirmed) {
        if (!e.sla_reply_deadline) continue;
        const d = new Date(e.sla_reply_deadline).getTime();
        if (now > d) breachCandidates.push({ e, stage: "reply", deadline: d });
    }
    for (const { e, stage, deadline } of breachCandidates) {
        if (breachMarks.has(`${e.id}:${stage}`)) continue;
        try {
            if (shadow) {
                await mark("sla_breach", true, { engagementId: e.id, provider_key: e.provider_key, stage, deadline: new Date(deadline).toISOString() });
                summary.breaches++;
                continue;
            }
            // Live: record the breach, bump the provider counter, escalate at threshold.
            await mark("sla_breach", false, { engagementId: e.id, provider_key: e.provider_key, stage, deadline: new Date(deadline).toISOString() });
            summary.breaches++;

            const provRows = (await supabaseApi.select("providers", { provider_key: e.provider_key }, { limit: 1 })) as
                Array<{ breach_count?: number | null; partner_status?: string | null }>;
            const prov = provRows[0];
            if (prov) {
                const newCount = (prov.breach_count ?? 0) + 1;
                const patch: Record<string, unknown> = { breach_count: newCount, updated_at: new Date().toISOString() };
                if (newCount >= watcherConfig.downgradeThreshold && prov.partner_status !== "downgraded") {
                    patch.partner_status = "downgraded";
                }
                await supabaseApi.update("providers", { provider_key: e.provider_key }, patch);
                if (patch.partner_status === "downgraded") {
                    await supabaseApi.insert("event_log", {
                        type: "provider_downgraded",
                        payload: { provider_key: e.provider_key, breach_count: newCount, trigger_engagement: e.id },
                    });
                    summary.downgrades++;
                }
            }
        } catch { summary.errors++; }
    }

    // 3. Expiry pass — confirm deadline missed → terminal 'expired', burn tokens.
    for (const e of openConfirm) {
        if (!e.sla_confirm_deadline) continue;
        const d = new Date(e.sla_confirm_deadline).getTime();
        if (now <= d) continue;
        if (expiryMarks.has(`${e.id}:expired`)) continue;
        try {
            if (shadow) {
                await mark("engagement_expired", true, { engagementId: e.id, provider_key: e.provider_key, stage: "expired" });
                summary.expiries++;
                continue;
            }
            const ts = new Date().toISOString();
            await supabaseApi.update("engagement_requests", { id: e.id }, { status: "expired", updated_at: ts });
            const tokens = (await supabaseApi.select("magic_link_tokens", { engagement_id: e.id })) as
                Array<{ id: string; used_at: string | null }>;
            for (const t of tokens.filter(t => !t.used_at)) {
                await supabaseApi.update("magic_link_tokens", { id: t.id }, { used_at: ts });
            }
            await supabaseApi.insert("event_log", { type: "engagement_expired", payload: { engagementId: e.id, provider_key: e.provider_key, stage: "expired" } });
            // Der Anfragende hat auf eine Antwort gewartet, die nicht kam.
            // `dedupeKey`, weil dieser Durchlauf im Minutentakt laeuft: die
            // Marker oben schuetzen den Statuswechsel, nicht diese Zeile.
            await notify({
                to: e.user_id, type: "engagement_expired",
                subject: "engagement", subjectId: e.id,
                payload: { providerKey: e.provider_key },
                dedupeKey: `engagement_expired:${e.id}`,
            });
            summary.expiries++;
        } catch { summary.errors++; }
    }

    return summary;
}

// ─── Review watchdog (decision 2026-08-06) ────────────────────────────────────
// After a booking is marked completed:
//   T+0   both sides get a review request (event = the dashboard-feed row; mail
//         via Resend) — the marker doubles as the feed event in live mode.
//   T+2d  provider review still missing → formal WARNING (mandatory reviews —
//         the ranking depends on them).
//   T+4d  still missing → partner_status='downgraded' → reduced visibility in
//         /search scoring. Natural selection.
// User reviews are requested but never escalated (incentive framing only).
// Shadow mode writes `*_shadow` markers and sends no mails.

type BookingRow = {
    id: string;
    provider_key: string;
    user_id: string | null;
    status: string;
};

interface ReviewTickCounts { requests: number; warnings: number; downgrades: number; errors: number }

// event_log's time column is `timestamp` (not created_at). A missing value
// must NOT fall back to epoch 0 — that would make the 2-day deadline appear
// long past and fire the warning immediately; fall back to NOW instead.
type MarkerRow = { type: string; payload?: Record<string, unknown> | null; timestamp?: string };

async function loadReviewMarkers(base: string, shadow: boolean): Promise<Map<string, string>> {
    const rows = (await supabaseApi.select("event_log", { type: markerType(base, shadow) }, { limit: 5000 })) as MarkerRow[];
    const map = new Map<string, string>();
    for (const r of rows) {
        const id = r.payload?.bookingId;
        const stage = (r.payload?.stage as string | undefined) ?? "_";
        if (typeof id === "string") map.set(`${id}:${stage}`, r.timestamp ?? new Date().toISOString());
    }
    return map;
}

export async function runReviewTick(shadow: boolean): Promise<ReviewTickCounts> {
    const counts: ReviewTickCounts = { requests: 0, warnings: 0, downgrades: 0, errors: 0 };
    const deadlineMs = watcherConfig.reviewDeadlineMs;
    const now = Date.now();

    let bookings: BookingRow[] = [];
    try {
        bookings = (await supabaseApi.select("scheduling", { status: "completed" }, { limit: 500 })) as BookingRow[];
    } catch {
        counts.errors++;
        return counts;
    }
    if (!bookings.length) return counts;

    let reqMarks: Map<string, string>, warnMarks: Map<string, string>, downMarks: Map<string, string>;
    let providerReviews: Set<string>, userEmails: Map<string, string>, providerRows: Map<string, { email: string | null; status: string }>;
    try {
        const [rm, wm, dm, reviews, users, providers] = await Promise.all([
            loadReviewMarkers("review_request", shadow),
            loadReviewMarkers("review_overdue_warning", shadow),
            loadReviewMarkers("provider_downgraded_reviews", shadow),
            supabaseApi.select("reviews", { from_role: "provider" }, { limit: 5000 }) as Promise<Array<{ booking_id: string | null }>>,
            supabaseApi.select("users", {}, { limit: 5000 }) as Promise<Array<{ id: string; email: string | null }>>,
            supabaseApi.select("providers", {}, { limit: 1000 }) as Promise<Array<{ provider_key: string; contact_email?: string | null; partner_status: string }>>,
        ]);
        reqMarks = rm; warnMarks = wm; downMarks = dm;
        providerReviews = new Set(reviews.map(r => r.booking_id).filter((x): x is string => typeof x === "string"));
        userEmails = new Map(users.map(u => [u.id, u.email ?? ""]));
        providerRows = new Map(providers.map(p => [p.provider_key, { email: p.contact_email ?? null, status: p.partner_status }]));
    } catch {
        counts.errors++;
        return counts;
    }

    for (const b of bookings) {
        const prov = providerRows.get(b.provider_key);
        try {
            // T+0 — review requests, one marker per side (marker = feed event in live).
            let requested = false;
            if (!reqMarks.has(`${b.id}:user`)) {
                await mark("review_request", shadow, { bookingId: b.id, stage: "user", providerKey: b.provider_key, role: "user" });
                if (!shadow) {
                    await sendReviewMail({ kind: "request_user", to: (b.user_id && userEmails.get(b.user_id)) || null, bookingId: b.id, providerKey: b.provider_key, locale: await accountLocale(supabaseApi, b.user_id) });
                }
                requested = true;
            }
            if (!reqMarks.has(`${b.id}:provider`)) {
                await mark("review_request", shadow, { bookingId: b.id, stage: "provider", providerKey: b.provider_key, role: "provider" });
                if (!shadow) {
                    await sendReviewMail({ kind: "request_provider", to: prov?.email ?? null, bookingId: b.id, providerKey: b.provider_key, locale: await providerLocale(supabaseApi, b.provider_key) });
                }
                requested = true;
            }
            if (requested) { counts.requests++; continue; }

            // Provider escalation only — user reviews are incentivized, never enforced.
            if (providerReviews.has(b.id)) continue;

            // T+2d — formal warning.
            const reqAt = reqMarks.get(`${b.id}:provider`);
            if (reqAt && now - Date.parse(reqAt) > deadlineMs && !warnMarks.has(`${b.id}:_`)) {
                await mark("review_overdue_warning", shadow, { bookingId: b.id, providerKey: b.provider_key });
                if (!shadow) {
                    await sendReviewMail({ kind: "warning_provider", to: prov?.email ?? null, bookingId: b.id, providerKey: b.provider_key, locale: await providerLocale(supabaseApi, b.provider_key) });
                }
                counts.warnings++;
                continue;
            }

            // T+4d — downgrade (once per provider; only from 'active').
            const warnAt = warnMarks.get(`${b.id}:_`);
            if (warnAt && now - Date.parse(warnAt) > deadlineMs
                && !downMarks.has(`${b.id}:_`) && prov?.status === "active") {
                if (!shadow) {
                    await supabaseApi.update("providers", { provider_key: b.provider_key }, { partner_status: "downgraded", updated_at: new Date().toISOString() });
                    await sendReviewMail({ kind: "downgraded_provider", to: prov?.email ?? null, bookingId: b.id, providerKey: b.provider_key, locale: await providerLocale(supabaseApi, b.provider_key) });
                }
                await mark("provider_downgraded_reviews", shadow, { bookingId: b.id, providerKey: b.provider_key });
                counts.downgrades++;
            }
        } catch { counts.errors++; }
    }
    return counts;
}

// ─── Scheduler ────────────────────────────────────────────────────────────────
export function startSlaWatchers(): NodeJS.Timeout | null {
    if (!watcherConfig.enabled) {
        console.log("[Watchers] Disabled (WATCHERS_ENABLED=false)");
        return null;
    }
    console.log(`[Watchers] SLA watchers on — tick ${watcherConfig.tickMs}ms, shadow=${watcherConfig.shadow}, lead=${watcherConfig.reminderLeadMs}ms, downgrade@${watcherConfig.downgradeThreshold}`);
    // Jeder Pass faengt seine Fehler selbst; was trotzdem durchschlaegt, wird
    // hier geloggt. Ohne catch waere es eine unbehandelte Ablehnung, und die
    // beendet einen Node-22-Prozess — die ganze API, nicht nur den Lauf.
    const handle = setInterval(() => {
        // Jeder Takt landet in watcher_runs (Admin-Cockpit, System & Fehler):
        // ohne Eintrag sieht man nicht, ob die Waechter ueberhaupt laufen.
        runWatcherTick().then((s) => recordWatcherRun("sla", s, s.shadow)).catch((err) => {
            structuredLog("error", "Watcher tick failed", { correlationId: "watchers", errorCode: "ERR_WATCHER_TICK", severity: "error", route: "watchers/tick", detail: String(err).slice(0, 200) });
            void recordWatcherRun("sla", null, watcherConfig.shadow);
        });
    }, watcherConfig.tickMs);
    if (typeof handle.unref === "function") handle.unref();
    return handle;
}

// ─── Nachweis-Ablauf (Phase 2 Onboarding) ─────────────────────────────────────
// Spec A §7: jeder Nachweis hat ein Ablaufdatum, und ein abgelaufener Nachweis
// darf nicht stillschweigend weitergelten. Drei Schritte, jeder einmal je
// Nachweis (Marker in event_log wie bei den anderen Passes):
//
//   T-30d  Vorwarnung an den Anbieter (Benachrichtigung, dedupe je Nachweis).
//          Kein Countdown und keine Drohung: eine Information mit Datum.
//   T      result = 'expired'. Ist das Konto aktiv oder eingeschraenkt aktiv,
//          wechselt es nach reverification_due mit 14 Tagen Frist — in dieser
//          Zeit bleibt der Anbieter matchbar (View prueft grace_until), danach
//          nicht mehr, ohne dass jemand einen Status nachzieht.
//
// Coverage-Zellen mit eigenem expires_at brauchen keinen Watcher: die View
// filtert sie am Datum.

export interface EvidenceTickCounts { expiringNotices: number; expired: number; reverificationDue: number; errors: number }

const EVIDENCE_WARN_DAYS = 30;
const REVERIFICATION_GRACE_DAYS = 14;

// loadMarkers() oben schluesselt auf engagementId — hier zaehlt der Nachweis.
async function loadEvidenceMarkers(base: string, shadow: boolean): Promise<Set<string>> {
    const rows = (await supabaseApi.select("event_log", { type: markerType(base, shadow) }, { limit: 5000 })) as EventRow[];
    const set = new Set<string>();
    for (const r of rows) {
        const id = r.payload?.evidenceId;
        if (typeof id === "string") set.add(id);
    }
    return set;
}

type EvidenceRow = { id: string; provider_key: string; evidence_type: string; result: string; expires_at: string | null };
type ProviderRow = { provider_key: string; name: string; lifecycle_status: string; reverification_grace_until: string | null };

export async function runEvidenceTick(shadow: boolean): Promise<EvidenceTickCounts> {
    const counts: EvidenceTickCounts = { expiringNotices: 0, expired: 0, reverificationDue: 0, errors: 0 };
    const today = new Date().toISOString().slice(0, 10);
    const horizon = new Date(Date.now() + EVIDENCE_WARN_DAYS * 86400_000).toISOString().slice(0, 10);
    let evidence: EvidenceRow[];
    try {
        evidence = (await supabaseApi.select("provider_evidence", {}, { order: "expires_at.asc", limit: 5000 })) as EvidenceRow[];
    } catch { counts.errors++; return counts; }
    const relevant = evidence.filter((e) => e.expires_at && e.result !== 'rejected' && e.result !== 'expired' && String(e.expires_at).slice(0, 10) <= horizon);
    if (!relevant.length) return counts;

    const [warned, expiredMarks] = await Promise.all([
        loadEvidenceMarkers("evidence_expiring_notice", shadow),
        loadEvidenceMarkers("evidence_expired", shadow),
    ]);
    const providerCache = new Map<string, ProviderRow | null>();
    const memberCache = new Map<string, string | null>();
    const provider = async (key: string) => {
        if (!providerCache.has(key)) {
            const rows = (await supabaseApi.select("providers", { provider_key: key }, { limit: 1 })) as ProviderRow[];
            providerCache.set(key, rows[0] ?? null);
        }
        return providerCache.get(key) ?? null;
    };
    const member = async (key: string) => {
        if (!memberCache.has(key)) {
            const rows = (await supabaseApi.select("provider_members", { provider_key: key }, { limit: 1 })) as Array<{ user_id: string }>;
            memberCache.set(key, rows[0]?.user_id ?? null);
        }
        return memberCache.get(key) ?? null;
    };

    for (const e of relevant) {
        const exp = String(e.expires_at).slice(0, 10);
        try {
            const p = await provider(e.provider_key);
            if (!p || p.lifecycle_status === 'terminated' || p.lifecycle_status === 'draft') continue;
            if (exp <= today) {
                if (expiredMarks.has(e.id)) continue;
                await mark("evidence_expired", shadow, { evidenceId: e.id, providerKey: e.provider_key, evidenceType: e.evidence_type, expiresAt: exp });
                counts.expired++;
                if (shadow) continue;
                const now = new Date().toISOString();
                await supabaseApi.update("provider_evidence", { id: e.id }, { result: 'expired', updated_at: now });
                await supabaseApi.insert("provider_review_log", {
                    provider_key: e.provider_key, subject: 'evidence', subject_id: e.id, action: 'expired', from_value: e.result, to_value: 'expired',
                    reason: `Ablaufdatum ${exp} erreicht`, actor_kind: 'system',
                }).catch(() => { /* Protokoll ist Beiwerk */ });
                if (p.lifecycle_status === 'active' || p.lifecycle_status === 'limited') {
                    const grace = new Date(Date.now() + REVERIFICATION_GRACE_DAYS * 86400_000).toISOString();
                    await supabaseApi.update("providers", { provider_key: e.provider_key }, {
                        lifecycle_status: 'reverification_due', lifecycle_status_reason: `Nachweis ${e.evidence_type} abgelaufen am ${exp}`,
                        reverification_due_at: now, reverification_grace_until: grace, updated_at: now,
                    });
                    await supabaseApi.insert("provider_review_log", {
                        provider_key: e.provider_key, subject: 'lifecycle', action: 'reverification_due', from_value: p.lifecycle_status, to_value: 'reverification_due',
                        reason: `Nachweis ${e.evidence_type} abgelaufen; Frist ${REVERIFICATION_GRACE_DAYS} Tage`, actor_kind: 'system',
                    }).catch(() => { /* Protokoll ist Beiwerk */ });
                    p.lifecycle_status = 'reverification_due';
                    counts.reverificationDue++;
                }
                await notify({ to: await member(e.provider_key), type: 'verification_decided', subject: 'provider', subjectId: e.provider_key,
                    payload: { providerKey: e.provider_key, providerName: p.name, to: exp }, dedupeKey: `evidence_expired:${e.id}` });
            } else {
                if (warned.has(e.id)) continue;
                await mark("evidence_expiring_notice", shadow, { evidenceId: e.id, providerKey: e.provider_key, evidenceType: e.evidence_type, expiresAt: exp });
                counts.expiringNotices++;
                if (shadow) continue;
                await notify({ to: await member(e.provider_key), type: 'evidence_expiring', subject: 'provider', subjectId: e.provider_key,
                    payload: { providerKey: e.provider_key, providerName: p.name, to: exp, label: e.evidence_type }, dedupeKey: `evidence_expiring:${e.id}` });
            }
        } catch {
            counts.errors++;
        }
    }
    return counts;
}

// ─── Markt-Update (market_requests.notify) ────────────────────────────────────
// "Email me when <market> is covered" (Risk Map F3, Entscheidung 2026-09-27:
// nur mit Konto). Abgedeckt heisst: die Engine hat ein Laenderprofil fuer den
// Markt — dieselbe Frage, die /search und die Oberflaeche stellen
// (isKnownCountry). Kommt ein Land in die Engine, verschickt der erste Takt
// nach dem Deploy die Mails; nichts muss von Hand angestossen werden.
//
// Einmal je Zeile. Live wird die Zeile zuerst ueber notified_at beansprucht
// (PATCH nur, solange notified_at leer ist) und erst dann gemailt — zwei
// Takte oder zwei Container koennen dieselbe Mail so nicht zweimal schicken.
// Scheitert der Versand danach, steht das als email_failed im Protokoll; ein
// erneuter Versuch waere eine zweite "einzige" Mail.
//
// Die Adresse wird erst jetzt gelesen, aus auth.users
// (auth_user_email_by_id, 20261001184141) — market_requests speichert keine.
// Shadow schreibt nur Marker und fasst weder Zeile noch Postfach an.
//
// Zweiter Zweig seit 20261012000100 (reason = 'provider_coverage', Canvas C2
// "Request More Coverage"): der Markt ist geprueft, aber zur Anfrage deckte
// kein freigegebener Anbieter die genannten Bereiche ab. Faellig ist die Zeile,
// sobald matchable_provider_services fuer diesen Markt eine Zeile mit einem
// der Bereiche hat — dieselbe Grenze, die entscheidet, wer in der Suche
// erscheint. Gleiche Regeln: Claim vor Versand, Adresse erst jetzt, Shadow
// nur Marker. Zeilen ohne `reason` (vor der Migration) sind Laender-Anfragen.

type MarketRequestRow = { id: string; user_id: string | null; market: string; notify: boolean; notified_at: string | null; locale?: string | null; reason?: string | null; domains?: string[] | null };

export interface MarketCoverageCounts { notices: number; providerNotices: number; errors: number }

/** Beansprucht die Zeile (notified_at, nur solange leer) — true, wenn dieser Takt sie hat. */
async function claimMarketRequest(id: string): Promise<boolean> {
    const claimed = (await supabaseApi.updateWhere("market_requests",
        { id: `eq.${id}`, notified_at: "is.null" },
        { notified_at: new Date().toISOString() })) as unknown[];
    return Array.isArray(claimed) && claimed.length === 1;
}

/** Bestaetigte Adresse des Logins, erst beim Versand gelesen (auth_user_email_by_id). */
async function requesterEmail(userId: string | null): Promise<string | null> {
    // Skalar wie bei auth_user_id_by_email (providerAuth.ts): PostgREST
    // liefert den Wert selbst; die Zeilenform wird mitgelesen.
    const roh = await supabaseApi.rpc("auth_user_email_by_id", { p_user_id: userId });
    const email = Array.isArray(roh) ? (roh[0] as Record<string, unknown> | undefined)?.auth_user_email_by_id : roh;
    return typeof email === "string" && email ? email : null;
}

export async function runMarketCoverageTick(shadow: boolean): Promise<MarketCoverageCounts> {
    const counts: MarketCoverageCounts = { notices: 0, providerNotices: 0, errors: 0 };
    const rows = (await supabaseApi.select("market_requests", { notify: true }, { limit: 5000 })) as MarketRequestRow[];
    const open = rows.filter((r) => r.user_id && !r.notified_at);
    const isCoverage = (r: MarketRequestRow) => r.reason === "provider_coverage";
    const due = open.filter((r) => !isCoverage(r) && isKnownCountry(r.market));
    try {
        await runProviderCoverage(open.filter((r) => isCoverage(r) && (r.domains ?? []).length), shadow, counts);
    } catch {
        // Ein Lesefehler im zweiten Zweig haelt den ersten nicht auf.
        structuredLog("error", "Provider coverage pass failed", { correlationId: "watchers", errorCode: "ERR_PROVIDER_NOTICE", severity: "error", route: "watchers/market-coverage" });
        counts.errors++;
    }
    if (!due.length) return counts;

    const shadowSeen = new Set<string>();
    if (shadow) {
        const marks = (await supabaseApi.select("event_log", { type: markerType("market_covered_notice", true) }, { limit: 5000 })) as EventRow[];
        for (const m of marks) if (typeof m.payload?.requestId === "string") shadowSeen.add(m.payload.requestId as string);
    }

    for (const r of due) {
        try {
            if (shadow) {
                if (shadowSeen.has(r.id)) continue;
                await mark("market_covered_notice", true, { requestId: r.id, market: r.market });
                counts.notices++;
                continue;
            }
            if (!(await claimMarketRequest(r.id))) continue; // ein anderer Takt war schneller
            await sendMarketCoveredMail({ to: await requesterEmail(r.user_id), requestId: r.id, market: r.market, locale: r.locale });
            await mark("market_covered_notice", false, { requestId: r.id, market: r.market });
            counts.notices++;
        } catch {
            structuredLog("error", "Market coverage notice failed", { correlationId: "watchers", errorCode: "ERR_MARKET_NOTICE", severity: "error", route: "watchers/market-coverage" });
            counts.errors++;
        }
    }
    return counts;
}

/** Der Zweig 'provider_coverage': faellig, sobald ein freigegebener Anbieter im Markt einen der Bereiche abdeckt. */
async function runProviderCoverage(rows: MarketRequestRow[], shadow: boolean, counts: MarketCoverageCounts): Promise<void> {
    if (!rows.length) return;
    // Je Markt einmal: welche Bereiche deckt dort heute mindestens ein
    // freigegebener Anbieter ab? Nur der Bereich zaehlt, nie wer oder wie viele.
    const coveredIn = new Map<string, Set<string>>();
    for (const market of new Set(rows.map((r) => r.market))) {
        const view = (await supabaseApi.select("matchable_provider_services", { country_code: market }, { limit: 5000 })) as Array<{ area_code?: string | null }>;
        coveredIn.set(market, new Set(view.map((v) => v.area_code).filter((a): a is string => !!a)));
    }
    const due = rows
        .map((r) => ({ r, covered: (r.domains ?? []).filter((d) => coveredIn.get(r.market)?.has(d)) }))
        .filter((x) => x.covered.length);
    if (!due.length) return;

    // Bereichsnamen aus der Taxonomie (service_categories.label_en), wie in der
    // Suche; ohne Eintrag bleibt der Code.
    const cats = (await supabaseApi.select("service_categories", {}, { limit: 500 })) as Array<{ code: string; parent_code?: string | null; label_en?: string | null }>;
    const labels = new Map(cats.filter((c) => c.parent_code == null && c.code).map((c) => [c.code, c.label_en || c.code]));
    const label = (code: string) => labels.get(code) ?? code;

    const shadowSeen = new Set<string>();
    if (shadow) {
        const marks = (await supabaseApi.select("event_log", { type: markerType("provider_covered_notice", true) }, { limit: 5000 })) as EventRow[];
        for (const m of marks) if (typeof m.payload?.requestId === "string") shadowSeen.add(m.payload.requestId as string);
    }

    for (const { r, covered } of due) {
        try {
            if (shadow) {
                if (shadowSeen.has(r.id)) continue;
                await mark("provider_covered_notice", true, { requestId: r.id, market: r.market, areas: covered });
                counts.providerNotices++;
                continue;
            }
            if (!(await claimMarketRequest(r.id))) continue; // ein anderer Takt war schneller
            await sendProviderCoveredMail({
                to: await requesterEmail(r.user_id), requestId: r.id, market: r.market,
                requested: (r.domains ?? []).map(label), covered: covered.map(label), locale: r.locale,
            });
            await mark("provider_covered_notice", false, { requestId: r.id, market: r.market, areas: covered });
            counts.providerNotices++;
        } catch {
            structuredLog("error", "Provider coverage notice failed", { correlationId: "watchers", errorCode: "ERR_PROVIDER_NOTICE", severity: "error", route: "watchers/market-coverage" });
            counts.errors++;
        }
    }
}
