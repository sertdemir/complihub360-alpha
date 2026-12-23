import fs from "node:fs";
import path from "node:path";
import { structuredLog } from "@complihub360/types";
import { supabaseApi } from "./supabase.js";
import { resolveLedgerStatus } from "./billing.js";
import { buildCockpit, isOverdue, testProviderKeys, withoutTest, type Amounts, type Cockpit } from "./cockpit.js";
import { ERROR_RE, feedEvent, type EventRow } from "./adminStats.js";
import type { DependencyReport } from "./dependencyCheck.js";
import { schemaStatus } from "./schemaCheck.js";
import { watcherConfig } from "./watchers.js";
import { pendingEvidence, type PendingEvidence } from "./evidenceInbox.js";

// ─── Admin-Cockpit: Lesemodelle je Bereich ────────────────────────────────────
//
// Überarbeitung 06.12.2026 (Figma-Seite "🛠 Admin Cockpit"): "Heute" ersetzt
// Overview und Founder Cockpit, dazu acht Bereiche. Jeder Bereich ist hier ein
// eigenes Lesemodell hinter GET /api/v1/admin/areas/:area.
//
// Dieselbe Disziplin wie cockpit.ts:
//   * Was nicht gemessen wird, ist null — nie 0. Eine 0 behauptet "nichts
//     passiert", null sagt "wissen wir nicht".
//   * Eine Quelle, die nicht gelesen werden konnte, steht in `unavailable`;
//     eine, deren Lesegrenze erreicht ist, in `truncated` (Zahl = Untergrenze).
//   * Geld bleibt je Währung (Amounts). Die Umrechnung nach EUR macht die
//     Oberfläche mit den Kursen aus ADMIN_FX_TO_EUR — fehlt ein Kurs, sagt sie
//     das, statt still zu summieren.
//   * Was es (noch) nicht gibt, heißt `missing` mit Grund — nie eine
//     erfundene Zahl. Uptime, Wizard-Schritte, Affiliate, Upload-Gate.

const DAY = 86_400_000;
const LIMIT = 2000;
const NO_SHADOW = "not.like.*_shadow";

export type AreaName = "today" | "finance" | "leads" | "demand" | "supply" | "quality" | "system" | "privacy";
export const AREAS: AreaName[] = ["today", "finance", "leads", "demand", "supply", "quality", "system", "privacy"];

export interface AreaMeta { generatedAt: string; unavailable: string[]; truncated: string[] }

// ── Lesen ────────────────────────────────────────────────────────────────────

type Sel = (table: string, filters: Record<string, string>, opts?: { order?: string; limit?: number }) => Promise<unknown>;

export interface Reader {
    meta: () => AreaMeta;
    rows: <T>(source: string, table: string, filters: Record<string, string>, opts?: { order?: string; limit?: number }) => Promise<T[] | null>;
}

export function makeReader(correlationId: string, select: Sel = (t, f, o) => supabaseApi.selectWhere(t, f, o), now = new Date()): Reader {
    const unavailable = new Set<string>();
    const truncated = new Set<string>();
    return {
        meta: () => ({ generatedAt: now.toISOString(), unavailable: [...unavailable], truncated: [...truncated] }),
        async rows<T>(source: string, table: string, filters: Record<string, string>, opts: { order?: string; limit?: number } = {}) {
            const limit = opts.limit ?? LIMIT;
            try {
                const r = await select(table, filters, { ...opts, limit });
                if (!Array.isArray(r)) throw new Error("not an array");
                if (r.length >= limit) truncated.add(source);
                return r as T[];
            } catch (err) {
                unavailable.add(source);
                structuredLog("warn", "Admin area source unavailable", { correlationId, errorCode: "ADMIN_AREA_SOURCE", severity: "warn", route: "admin/areas", source, detail: String(err).slice(0, 200) });
                return null;
            }
        },
    };
}

// ── Hilfen ───────────────────────────────────────────────────────────────────

const iso = (d: Date) => d.toISOString();
const daysAgo = (now: Date, n: number) => new Date(now.getTime() - n * DAY);
const monthKey = (d: Date | string) => (typeof d === "string" ? d : iso(d)).slice(0, 7);
const add = (a: Amounts, cur: string | null | undefined, cents: number) => {
    const c = (cur || "EUR").toUpperCase();
    a[c] = (a[c] ?? 0) + cents;
};
const ratio = (n: number, d: number): number | null => (d ? n / d : null);

/** Die letzten `n` Kalendermonate (UTC), ältester zuerst, als 'YYYY-MM'. */
export function lastMonths(now: Date, n = 6): string[] {
    const out: string[] = [];
    for (let i = n - 1; i >= 0; i--) {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
        out.push(monthKey(d));
    }
    return out;
}

/** Die letzten `n` UTC-Tage als 'YYYY-MM-DD', ältester zuerst. */
export function lastDays(now: Date, n: number): string[] {
    const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return Array.from({ length: n }, (_, i) => iso(new Date(end - (n - 1 - i) * DAY)).slice(0, 10));
}

/** ADMIN_FX_TO_EUR="USD=0.92,GBP=1.17" → { EUR: 1, USD: 0.92, GBP: 1.17 }. Ungültiges fällt weg. */
export function parseFx(raw: string | undefined): Record<string, number> {
    const out: Record<string, number> = { EUR: 1 };
    for (const part of (raw ?? "").split(",")) {
        const m = part.trim().match(/^([A-Za-z]{3})\s*=\s*([0-9]*\.?[0-9]+)$/);
        if (m && Number(m[2]) > 0) out[m[1].toUpperCase()] = Number(m[2]);
    }
    return out;
}

const num = (raw: string | undefined): number | null => {
    const v = Number(raw);
    return raw !== undefined && raw.trim() !== "" && Number.isFinite(v) && v >= 0 ? v : null;
};

// ── Finanzen ─────────────────────────────────────────────────────────────────

export type CostCategory = "infrastructure" | "ai" | "software" | "payments" | "marketing" | "legal" | "other";
export const COST_CATEGORIES: CostCategory[] = ["infrastructure", "ai", "software", "payments", "marketing", "legal", "other"];
export type Recurrence = "once" | "monthly" | "yearly";

export interface CostRow {
    id: string; booked_on: string; category: CostCategory; vendor: string; note?: string | null;
    amount_cents: number; currency: string; recurrence: Recurrence; created_at?: string;
}
interface InvoiceRow { invoice_number?: string; provider_key?: string; status: string; amount_cents: number; currency?: string; issued_at?: string; paid_at?: string | null; due_at?: string | null }
interface LedgerRow { id: string; kind: string; payment_status?: string | null; final_fee_cents: number; currency?: string; created_at: string; area_code?: string | null; countries?: string[] | null; provider_key?: string; booking_id?: string | null }
interface PayEvent { ledger_id: string; status: string; created_at?: string }

/** Ausgaben je Monat (Ist): nur, was in diesem Monat gebucht wurde. Eine Wiederkehr ist keine Zahlung. */
export function costsByMonth(costs: CostRow[], months: string[]): Amounts[] {
    return months.map((m) => {
        const a: Amounts = {};
        for (const c of costs) if (monthKey(c.booked_on) === m) add(a, c.currency, c.amount_cents);
        return a;
    });
}

/**
 * Erwartete Ausgaben je Monat (Prognose) aus wiederkehrenden Posten, die in dem
 * Monat noch nicht gebucht sind. Posten desselben Anbieters mit gleicher
 * Kategorie, Wiederkehr und Waehrung sind EINE Reihe; der juengste Betrag davor
 * gilt. Wer den Posten im Monat bucht, macht aus der Prognose ein Ist — doppelt
 * gezaehlt wird nie.
 */
export function plannedCostsByMonth(costs: CostRow[], months: string[]): Amounts[] {
    const series = new Map<string, CostRow[]>();
    for (const c of costs) {
        if (c.recurrence === "once") continue;
        const k = [c.vendor.trim().toLowerCase(), c.category, c.recurrence, c.currency.toUpperCase()].join("|");
        series.set(k, [...(series.get(k) ?? []), c]);
    }
    return months.map((m) => {
        const a: Amounts = {};
        for (const rows of series.values()) {
            if (rows.some((c) => monthKey(c.booked_on) === m)) continue;
            const latest = rows.filter((c) => monthKey(c.booked_on) < m).sort((x, y) => y.booked_on.localeCompare(x.booked_on))[0];
            if (!latest) continue;
            if (latest.recurrence === "yearly" && m.slice(5) !== monthKey(latest.booked_on).slice(5)) continue;
            add(a, latest.currency, latest.amount_cents);
        }
        return a;
    });
}

/** Lead-Gebühren je Monat: nur Belastungen, deren wirksamer Status `captured` oder `n/a` ist. */
export function leadFeesByMonth(ledger: LedgerRow[], events: PayEvent[], months: string[]): Amounts[] {
    const byLedger = new Map<string, PayEvent[]>();
    for (const e of events) byLedger.set(e.ledger_id, [...(byLedger.get(e.ledger_id) ?? []), e]);
    const out = months.map(() => ({} as Amounts));
    for (const l of ledger) {
        if (l.kind !== "charge") continue;
        const status = resolveLedgerStatus(l, byLedger.get(l.id) ?? []);
        if (status !== "captured" && status !== "n/a") continue;
        const i = months.indexOf(monthKey(l.created_at));
        if (i >= 0) add(out[i], l.currency ?? "USD", l.final_fee_cents);
    }
    return out;
}

/** Partner-Abos je Monat: bezahlte Rechnungen nach Zahlungsmonat (Rechnungen tragen nur Abos, keine Leads — billing.ts). */
export function invoicesByMonth(invoices: InvoiceRow[], months: string[]): Amounts[] {
    const out = months.map(() => ({} as Amounts));
    for (const inv of invoices) {
        if (inv.status !== "paid") continue;
        const i = months.indexOf(monthKey(inv.paid_at ?? inv.issued_at ?? ""));
        if (i >= 0) add(out[i], inv.currency, inv.amount_cents);
    }
    return out;
}

export interface FinanceArea {
    fx: Record<string, number>;
    months: string[];
    revenue: {
        leadFees: Amounts[] | null;
        partnerSubscriptions: Amounts[] | null;
        /** Monitoring-Abos rechnet Stripe direkt ab; der Bestand kennt nur den Status. */
        monitoring: null;
        affiliate: null;
    };
    /** Gebucht (Ist). */
    expenses: Amounts[] | null;
    /** Erwartet aus wiederkehrenden Posten, in dem Monat noch nicht gebucht (Prognose). */
    expensesPlanned: Amounts[] | null;
    mrr: Amounts | null;
    subscriptions: { partnerActive: number; partnerPastDue: number | null; monitoringActive: number | null } | null;
    openInvoices: Array<{ invoice_number: string; provider_key: string; amount_cents: number; currency: string; due_at: string | null; overdue: boolean }> | null;
    costs: CostRow[] | null;
    missing: Array<{ key: "monitoring_revenue" | "affiliate"; reason: string }>;
}

export function computeFinance(input: {
    now: Date; fx: Record<string, number>; invoices: InvoiceRow[] | null; ledger: LedgerRow[] | null; payEvents: PayEvent[] | null;
    costs: CostRow[] | null; cockpit: Cockpit | null;
}): FinanceArea {
    const months = lastMonths(input.now);
    return {
        fx: input.fx,
        months,
        revenue: {
            leadFees: input.ledger && input.payEvents ? leadFeesByMonth(input.ledger, input.payEvents, months) : null,
            partnerSubscriptions: input.invoices ? invoicesByMonth(input.invoices, months) : null,
            monitoring: null,
            affiliate: null,
        },
        expenses: input.costs ? costsByMonth(input.costs, months) : null,
        expensesPlanned: input.costs ? plannedCostsByMonth(input.costs, months) : null,
        mrr: input.cockpit?.money.mrr ?? null,
        subscriptions: input.cockpit?.money.subscriptions
            ? { partnerActive: input.cockpit.money.subscriptions.active, partnerPastDue: input.cockpit.money.subscriptions.pastDue, monitoringActive: input.cockpit.money.assistantActive }
            : null,
        openInvoices: input.invoices
            ? input.invoices.filter((i) => i.status === "open" || i.status === "failed")
                .map((i) => ({ invoice_number: i.invoice_number ?? "—", provider_key: i.provider_key ?? "—", amount_cents: i.amount_cents, currency: (i.currency ?? "EUR").toUpperCase(), due_at: i.due_at ?? null, overdue: isOverdue(i.due_at, input.now) }))
                .sort((a, b) => Number(b.overdue) - Number(a.overdue) || String(a.due_at).localeCompare(String(b.due_at)))
                .slice(0, 20)
            : null,
        costs: input.costs ? [...input.costs].sort((a, b) => b.booked_on.localeCompare(a.booked_on)).slice(0, 50) : null,
        missing: [
            { key: "monitoring_revenue", reason: "Monitoring-Abos rechnet Stripe direkt ab; im Bestand steht nur der Status, kein Betrag." },
            { key: "affiliate", reason: "Es gibt noch keine Affiliate-Quelle." },
        ],
    };
}

// ── Leads ────────────────────────────────────────────────────────────────────

export interface LeadsArea {
    leads30: number | null;
    leadsPrev30: number | null;
    /** Anteil der Leads, zu denen der Anbieter ein Angebot gemeldet hat (lead_proposal_reported). */
    proposalRate: number | null;
    refundRate: number | null;
    heldRate: number | null;
    matrix: { areas: Array<{ code: string; label: string }>; countries: string[]; cells: number[][] } | null;
    topProviders: Array<{ provider_key: string; leads: number }> | null;
    missing: Array<{ key: "leakage"; reason: string }>;
}

export function computeLeads(input: {
    now: Date; ledger60: LedgerRow[] | null; payEvents: PayEvent[] | null; proposals: EventRow[] | null;
    categories: Array<{ code: string; label_en: string }> | null; heldRate: number | null;
}): LeadsArea {
    const from30 = iso(daysAgo(input.now, 30));
    const charges = input.ledger60?.filter((l) => l.kind === "charge") ?? null;
    const recent = charges?.filter((l) => l.created_at >= from30) ?? null;
    const byLedger = new Map<string, PayEvent[]>();
    for (const e of input.payEvents ?? []) byLedger.set(e.ledger_id, [...(byLedger.get(e.ledger_id) ?? []), e]);
    const refunded = recent && input.payEvents ? recent.filter((l) => resolveLedgerStatus(l, byLedger.get(l.id) ?? []) === "refunded").length : null;

    let matrix: LeadsArea["matrix"] = null;
    if (recent) {
        const areaCount = new Map<string, number>();
        const countryCount = new Map<string, number>();
        for (const l of recent) {
            const a = l.area_code ?? "unknown";
            areaCount.set(a, (areaCount.get(a) ?? 0) + 1);
            for (const c of l.countries?.length ? l.countries : ["—"]) countryCount.set(c, (countryCount.get(c) ?? 0) + 1);
        }
        const areas = [...areaCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([code]) => code);
        const countries = [...countryCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c]) => c);
        const label = new Map((input.categories ?? []).map((c) => [c.code, c.label_en]));
        matrix = {
            areas: areas.map((code) => ({ code, label: label.get(code) ?? code })),
            countries,
            cells: areas.map((a) => countries.map((c) => recent.filter((l) => (l.area_code ?? "unknown") === a && (l.countries?.length ? l.countries : ["—"]).includes(c)).length)),
        };
    }
    const providers = new Map<string, number>();
    for (const l of recent ?? []) if (l.provider_key) providers.set(l.provider_key, (providers.get(l.provider_key) ?? 0) + 1);
    const proposed = input.proposals && recent
        ? new Set(input.proposals.filter((e) => e.payload?.proposalIssued === true).map((e) => String(e.payload?.bookingId ?? "")))
        : null;
    const withBooking = recent?.filter((l) => l.booking_id) ?? [];
    return {
        leads30: recent?.length ?? null,
        leadsPrev30: charges ? charges.length - (recent?.length ?? 0) : null,
        proposalRate: proposed ? ratio(withBooking.filter((l) => proposed.has(String(l.booking_id))).length, withBooking.length) : null,
        refundRate: refunded !== null && recent ? ratio(refunded, recent.length) : null,
        heldRate: input.heldRate,
        matrix,
        topProviders: recent ? [...providers.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([provider_key, leads]) => ({ provider_key, leads })) : null,
        missing: [{ key: "leakage", reason: "Kontakte außerhalb der Plattform werden nicht gemessen — es gibt noch keine Grundlage, um Abwanderung zu zählen." }],
    };
}

// ── Nachfrage ────────────────────────────────────────────────────────────────

interface SessionRow { created_at: string; country?: string | null; markets?: string[] | null; categories?: string[] | null }
interface MarketRequestRow { market: string; domains?: string[] | null; notify?: boolean; notified_at?: string | null; created_at: string }

export interface DemandArea {
    sessions7: number | null;
    sessionsPrev7: number | null;
    /**
     * Was der Bestand über den Weg durch den Wizard weiß — keine Einzelschritte (die misst niemand).
     * Eine Sitzung wird erst auf der Ergebnisseite gespeichert: `saved` heißt also
     * "Risk Map erreicht", nicht "gestartet". Eine eigene Stufe "Ergebnis" gab es bis
     * 24.12.2026 aus `risk_summary`; das Feld schreibt niemand, sie stand immer auf 0.
     */
    funnel: Array<{ key: "saved" | "scoped" | "booked"; count: number }> | null;
    topMarkets: Array<{ market: string; sessions: number }> | null;
    marketRequests: Array<{ market: string; requests: number; notify: number; open: number; domains: string[]; oldest: string }> | null;
    series: { dates: string[]; sessions: number[] } | null;
    missing: Array<{ key: "wizard_steps"; reason: string }>;
}

export function computeDemand(input: { now: Date; sessions30: SessionRow[] | null; bookings30: Array<{ created_at: string }> | null; marketRequests: MarketRequestRow[] | null }): DemandArea {
    const from7 = iso(daysAgo(input.now, 7));
    const from14 = iso(daysAgo(input.now, 14));
    const s = input.sessions30;
    const markets = new Map<string, number>();
    for (const r of s ?? []) for (const m of r.markets?.length ? r.markets : r.country ? [r.country] : []) markets.set(m, (markets.get(m) ?? 0) + 1);
    const reqs = new Map<string, { requests: number; notify: number; open: number; domains: Set<string>; oldest: string }>();
    for (const r of input.marketRequests ?? []) {
        const e = reqs.get(r.market) ?? { requests: 0, notify: 0, open: 0, domains: new Set<string>(), oldest: r.created_at };
        e.requests++;
        if (r.notify) e.notify++;
        if (!r.notified_at) e.open++;
        for (const d of r.domains ?? []) e.domains.add(d);
        if (r.created_at < e.oldest) e.oldest = r.created_at;
        reqs.set(r.market, e);
    }
    const days = lastDays(input.now, 14);
    return {
        sessions7: s ? s.filter((r) => r.created_at >= from7).length : null,
        sessionsPrev7: s ? s.filter((r) => r.created_at >= from14 && r.created_at < from7).length : null,
        funnel: s && input.bookings30 ? [
            { key: "saved", count: s.length },
            { key: "scoped", count: s.filter((r) => (r.categories?.length ?? 0) > 0).length },
            { key: "booked", count: input.bookings30.length },
        ] : null,
        topMarkets: s ? [...markets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([market, sessions]) => ({ market, sessions })) : null,
        marketRequests: input.marketRequests
            ? [...reqs.entries()].map(([market, e]) => ({ market, requests: e.requests, notify: e.notify, open: e.open, domains: [...e.domains].slice(0, 6), oldest: e.oldest }))
                .sort((a, b) => b.requests - a.requests).slice(0, 20)
            : null,
        series: s ? { dates: days, sessions: days.map((d) => s.filter((r) => r.created_at.slice(0, 10) === d).length) } : null,
        missing: [{ key: "wizard_steps", reason: "Einzelne Wizard-Schritte werden nicht protokolliert; der Trichter zeigt, was der Bestand belegt." }],
    };
}

// ── Angebot ──────────────────────────────────────────────────────────────────

interface ApplicationRow { status: string; created_at: string }
interface ProviderRow { provider_key: string; lifecycle_status: string; lifecycle_status_since?: string | null }
interface SubmittedEvidenceRow { id: string; provider_key: string; evidence_type: string; source: string | null; result: string | null; upload_confirmed: boolean | null; uploaded_at: string | null; received_at: string | null }
interface FulfilledRequestRow { fulfilled_evidence_id: string | null }
interface ServiceRow { id: string; provider_key?: string; service_code: string; status: string }
interface CoverageRow { service_id: string; country_code: string; status: string }
interface EvidenceRow { provider_key: string; evidence_type: string; expires_at: string | null; result: string }

const ONBOARDING = new Set(["draft", "submitted", "more_info_required", "under_verification", "approved_pending_activation"]);
const LIVE = new Set(["active", "limited", "reverification_due"]);

export interface SupplyArea {
    pipeline: Array<{ key: "applied" | "invited" | "onboarding" | "verifying" | "live"; count: number }> | null;
    applicationsWaiting: number | null;
    providers: { live: number; onboarding: number; paused: number; suspended: number; ended: number } | null;
    coverage: { areas: string[]; countries: string[]; supply: number[][]; demand: number[][] } | null;
    expiringEvidence: Array<{ provider_key: string; evidence_type: string; expires_at: string; days: number }> | null;
    /** Eingereichte Nachweise ohne Entscheidung (Regel in evidenceInbox.ts); null, wenn eine Quelle fehlt. */
    evidenceToReview: PendingEvidence[] | null;
}

export function computeSupply(input: {
    now: Date; applications: ApplicationRow[] | null; providers: ProviderRow[] | null; services: ServiceRow[] | null;
    coverage: CoverageRow[] | null; sessions90: SessionRow[] | null; evidence: EvidenceRow[] | null;
    submittedEvidence?: SubmittedEvidenceRow[] | null; fulfilledRequests?: FulfilledRequestRow[] | null;
}): SupplyArea {
    const apps = input.applications;
    const ps = input.providers;
    let coverage: SupplyArea["coverage"] = null;
    if (input.services && input.coverage) {
        const svc = new Map(input.services.filter((s) => s.status === "approved" || s.status === "limited").map((s) => [s.id, s.service_code]));
        const supply = new Map<string, number>();
        for (const c of input.coverage) {
            if (c.status !== "approved" && c.status !== "limited") continue;
            const code = svc.get(c.service_id);
            if (code) supply.set(`${code}|${c.country_code}`, (supply.get(`${code}|${c.country_code}`) ?? 0) + 1);
        }
        const demand = new Map<string, number>();
        for (const s of input.sessions90 ?? []) {
            for (const a of s.categories ?? []) for (const m of s.markets?.length ? s.markets : s.country ? [s.country] : []) demand.set(`${a}|${m}`, (demand.get(`${a}|${m}`) ?? 0) + 1);
        }
        const weight = new Map<string, number>();
        const cw = new Map<string, number>();
        for (const [k, v] of [...supply, ...demand]) {
            const [a, c] = k.split("|");
            weight.set(a, (weight.get(a) ?? 0) + v);
            cw.set(c, (cw.get(c) ?? 0) + v);
        }
        const areas = [...weight.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([a]) => a);
        const countries = [...cw.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([c]) => c);
        coverage = {
            areas, countries,
            supply: areas.map((a) => countries.map((c) => supply.get(`${a}|${c}`) ?? 0)),
            demand: areas.map((a) => countries.map((c) => demand.get(`${a}|${c}`) ?? 0)),
        };
    }
    const horizon = iso(new Date(input.now.getTime() + 60 * DAY)).slice(0, 10);
    const today = iso(input.now).slice(0, 10);
    return {
        pipeline: apps && ps ? [
            { key: "applied", count: apps.filter((a) => a.status === "received").length },
            { key: "invited", count: apps.filter((a) => a.status === "invited").length },
            { key: "onboarding", count: ps.filter((p) => ["draft", "submitted", "more_info_required"].includes(p.lifecycle_status)).length },
            { key: "verifying", count: ps.filter((p) => ["under_verification", "approved_pending_activation"].includes(p.lifecycle_status)).length },
            { key: "live", count: ps.filter((p) => LIVE.has(p.lifecycle_status)).length },
        ] : null,
        applicationsWaiting: apps ? apps.filter((a) => a.status === "received").length : null,
        providers: ps ? {
            live: ps.filter((p) => LIVE.has(p.lifecycle_status)).length,
            onboarding: ps.filter((p) => ONBOARDING.has(p.lifecycle_status)).length,
            paused: ps.filter((p) => p.lifecycle_status === "paused").length,
            suspended: ps.filter((p) => p.lifecycle_status === "suspended").length,
            ended: ps.filter((p) => p.lifecycle_status === "terminated").length,
        } : null,
        coverage,
        expiringEvidence: input.evidence
            ? input.evidence.filter((e) => e.expires_at && e.expires_at <= horizon && e.result !== "rejected" && e.result !== "expired")
                .map((e) => ({ provider_key: e.provider_key, evidence_type: e.evidence_type, expires_at: e.expires_at!, days: Math.round((Date.parse(e.expires_at!) - Date.parse(today)) / DAY) }))
                .sort((a, b) => a.expires_at.localeCompare(b.expires_at)).slice(0, 20)
            : null,
        evidenceToReview: ps && input.submittedEvidence && input.fulfilledRequests
            ? pendingEvidence({ providers: ps, evidence: input.submittedEvidence, fulfilledEvidenceIds: input.fulfilledRequests.map((r) => r.fulfilled_evidence_id).filter((x): x is string => !!x) })
            : null,
    };
}

// ── Qualität ─────────────────────────────────────────────────────────────────

interface DisputeRow { id: string; provider_key: string; slot_start?: string; dispute_status: string; created_at: string }
interface IncidentRow { provider_key: string; kind: string; recorded_at: string }
interface EnforcementRow { provider_key: string; decision?: string | null; created_at: string; appeal_at?: string | null }
interface ReviewRow { provider_key?: string | null; from_role: string; rating?: number | string | null; created_at: string }

export interface QualityArea {
    cases: Array<{ kind: "dispute" | "enforcement" | "incident"; provider_key: string; since: string; stage: string; ref: string | null }> | null;
    providers: Array<{ provider_key: string; rating: number | null; reviews: number; incidents30: number; enforcementOpen: number }> | null;
    reviews: { count: number; avgRating: number | null; last30: number } | null;
}

export function computeQuality(input: { now: Date; disputes: DisputeRow[] | null; incidents: IncidentRow[] | null; enforcement: EnforcementRow[] | null; reviews: ReviewRow[] | null }): QualityArea {
    const from30 = iso(daysAgo(input.now, 30));
    const ok = input.disputes && input.incidents && input.enforcement;
    const cases: QualityArea["cases"] = ok ? [
        ...input.disputes!.map((d) => ({ kind: "dispute" as const, provider_key: d.provider_key, since: d.created_at, stage: "open", ref: d.id })),
        ...input.enforcement!.map((e) => ({ kind: "enforcement" as const, provider_key: e.provider_key, since: e.created_at, stage: e.appeal_at ? "appeal" : (e.decision ?? "open"), ref: null })),
        ...input.incidents!.filter((i) => i.recorded_at >= from30).map((i) => ({ kind: "incident" as const, provider_key: i.provider_key, since: i.recorded_at, stage: i.kind, ref: null })),
    ].sort((a, b) => b.since.localeCompare(a.since)).slice(0, 30) : null;

    const userReviews = input.reviews?.filter((r) => r.from_role === "user" && r.provider_key) ?? null;
    let providers: QualityArea["providers"] = null;
    if (userReviews && input.incidents && input.enforcement) {
        const keys = new Set([...userReviews.map((r) => r.provider_key!), ...input.incidents.map((i) => i.provider_key), ...input.enforcement.map((e) => e.provider_key)]);
        providers = [...keys].map((k) => {
            const rs = userReviews.filter((r) => r.provider_key === k).map((r) => Number(r.rating)).filter((x) => Number.isFinite(x));
            return {
                provider_key: k,
                rating: rs.length ? Math.round((rs.reduce((a, b) => a + b, 0) / rs.length) * 10) / 10 : null,
                reviews: rs.length,
                incidents30: input.incidents!.filter((i) => i.provider_key === k && i.recorded_at >= from30).length,
                enforcementOpen: input.enforcement!.filter((e) => e.provider_key === k).length,
            };
        }).sort((a, b) => (b.incidents30 + b.enforcementOpen) - (a.incidents30 + a.enforcementOpen) || (a.rating ?? 9) - (b.rating ?? 9)).slice(0, 12);
    }
    const ratings = userReviews?.map((r) => Number(r.rating)).filter((x) => Number.isFinite(x)) ?? [];
    return {
        cases,
        providers,
        reviews: userReviews ? { count: userReviews.length, avgRating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null, last30: userReviews.filter((r) => r.created_at >= from30).length } : null,
    };
}

// ── System ───────────────────────────────────────────────────────────────────

interface CheckRow { checked_at: string; ok: boolean; checks: Array<{ name: string; state: string; ms: number }> }
interface WatcherRunRow { ran_at: string; watcher: string; ok: boolean; shadow: boolean }

export interface SystemArea {
    current: DependencyReport | null;
    history: CheckRow[] | null;
    watchers: { runs24: number; failed24: number; lastRanAt: string | null; shadow: boolean; expectedEveryMs: number; enabled: boolean } | null;
    errors7: Array<{ type: string; count: number; last: string | null }> | null;
    schema: { state: string; missing: number } | null;
    build: { env: string | null; commit: string | null };
    missing: Array<{ key: "uptime" | "ci"; reason: string }>;
}

export function computeSystem(input: {
    now: Date; current: DependencyReport | null; history: CheckRow[] | null; runs: WatcherRunRow[] | null; events7: EventRow[] | null;
    schema: { state: string; missing: number } | null; env: Record<string, string | undefined>;
    buildInfo?: { sha?: string; channel?: string } | null;
}): SystemArea {
    const errs = new Map<string, { count: number; last: string | null }>();
    for (const e of input.events7 ?? []) {
        if (!ERROR_RE.test(e.type)) continue;
        const x = errs.get(e.type) ?? { count: 0, last: null };
        x.count++;
        const at = e.timestamp ?? e.created_at ?? null;
        if (at && (!x.last || at > x.last)) x.last = at;
        errs.set(e.type, x);
    }
    return {
        current: input.current,
        history: input.history ? [...input.history].sort((a, b) => a.checked_at.localeCompare(b.checked_at)) : null,
        watchers: input.runs ? {
            runs24: input.runs.length,
            failed24: input.runs.filter((r) => !r.ok).length,
            lastRanAt: input.runs.map((r) => r.ran_at).sort().at(-1) ?? null,
            shadow: watcherConfig.shadow,
            expectedEveryMs: watcherConfig.tickMs,
            enabled: watcherConfig.enabled,
        } : null,
        errors7: input.events7 ? [...errs.entries()].map(([type, v]) => ({ type, ...v })).sort((a, b) => b.count - a.count).slice(0, 12) : null,
        schema: input.schema,
        build: {
            // Vorrang: ausdrücklich gesetzt > was der Deploy neben das Bundle legt
            // (api-build-info.json) > NODE_ENV. So braucht Staging keine Handarbeit.
            env: input.env.APP_ENV?.trim() || input.buildInfo?.channel?.trim() || input.env.NODE_ENV?.trim() || null,
            commit: (input.env.GIT_COMMIT_SHA || input.buildInfo?.sha || input.env.RENDER_GIT_COMMIT || input.env.SOURCE_COMMIT || "").trim().slice(0, 12) || null,
        },
        missing: [
            { key: "uptime", reason: "Kein externer Uptime-Monitor angebunden — die Prüfung hier läuft im selben Prozess wie die API." },
            { key: "ci", reason: "CI-Läufe liegen bei GitHub und sind nicht angebunden." },
        ],
    };
}

// ── Privacy & AI ─────────────────────────────────────────────────────────────

interface UsageRow { created_at: string; operation: string; model: string; prompt_tokens: number | null; completion_tokens: number | null; ok: boolean }

export interface PrivacyArea {
    ai30: { requests: number; redacted: number } | null;
    reveals30: number | null;
    retentionDeleted30: number | null;
    /** Angenommene Nutzungsvereinbarungen (user_agreement_acceptance). */
    agreements30: number | null;
    series: { dates: string[]; requests: number[]; redacted: number[] } | null;
    usage: {
        calls30: number; failed30: number; promptTokens30: number; completionTokens30: number; unmetered30: number;
        byModel: Array<{ model: string; operation: string; calls: number; promptTokens: number; completionTokens: number; costCents: number | null }>;
        monthCostCents: number | null;
        budgetCents: number | null;
        priced: boolean;
    } | null;
    missing: Array<{ key: "upload_gate"; reason: string }>;
}

/** EUR-Cent aus Token und Preisen je 1 Mio. Token; ohne Preis null. */
export function tokenCostCents(prompt: number, completion: number, price: { inEur: number | null; outEur: number | null }): number | null {
    if (price.inEur === null || price.outEur === null) return null;
    return Math.round(((prompt * price.inEur + completion * price.outEur) / 1_000_000) * 100);
}

export function computePrivacy(input: { now: Date; events30: EventRow[] | null; usage30: UsageRow[] | null; agreements30?: Array<{ accepted_at: string }> | null; env: Record<string, string | undefined> }): PrivacyArea {
    const ev = input.events30;
    const days = lastDays(input.now, 14);
    const dayOf = (e: EventRow) => String(e.timestamp ?? e.created_at ?? "").slice(0, 10);
    const ai = ev?.filter((e) => e.type === "assistant_chat") ?? null;
    const price = { inEur: num(input.env.LLM_PRICE_EUR_PER_MTOK_IN), outEur: num(input.env.LLM_PRICE_EUR_PER_MTOK_OUT) };
    // Embeddings kosten je Token einen Bruchteil des Chats. Ohne eigenen Preis
    // gilt der Chat-Eingangspreis — die Schätzung liegt dann eher zu hoch als zu niedrig.
    const embedEur = num(input.env.LLM_PRICE_EUR_PER_MTOK_EMBED) ?? price.inEur;
    const priceFor = (operation: string) => (operation === "embed" ? { inEur: embedEur, outEur: embedEur } : price);
    const costOf = (rows: Array<{ operation: string; prompt: number; completion: number }>) => {
        let total = 0;
        for (const r of rows) {
            const c = tokenCostCents(r.prompt, r.completion, priceFor(r.operation));
            if (c === null) return null;
            total += c;
        }
        return total;
    };
    const budget = num(input.env.LLM_MONTHLY_BUDGET_EUR);
    let usage: PrivacyArea["usage"] = null;
    if (input.usage30) {
        const u = input.usage30;
        const groups = new Map<string, { model: string; operation: string; calls: number; promptTokens: number; completionTokens: number }>();
        for (const r of u) {
            const k = `${r.model}|${r.operation}`;
            const g = groups.get(k) ?? { model: r.model, operation: r.operation, calls: 0, promptTokens: 0, completionTokens: 0 };
            g.calls++; g.promptTokens += r.prompt_tokens ?? 0; g.completionTokens += r.completion_tokens ?? 0;
            groups.set(k, g);
        }
        const month = monthKey(input.now);
        const inMonth = u.filter((r) => monthKey(r.created_at) === month);
        usage = {
            calls30: u.length,
            failed30: u.filter((r) => !r.ok).length,
            promptTokens30: u.reduce((s, r) => s + (r.prompt_tokens ?? 0), 0),
            completionTokens30: u.reduce((s, r) => s + (r.completion_tokens ?? 0), 0),
            unmetered30: u.filter((r) => r.prompt_tokens === null).length,
            byModel: [...groups.values()].map((g) => ({ ...g, costCents: tokenCostCents(g.promptTokens, g.completionTokens, priceFor(g.operation)) })).sort((a, b) => b.calls - a.calls),
            monthCostCents: costOf(["chat", "embed"].map((op) => {
                const rows = inMonth.filter((r) => (op === "embed") === (r.operation === "embed"));
                return { operation: op, prompt: rows.reduce((s, r) => s + (r.prompt_tokens ?? 0), 0), completion: rows.reduce((s, r) => s + (r.completion_tokens ?? 0), 0) };
            })),
            budgetCents: budget === null ? null : Math.round(budget * 100),
            priced: price.inEur !== null && price.outEur !== null,
        };
    }
    return {
        ai30: ai ? { requests: ai.length, redacted: ai.filter((e) => e.payload?.redacted === true).length } : null,
        reveals30: ev ? ev.filter((e) => e.type === "lead.revealed").length : null,
        retentionDeleted30: ev ? ev.filter((e) => e.type === "retention_deleted").length : null,
        agreements30: input.agreements30 ? input.agreements30.length : null,
        series: ai ? { dates: days, requests: days.map((d) => ai.filter((e) => dayOf(e) === d).length), redacted: days.map((d) => ai.filter((e) => dayOf(e) === d && e.payload?.redacted === true).length) } : null,
        usage,
        missing: [{ key: "upload_gate", reason: "Das Upload-Gate protokolliert Grenzübertritte bisher nur ins Server-Log, nicht in eine Tabelle — Uploads und Sperren lassen sich hier noch nicht zählen." }],
    };
}

// ── Heute ────────────────────────────────────────────────────────────────────

export type InboxKind = "applications" | "disputes" | "invoices_overdue" | "provider_attention" | "evidence_submitted" | "evidence_expiring" | "market_requests" | "system_failing" | "watchers_silent";

export interface TodayArea {
    inbox: Array<{ kind: InboxKind; count: number; detail: string | null; to: string }>;
    /** Quellen, ohne die die Liste nicht vollständig sein kann. */
    incomplete: boolean;
    pulse: {
        revenueMonth: Amounts | null;
        /** Kurse nach EUR (ADMIN_FX_TO_EUR), wie im Finanzbereich. */
        fx: Record<string, number>;
        leads7: number | null;
        sessions7: number | null;
        system: { ok: boolean | null; failing: string[]; checked: number; checkedAt: string | null };
    };
}

export function computeToday(input: {
    now: Date; cockpit: Cockpit | null; finance: FinanceArea; supply: SupplyArea; demand: DemandArea; system: SystemArea; leads7: number | null;
}): TodayArea {
    const { cockpit, finance, supply, demand, system } = input;
    const inbox: TodayArea["inbox"] = [];
    const push = (kind: InboxKind, count: number | null | undefined, to: string, detail: string | null = null) => { if (count) inbox.push({ kind, count, detail, to }); };
    push("system_failing", system.current && !system.current.ok ? system.current.checks.filter((c) => c.state !== "ok" && c.state !== "not_configured").length || 1 : 0, "system",
        system.current?.checks.filter((c) => c.state !== "ok" && c.state !== "not_configured").map((c) => c.name).join(", ") || null);
    const silent = system.watchers && system.watchers.enabled && (!system.watchers.lastRanAt || input.now.getTime() - Date.parse(system.watchers.lastRanAt) > 3 * system.watchers.expectedEveryMs);
    push("watchers_silent", silent ? 1 : 0, "system", system.watchers?.lastRanAt ?? null);
    push("applications", supply.applicationsWaiting, "applications");
    push("disputes", cockpit?.voice.disputesOpen, "quality");
    const overdue = finance.openInvoices?.filter((i) => i.overdue) ?? [];
    push("invoices_overdue", overdue.length, "finance", overdue.slice(0, 3).map((i) => i.invoice_number).join(", ") || null);
    push("evidence_submitted", supply.evidenceToReview?.length, "providers", [...new Set(supply.evidenceToReview?.map((e) => e.provider_key) ?? [])].slice(0, 3).join(", ") || null);
    push("provider_attention", cockpit?.trust.attentionTotal, "providers", cockpit?.trust.attention?.slice(0, 3).map((a) => a.provider_key).join(", ") ?? null);
    const soon = supply.expiringEvidence?.filter((e) => e.days <= 14) ?? [];
    push("evidence_expiring", soon.length, "supply", soon.slice(0, 3).map((e) => e.provider_key).join(", ") || null);
    const openReqs = demand.marketRequests?.reduce((s, r) => s + r.open, 0) ?? 0;
    push("market_requests", openReqs, "demand", demand.marketRequests?.slice(0, 3).map((r) => r.market).join(", ") || null);

    const month = finance.months.length - 1;
    const revenueMonth = finance.revenue.leadFees && finance.revenue.partnerSubscriptions
        ? Object.entries(finance.revenue.partnerSubscriptions[month]).reduce((a, [c, v]) => ({ ...a, [c]: (a[c] ?? 0) + v }), { ...finance.revenue.leadFees[month] } as Amounts)
        : null;
    return {
        inbox,
        incomplete: !cockpit || !finance.openInvoices || supply.applicationsWaiting === null || supply.evidenceToReview === null || !demand.marketRequests || !system.current,
        pulse: {
            revenueMonth,
            fx: finance.fx,
            leads7: input.leads7,
            sessions7: demand.sessions7,
            system: {
                ok: system.current ? system.current.ok : null,
                failing: system.current?.checks.filter((c) => c.state !== "ok" && c.state !== "not_configured").map((c) => c.name) ?? [],
                checked: system.current?.checks.filter((c) => c.state !== "not_configured").length ?? 0,
                checkedAt: system.current?.checkedAt ?? null,
            },
        },
    };
}

// ── Laden ────────────────────────────────────────────────────────────────────

export interface AreaDeps {
    correlationId: string;
    now?: Date;
    env?: Record<string, string | undefined>;
    /** Abhängigkeitsprüfung aus dem Zwischenspeicher (index.ts reicht dependencyReport durch). */
    readiness: () => Promise<DependencyReport>;
    cockpit?: () => Promise<Cockpit>;
    reader?: Reader;
}

/** Einmal je Anfrage: welche Anbieter fiktive Testprofile sind. null = nicht lesbar. */
async function loadTestKeys(r: Reader): Promise<Set<string> | null> {
    return testProviderKeys(await r.rows<{ provider_key: string; is_test: boolean }>("providers", "providers", { select: "provider_key,is_test", is_test: "eq.true" }));
}

async function loadFinance(r: Reader, now: Date, env: Record<string, string | undefined>, cockpit: Cockpit | null, test: Set<string> | null): Promise<FinanceArea> {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const [invoices, ledger, payEvents, costs] = await Promise.all([
        r.rows<InvoiceRow>("invoices", "invoices", { select: "invoice_number,provider_key,status,amount_cents,currency,issued_at,paid_at,due_at" }, { order: "issued_at.desc" }),
        r.rows<LedgerRow>("provider_lead_ledger", "provider_lead_ledger", { select: "id,provider_key,kind,payment_status,final_fee_cents,currency,created_at", created_at: `gte.${iso(from)}` }, { order: "created_at.desc" }),
        r.rows<PayEvent>("provider_lead_ledger_payment_events", "provider_lead_ledger_payment_events", { select: "ledger_id,status,created_at", created_at: `gte.${iso(from)}` }, { order: "created_at.asc", limit: 5000 }),
        r.rows<CostRow>("operating_costs", "operating_costs", { select: "id,booked_on,category,vendor,note,amount_cents,currency,recurrence,created_at" }, { order: "booked_on.desc" }),
    ]);
    return computeFinance({ now, fx: parseFx(env.ADMIN_FX_TO_EUR), invoices: withoutTest(invoices, test), ledger: withoutTest(ledger, test), payEvents, costs, cockpit });
}

async function loadSupply(r: Reader, now: Date, test: Set<string> | null): Promise<SupplyArea> {
    const [applications, providers, services, coverage, sessions90, evidence, submittedEvidence, fulfilledRequests] = await Promise.all([
        r.rows<ApplicationRow>("provider_applications", "provider_applications", { select: "status,created_at" }, { order: "created_at.desc" }),
        r.rows<ProviderRow>("providers", "providers", { select: "provider_key,lifecycle_status,lifecycle_status_since" }, { order: "provider_key.asc" }),
        r.rows<ServiceRow>("provider_services", "provider_services", { select: "id,provider_key,service_code,status" }, { order: "created_at.desc" }),
        r.rows<CoverageRow>("provider_service_coverage", "provider_service_coverage", { select: "service_id,country_code,status" }, { order: "created_at.desc" }),
        r.rows<SessionRow>("sessions", "sessions", { select: "created_at,country,markets,categories", created_at: `gte.${iso(daysAgo(now, 90))}` }, { order: "created_at.desc" }),
        r.rows<EvidenceRow>("provider_evidence", "provider_evidence", { select: "provider_key,evidence_type,expires_at,result", expires_at: `lte.${iso(new Date(now.getTime() + 60 * DAY)).slice(0, 10)}` }, { order: "expires_at.asc" }),
        // Alle Nachweise, nicht nur die offenen: "erneut eingereicht" braucht die frueheren derselben Art.
        r.rows<SubmittedEvidenceRow>("provider_evidence_submitted", "provider_evidence", { select: "id,provider_key,evidence_type,source,result,upload_confirmed,uploaded_at,received_at" }, { order: "received_at.desc" }),
        r.rows<FulfilledRequestRow>("provider_evidence_requests", "provider_evidence_requests", { select: "fulfilled_evidence_id", status: "eq.fulfilled" }, { order: "fulfilled_at.desc" }),
    ]);
    return computeSupply({
        now, applications, providers: withoutTest(providers, test), services: withoutTest(services, test), coverage, sessions90,
        evidence: withoutTest(evidence, test), submittedEvidence: withoutTest(submittedEvidence, test), fulfilledRequests,
    });
}

async function loadDemand(r: Reader, now: Date, test: Set<string> | null): Promise<DemandArea> {
    const from30 = iso(daysAgo(now, 30));
    const [sessions30, bookings30, marketRequests] = await Promise.all([
        r.rows<SessionRow>("sessions", "sessions", { select: "created_at,country,markets,categories", created_at: `gte.${from30}` }, { order: "created_at.desc" }),
        r.rows<{ created_at: string; provider_key: string }>("scheduling", "scheduling", { select: "created_at,provider_key", created_at: `gte.${from30}` }, { order: "created_at.desc" }),
        r.rows<MarketRequestRow>("market_requests", "market_requests", { select: "market,domains,notify,notified_at,created_at" }, { order: "created_at.desc" }),
    ]);
    return computeDemand({ now, sessions30, bookings30: withoutTest(bookings30, test), marketRequests });
}

async function loadSystem(r: Reader, now: Date, env: Record<string, string | undefined>, readiness: () => Promise<DependencyReport>, correlationId: string): Promise<SystemArea> {
    const from24 = iso(daysAgo(now, 1));
    const [current, history, runs, events7] = await Promise.all([
        readiness().catch((err) => {
            structuredLog("warn", "Admin area readiness unavailable", { correlationId, errorCode: "ADMIN_AREA_SOURCE", severity: "warn", route: "admin/areas", detail: String(err).slice(0, 200) });
            return null;
        }),
        r.rows<CheckRow>("dependency_checks", "dependency_checks", { select: "checked_at,ok,checks", checked_at: `gte.${from24}` }, { order: "checked_at.desc", limit: 200 }),
        r.rows<WatcherRunRow>("watcher_runs", "watcher_runs", { select: "ran_at,watcher,ok,shadow", ran_at: `gte.${from24}` }, { order: "ran_at.desc", limit: 1000 }),
        r.rows<EventRow>("event_log", "event_log", { select: "type,timestamp", timestamp: `gte.${iso(daysAgo(now, 7))}`, type: NO_SHADOW }, { order: "timestamp.desc", limit: 5000 }),
    ]);
    const s = schemaStatus();
    return computeSystem({ now, current, history, runs, events7, schema: { state: s.state, missing: s.missing.length }, env, buildInfo: readBuildInfo(env) });
}

// Die Deploy-Workflows legen api-build-info.json neben index.cjs. Einmal
// gelesen reicht: das Bundle wechselt nur mit einem Neustart.
let buildInfoCache: { sha?: string; channel?: string } | null | undefined;
export function readBuildInfo(env: Record<string, string | undefined> = process.env): { sha?: string; channel?: string } | null {
    if (buildInfoCache !== undefined) return buildInfoCache;
    const candidates = [env.API_BUILD_INFO_FILE, process.argv[1] ? path.join(path.dirname(process.argv[1]), "api-build-info.json") : undefined].filter((p): p is string => !!p);
    buildInfoCache = null;
    for (const p of candidates) {
        try {
            const j = JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, unknown>;
            buildInfoCache = { sha: typeof j.sha === "string" ? j.sha : undefined, channel: typeof j.channel === "string" ? j.channel : undefined };
            break;
        } catch { /* nächster Kandidat — ohne Datei bleibt die Anzeige „—" */ }
    }
    return buildInfoCache;
}

async function loadLeadsCount(r: Reader, now: Date, days: number, test: Set<string> | null): Promise<number | null> {
    const rows = withoutTest(await r.rows<{ id: string; provider_key: string }>("provider_lead_ledger", "provider_lead_ledger", { select: "id,provider_key", kind: "eq.charge", created_at: `gte.${iso(daysAgo(now, days))}` }), test);
    return rows ? rows.length : null;
}

export async function buildArea(area: AreaName, deps: AreaDeps): Promise<{ meta: AreaMeta; data: unknown }> {
    const now = deps.now ?? new Date();
    const env = deps.env ?? process.env;
    const r = deps.reader ?? makeReader(deps.correlationId, undefined, now);
    const cockpitOf = async () => {
        try { return await (deps.cockpit ?? (() => buildCockpit(deps.correlationId)))(); }
        catch (err) {
            structuredLog("warn", "Admin area cockpit unavailable", { correlationId: deps.correlationId, errorCode: "ADMIN_AREA_SOURCE", severity: "warn", route: "admin/areas", detail: String(err).slice(0, 200) });
            return null;
        }
    };
    let data: unknown;
    switch (area) {
        case "finance": {
            const [cockpit, test] = await Promise.all([cockpitOf(), loadTestKeys(r)]);
            data = await loadFinance(r, now, env, cockpit, test);
            break;
        }
        case "supply": data = await loadSupply(r, now, await loadTestKeys(r)); break;
        case "demand": data = await loadDemand(r, now, await loadTestKeys(r)); break;
        case "system": data = await loadSystem(r, now, env, deps.readiness, deps.correlationId); break;
        case "leads": {
            const from60 = iso(daysAgo(now, 60));
            const [ledger60, payEvents, proposals, categories, cockpit, test] = await Promise.all([
                r.rows<LedgerRow>("provider_lead_ledger", "provider_lead_ledger", { select: "id,kind,payment_status,created_at,area_code,countries,provider_key,booking_id,final_fee_cents,currency", created_at: `gte.${from60}` }, { order: "created_at.desc" }),
                r.rows<PayEvent>("provider_lead_ledger_payment_events", "provider_lead_ledger_payment_events", { select: "ledger_id,status,created_at", created_at: `gte.${from60}` }, { order: "created_at.asc", limit: 5000 }),
                r.rows<EventRow>("event_log", "event_log", { select: "type,payload", type: "eq.lead_proposal_reported", timestamp: `gte.${from60}` }, { order: "timestamp.desc" }),
                r.rows<{ code: string; label_en: string }>("service_categories", "service_categories", { select: "code,label_en" }),
                cockpitOf(),
                loadTestKeys(r),
            ]);
            data = computeLeads({ now, ledger60: withoutTest(ledger60, test), payEvents, proposals, categories, heldRate: cockpit?.rates.heldRate ?? null });
            break;
        }
        case "quality": {
            const [disputes, incidents, enforcement, reviews, test] = await Promise.all([
                r.rows<DisputeRow>("scheduling", "scheduling", { select: "id,provider_key,slot_start,dispute_status,created_at", dispute_status: "eq.open" }, { order: "created_at.desc" }),
                r.rows<IncidentRow>("provider_performance_incidents", "provider_performance_incidents", { select: "provider_key,kind,recorded_at", recorded_at: `gte.${iso(daysAgo(now, 90))}` }, { order: "recorded_at.desc" }),
                r.rows<EnforcementRow>("provider_enforcement_actions", "provider_enforcement_actions", { select: "provider_key,decision,created_at,appeal_at", lifted_at: "is.null" }, { order: "created_at.desc" }),
                r.rows<ReviewRow>("reviews", "reviews", { select: "provider_key,from_role,rating,created_at" }, { order: "created_at.desc" }),
                loadTestKeys(r),
            ]);
            data = computeQuality({
                now, disputes: withoutTest(disputes, test), incidents: withoutTest(incidents, test),
                enforcement: withoutTest(enforcement, test), reviews: withoutTest(reviews, test),
            });
            break;
        }
        case "privacy": {
            const from30 = iso(daysAgo(now, 30));
            const [events30, usage30, agreements30] = await Promise.all([
                r.rows<EventRow>("event_log", "event_log", { select: "type,timestamp,payload", type: "in.(assistant_chat,lead.revealed,retention_deleted)", timestamp: `gte.${from30}` }, { order: "timestamp.desc", limit: 5000 }),
                r.rows<UsageRow>("llm_usage", "llm_usage", { select: "created_at,operation,model,prompt_tokens,completion_tokens,ok", created_at: `gte.${from30}` }, { order: "created_at.desc", limit: 10000 }),
                r.rows<{ accepted_at: string }>("user_agreement_acceptance", "user_agreement_acceptance", { select: "accepted_at", accepted_at: `gte.${from30}` }, { order: "accepted_at.desc" }),
            ]);
            data = computePrivacy({ now, events30, usage30, agreements30, env });
            break;
        }
        case "today": {
            const test = await loadTestKeys(r);
            const [cockpit, supply, demand, system, leads7] = await Promise.all([
                cockpitOf(), loadSupply(r, now, test), loadDemand(r, now, test), loadSystem(r, now, env, deps.readiness, deps.correlationId), loadLeadsCount(r, now, 7, test),
            ]);
            const finance = await loadFinance(r, now, env, cockpit, test);
            data = computeToday({ now, cockpit, finance, supply, demand, system, leads7 });
            break;
        }
    }
    return { meta: r.meta(), data };
}

// ── Audit ────────────────────────────────────────────────────────────────────

export interface AuditQuery { q?: string; before?: string; from?: string; to?: string; limit?: number }

/**
 * PostgREST-Filter fürs Audit: immer ohne Shadow-Marker, optional Suchbegriff
 * (nur Buchstaben, Ziffern, Punkt, Unterstrich, Bindestrich) und Zeitfenster.
 * Alles in einem `and=(…)`, Zeitstempel in Anführungszeichen (Punkt und
 * Doppelpunkt sind dort reserviert).
 */
export function auditFilters(qr: AuditQuery): Record<string, string> {
    const conds = ["type.not.like.*_shadow"];
    const q = (qr.q ?? "").trim().replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40);
    if (q) conds.push(`type.ilike.*${q}*`);
    const at = (v?: string) => (v && !Number.isNaN(Date.parse(v)) ? `"${new Date(v).toISOString()}"` : null);
    if (at(qr.from)) conds.push(`timestamp.gte.${at(qr.from)}`);
    if (at(qr.to)) conds.push(`timestamp.lt.${at(qr.to)}`);
    if (at(qr.before)) conds.push(`timestamp.lt.${at(qr.before)}`);
    return { select: "id,type,timestamp,payload", and: `(${conds.join(",")})` };
}

export async function loadAudit(qr: AuditQuery, select: Sel = (t, f, o) => supabaseApi.selectWhere(t, f, o)) {
    const limit = Math.min(Math.max(qr.limit ?? 50, 1), 200);
    const rows = (await select("event_log", auditFilters(qr), { order: "timestamp.desc", limit: limit + 1 })) as Array<EventRow & { id?: string }>;
    const page = rows.slice(0, limit);
    return {
        events: page.map((e) => ({
            id: e.id ?? null,
            ...feedEvent(e),
            // Nur die Kennung, nie der Rest des Payloads (Positivliste in feedEvent).
            correlation_id: typeof e.payload?.correlationId === "string" ? e.payload.correlationId.slice(0, 64) : null,
        })),
        nextBefore: rows.length > limit ? (page.at(-1)?.timestamp ?? null) : null,
    };
}

// ── Ausgaben erfassen ────────────────────────────────────────────────────────

export function validateCost(body: unknown): { ok: true; row: Omit<CostRow, "id" | "created_at"> } | { ok: false; field: string } {
    const b = (body ?? {}) as Record<string, unknown>;
    const date = typeof b.booked_on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.booked_on) && !Number.isNaN(Date.parse(b.booked_on)) ? b.booked_on : null;
    if (!date) return { ok: false, field: "booked_on" };
    if (!COST_CATEGORIES.includes(b.category as CostCategory)) return { ok: false, field: "category" };
    const vendor = typeof b.vendor === "string" ? b.vendor.trim() : "";
    if (!vendor || vendor.length > 120) return { ok: false, field: "vendor" };
    const note = b.note == null || b.note === "" ? null : typeof b.note === "string" && b.note.length <= 500 ? b.note.trim() : undefined;
    if (note === undefined) return { ok: false, field: "note" };
    const cents = typeof b.amount_cents === "number" && Number.isInteger(b.amount_cents) && b.amount_cents > 0 && b.amount_cents < 100_000_000 ? b.amount_cents : null;
    if (cents === null) return { ok: false, field: "amount_cents" };
    const currency = b.currency == null ? "EUR" : typeof b.currency === "string" && /^[A-Za-z]{3}$/.test(b.currency) ? b.currency.toUpperCase() : null;
    if (!currency) return { ok: false, field: "currency" };
    const recurrence = b.recurrence == null ? "once" : ["once", "monthly", "yearly"].includes(b.recurrence as string) ? (b.recurrence as Recurrence) : null;
    if (!recurrence) return { ok: false, field: "recurrence" };
    return { ok: true, row: { booked_on: date, category: b.category as CostCategory, vendor, note, amount_cents: cents, currency, recurrence } };
}
