import { requestedServices, providerFit, relevanceOf, namedCountries, uncheckedAttributes, isConfirmedMatch, isFullMatch, detailCheck, missesDecisiveDetail, missedDetailCodes, type ProviderExtras } from './serviceMatch.js';
import { DETAIL_SPECS, detailSpecsFor } from './serviceDetails.js';
import { takeoverState, type TakeoverState } from './takeover.js';
import { searchCoverage, priceRangeOf, timelineRangeOf } from './searchCoverage.js';
import { buildSharedSnapshot, providerSharedView, sharedPreview } from './sharedSnapshot.js';
import { findSameSession } from './sessionReuse.js';
import { logAccessDenied } from './accessDenied.js';
import { createServer, IncomingMessage, ServerResponse } from "http";
import * as crypto from "node:crypto";
import { Orchestrator } from "@complihub/task-orchestrator";
import { createDefaultRegistry } from "@complihub/agent-registry";
import { DefaultPolicyEngine } from "@complihub/policy-engine";
import { createTaskContext, ComplianceCheckRequest, type TaskContext, normalizeCorrelationId, structuredLog, type AnalyticsEvent } from "@complihub360/types";
import { assessmentOf, vatChecksFor, vatRouteAsksFor, genericVatRowOpenByDirectImport, VAT_BASIS_BEYOND_DESTINATION, type EnrichedSubdomain } from "@complihub/compliance-engine";

import { nylasConfigured, fetchBusy, createEvent, cancelEvent, updateEventTime, calendarRefFor, subtractBusy } from './nylas.js';
import { supabaseApi } from "./supabase.js";
import { checkSupabaseJwt } from "./supabaseJwt.js";
import { schemaStatus, startSchemaCheck } from "./schemaCheck.js";
import { dependencyReport, startDependencyMonitor } from "./dependencyCheck.js";
import { sendEmailChangeMail, sendRescheduleMail, sendCancellationMail, sendBookingMail, sendBookingUserMail, type BookingUserMailKind, type CancellationFee } from "./mailer.js";
import { handleAssistantChat, handleAssistantCheckout, handleAssistantVerify } from "./assistant.js";
import { handleDomain } from "./domain.js";
import { handleAuthAdopt } from "./adoption.js";
import { handleDashboard, focusDomainsFor } from "./dashboard.js";
import { riskRowPlan, riskRows, onAnswersBasis } from "./riskRows.js";
import { checkMarketRequest, mergeMarketRequest } from "./marketRequests.js";
import { handleContact, resendSender, contactRateLimited } from "./contact.js";
import { signinLocaleLimited } from "./signinLocale.js";
import { handleServiceCatalog, visibleServiceName } from "./serviceCatalog.js";
import { handleProviderInvites, applicationRowOf, supabaseUserCreator, INVITE_PUBLIC_ROUTES } from "./providerInvites.js";
import { hostedAuthConfigured, signState, verifyState, authUrl, exchangeCode, revokeGrant, settingsUrl } from "./nylasAuth.js";
import { notify, notifyProviderMembers, handleNotificationsList, handleNotificationsRead } from "./notifications.js";
import { handleBillingRun, handleBillingPreview, syncOpenInvoices, loadPricingConfig, getActiveSubscription, getDiscountCounter, cycleStartFor, quoteLeadFee, resolveLedgerStatus } from "./billing.js";
import { SHARED_FIELDS_V1, currentAcknowledgement, deriveOpportunity, priceSnapshotFrom, chargeLeadFee, recordPaymentFailure, recordPaymentUnresolved, reverseOrphanCharge, lookupRequest, recheckPaymentMethod, syncBillingReadiness, type ChargeOutcome } from "./leadCharge.js";
import { loadAttendancePolicy, findRecentLead, rebookDeadline } from "./attendance.js";
import { handleProviderAttendance, handleAdminDispute, recordProviderNoShow, openDispute, rebookWithoutFee, rescheduleAllowed, attendanceFields } from "./attendanceRoutes.js";
import { handleProviderPerformance, handleProviderOverview, handleEnforcementAppeal, handleAdminEnforcement } from "./performanceRoutes.js";
import { authenticateApiClient, clientRateLimiter, setRateLimitHeaders, logApiRequest, handleExtRoutes, handleProviderApiAccess, handleAdminApiAccess } from "./apiRoutes.js";
import { looksLikeApiKey } from "./apiClients.js";
import { loadPerformancePolicy, qualityFactor, availabilitySlots, bookingOpen, validateAvailabilityHours, validTimezone, incidentsInWindow } from "./performance.js";
import { sessionPage } from "./sessionPage.js";
import { asMailLanguage, providerLocale } from "./mailLocale.js";
import { ensureStripeCustomer, isStripeConfigured, stripeRequest, getCustomerBilling, StripeError } from "./stripe.js";
import { checkVatId } from "./vies.js";
import { startSlaWatchers, runWatcherTick, issueReminder } from "./watchers.js";
import { buildCockpit } from "./cockpit.js";
import { recordDependencyCheck } from "./opsLog.js";
import { AREAS, buildArea, loadAudit, validateCost, type AreaName } from "./adminAreas.js";
import { ownProviderRouteKey, canAccessProvider, handleMeProvider, handleAdminLinkMember } from "./providerAuth.js";
import { handleProviderApplication } from "./providerApplication.js";
import { betaAgreementState, handleAgreementsRoute } from "./agreements.js";
import { handleSavedProvidersRoute } from "./savedProviders.js";
import { handleSubscriptionGet, handleSubscriptionSelect, handleSubscriptionSchedule, handleAdminSubscription } from "./subscriptions.js";
import { handleProviderReview } from "./providerReview.js";
import { bookingAffected, pausedAreasByProvider, requestOf } from "./changeImpact.js";
import { plannedPrices } from "./changeSchedule.js";
import { readActiveSince } from "./activeSince.js";
import { redactText } from "@complihub360/redaction";
import { revealAfterAudit } from './disclosure.js';
import { computeAdminStats, disclosureSince, windowStart, type BookingRow, type EventRow, type EvidenceRow } from './adminStats.js';
import {

    loadVisibility, maskIdentity, publicTitle, rankBasis, requiredFor, scanFields, serializeProvider, verificationDepth,
    type IdentityContext, type RegisterRow,
} from "./anonymity.js";

// P0 #1: shared magic-link verification — SHA-256 hash lookup, engagement +
// action match, expiry, single-use (burned before the state mutation).
async function verifyAndBurnMagicToken(engagementId: string, action: 'confirm' | 'reply' | 'decline', rawToken: string): Promise<boolean> {
    if (!rawToken || typeof rawToken !== 'string') return false;
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const rows = (await supabaseApi.select('magic_link_tokens', { token_hash: tokenHash, engagement_id: engagementId, action }, { limit: 1 })) as
        Array<{ id: string; expires_at: string; used_at: string | null }>;
    const row = rows[0];
    if (!row || row.used_at !== null || new Date(row.expires_at).getTime() < Date.now()) return false;
    await supabaseApi.update('magic_link_tokens', { id: row.id }, { used_at: new Date().toISOString() });
    return true;
}

// Security Hardening: Rate limiting state
const ipRateLimits = new Map<string, { count: number; resetAt: number }>();

// Per env ueberschreibbar, damit die In-Process-Tests (alle von 127.0.0.1)
// nicht ab dem hundertsten Request an ihrem eigenen Limit scheitern.
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX) || 100;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;

// Start Background Critical Flow Monitor
// startCriticalFlowMonitor(eventStore, alertStore); // Disabled for now as stores are in DB

// 1. Setup Dependencies
const registry = createDefaultRegistry();
// Create an empty policy store; DefaultPolicyEngine will DENY everything if strict, 
// wait, we need a policy for "default-tenant" or otherwise DefaultPolicyEngine returns "No policy configured"
const policyStore = new Map();
policyStore.set("default-tenant", {
    // allow all agents & capabilities by not restricting them,
    // compliance rule will trigger if high severity & public context
});

const policyEngine = new DefaultPolicyEngine(policyStore);
const orchestrator = new Orchestrator(registry, {}, policyEngine);

// Register the agent executable

// ─── Anonymes Matching (Phase 3, ADR-0004) ───────────────────────────────────
//
// Alles, was ein Nutzer ueber einen Anbieter sieht, laeuft ab hier ueber
// `public_ref` (opak, zufaellig) statt `provider_key` (aus dem Firmennamen).
// Die alten Pfade /provider/:key/(detail|slots|reviews|website) antworten
// 404: sie liegen ausserhalb des Ownership-Guards und waeren sonst ein
// Rueckkanal vom Ref zum Namen.

const PUBLIC_REF_RX = /^[0-9a-f]{12}$/;

async function resolveRef(ref: string): Promise<any | null> {
    if (!PUBLIC_REF_RX.test(ref)) return null;
    const rows = (await supabaseApi.select('providers', { public_ref: ref }, { limit: 1 })) as any[];
    return rows[0] ?? null;
}

/** public_ref zu einem Schluessel — fuer Nachrichten an Nutzer, die nur den Ref kennen duerfen. */
async function refOf(providerKey: string | null | undefined): Promise<string | undefined> {
    if (!providerKey) return undefined;
    const rows = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as any[];
    return rows[0]?.public_ref ?? undefined;
}

const visibilityRegister = () => loadVisibility(
    async () => (await supabaseApi.select('provider_field_visibility', {}, { limit: 500 })) as RegisterRow[],
);

/** Pausiert der Anbieter neue Anfragen (Schalter in der Kopfzeile oder in den Einstellungen)? */
function isPaused(p: { availability?: string | null } | null | undefined): boolean {
    return p?.availability === 'ooo';
}

/** Ist der Anbieter matchbar (mindestens eine Zeile in der View)? Sichtbarkeit entscheidet die UND-Kette, nie partner_status. */
async function matchableRows(providerKey: string, testMode = false): Promise<any[]> {
    const rows = (await supabaseApi.select('matchable_provider_services', { provider_key: providerKey }, { limit: 500 })) as any[];
    if (rows.length || !testMode) return rows;
    // Buchung im Testkonto (Entscheidung Aktamir 22.12.2026): Ein
    // gekennzeichnetes Testkonto in einem Test-Build (MATCH_TEST_MODE=1) darf
    // die fiktiven Profile, die es im Matching sieht, auch oeffnen und buchen.
    // Die Test-View fuehrt nur Anbieter mit `is_test`; Gast und normales Konto
    // kommen hier nie an (testMode ist dort false).
    return (await supabaseApi.select('matchable_test_provider_services', { provider_key: providerKey }, { limit: 500 })) as any[];
}

/** Fiktives Testprofil? Dann nie eine echte Belastung (Testmodus der Buchung). */
function isTestProvider(p: { is_test?: boolean | null } | null | undefined): boolean {
    return p?.is_test === true;
}

const identityCtx = (p: any): IdentityContext => ({ providerName: p?.name ?? null, website: p?.website_url ?? null });

/** Der angefragte Anbieter, wie ihn das UNTERNEHMEN vor der Buchung sehen
 *  darf (Checklist v1.0 "Browser payload", ADR-0004): opaker public_ref,
 *  freigegebene Bereiche, Region maskiert — nie der provider_key, der den
 *  Namen traegt (`schmidt-partner`). Dasselbe Muster wie GET /bookings. */
type AnonProviderView = { provider_ref: string | null; provider_descriptor: string; provider_area_codes: string[]; provider_region: string | null };
async function anonProviderViews(keys: string[]): Promise<Map<string, AnonProviderView>> {
    const out = new Map<string, AnonProviderView>();
    const unique = [...new Set(keys.filter(Boolean))];
    if (!unique.length) return out;
    const perKey = await Promise.all(unique.map(async (k) => {
        const p = ((await supabaseApi.select('providers', { provider_key: k }, { limit: 1 })) as any[])[0];
        const areas = [...new Set((await matchableRows(k, isTestProvider(p))).map((r: any) => r.area_code as string).filter(Boolean))].sort();
        return { k, p, areas };
    }));
    const labels = await areaLabels([...new Set(perKey.flatMap((x) => x.areas))]);
    for (const { k, p, areas } of perKey) {
        const region = p && typeof p.region === 'string' ? maskIdentity(p.region, identityCtx(p)) : null;
        out.set(k, {
            provider_ref: p?.public_ref ?? null,
            provider_descriptor: publicTitle(0, areas.map((a) => labels.get(a) ?? a), region).descriptor,
            provider_area_codes: areas,
            provider_region: region,
        });
    }
    return out;
}

/** Eine Anfrage in der Sicht des Unternehmens: ohne provider_key, mit der
 *  anonymen Anbieter-Sicht. Unbekannter Anbieter: alles leer, nie der Schluessel. */
function engagementForUser(row: Record<string, unknown>, views: Map<string, AnonProviderView>): Record<string, unknown> {
    const { provider_key: key, ...rest } = row;
    const view = typeof key === 'string' ? views.get(key) : undefined;
    return { ...rest, ...(view ?? { provider_ref: null, provider_descriptor: '', provider_area_codes: [], provider_region: null }) };
}

/** Freitexte eines Dossiers maskiert — das Netz beim Lesen; Schreiben wird
 *  blockiert. Laeuft durch verschachtelte Strukturen (services als
 *  [{title, includes[]}], credentials als [{label, note}], pricing_table),
 *  damit kein Objektfeld am Netz vorbeikommt. */
function deepMask(v: unknown, ctx: IdentityContext): unknown {
    if (typeof v === 'string') return maskIdentity(v, ctx);
    if (Array.isArray(v)) return v.map((x) => deepMask(x, ctx));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, deepMask(x, ctx)]));
    return v ?? null;
}
/** A1 (Schritt 4): das Dossier, wie der Anbieter es freigegeben hat — nur
 *  fuer jemanden, der bei ihm gebucht hat (identity_revealed). */
function openDossier(p: any) {
    return {
        services: p.services ?? null,
        credentials: p.credentials ?? null,
        excluded_services: p.excluded_services ?? null,
        work_mode: p.work_mode ?? null,
        region: p.region ?? null,
        pricing_table: p.pricing_table ?? null,
    };
}

function maskDossier(p: any) {
    const ctx = identityCtx(p);
    return {
        services: deepMask(p.services, ctx),
        credentials: deepMask(p.credentials, ctx),
        excluded_services: deepMask(p.excluded_services, ctx),
        work_mode: deepMask(p.work_mode, ctx),
        region: deepMask(p.region, ctx),
        pricing_table: deepMask(p.pricing_table, ctx),
    };
}

/** Freigegebene Bereichs- und Leistungsnamen eines Anbieters aus der View. */
function approvedNamesOf(rows: any[], serviceLabels?: ReadonlyMap<string, string>): { areas: string[]; services: string[] } {
    const areas = new Set<string>(); const services = new Set<string>();
    for (const r of rows) {
        if (r.area_code) areas.add(r.area_code);
        const name = visibleServiceName(r, serviceLabels);
        if (name) services.add(name);
    }
    return { areas: [...areas], services: [...services].sort() };
}

/** Bezeichnung je Leistungscode aus der Taxonomie — fuer Zeilen, deren Name
 *  nur den Code wiederholt (visibleServiceName). */
async function serviceLabelMap(): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const cats = (await supabaseApi.select('service_categories', {}, { limit: 500 })) as any[];
    for (const c of cats) if (c.parent_code != null && c.code && c.label_en) out.set(c.code, c.label_en);
    return out;
}

/** Bereichsname aus der Taxonomie; faellt auf den Code zurueck. */
async function areaLabels(codes: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    if (!codes.length) return out;
    const cats = (await supabaseApi.select('service_categories', {}, { limit: 500 })) as any[];
    for (const c of cats) if (c.parent_code == null && c.code) out.set(c.code, c.label_en ?? c.code);
    for (const code of codes) if (!out.has(code)) out.set(code, code);
    return out;
}

/** Pflichtnachweise und Verifikationstiefe aus View-Zeilen und Nachweisen. */
function depthFor(viewRows: any[], evidence: any[]) {
    const services = [...new Map(viewRows.map((r) => [r.service_id, { id: r.service_id, service_code: r.service_code, status: 'approved' }])).values()];
    const coverage = viewRows.map((r) => ({ service_id: r.service_id, country_code: r.country_code, status: 'approved' }));
    const required = requiredFor(services, coverage);
    const usable = evidence.filter((e) => e.source === 'registry_check' || e.upload_confirmed);
    return { required, usable, depth: verificationDepth(required, usable) };
}

/** Die 422-Antwort, wenn ein Freitext Identitaet traegt — nennt Feld, Typ und Fundstelle. */
function identityRejection(res: ServerResponse, correlationId: string, findings: Array<{ field: string; type: string; match: string; index: number }>) {
    res.writeHead(422, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
        errorCode: 'IDENTITY_IN_TEXT',
        message: 'Please keep these texts free of names, domains and registration numbers — they stay anonymous until booking.',
        findings, correlationId,
    }));
}

import { complianceCheckAgent } from "@complihub/agent-core";
import type { AgentId } from "@complihub/agent-core";

// Gebuehrenstatus fuer die Absage-Mail an den Anbieter (Fachpruefung 64007f4b,
// 24.12.2026). Dieselbe Quelle wie die Buchungsanzeige: Ledger-Zeile plus
// juengstes Zahlungsereignis. Im Zweifel 'unknown' — dann behauptet die Mail
// keine Belastung.
async function cancellationFeeState(b: { lead_ledger_id?: string | null }, provider: { is_test?: boolean | null } | undefined): Promise<CancellationFee> {
    if (isTestProvider(provider)) return 'test';
    if (!b.lead_ledger_id) return 'unknown';
    try {
        const rows = (await supabaseApi.select('provider_lead_ledger', { id: b.lead_ledger_id }, { limit: 1 })) as Array<{ payment_status?: string | null; final_fee_cents?: number | null }>;
        const l = rows[0];
        if (!l) return 'unknown';
        const events = (await supabaseApi.select('provider_lead_ledger_payment_events', { ledger_id: b.lead_ledger_id }, { order: 'created_at.asc', limit: 20 })) as Array<{ status: string; created_at?: string }>;
        const status = events.length ? resolveLedgerStatus(l, events) : (l.payment_status ?? null);
        if (status === 'captured' && (l.final_fee_cents ?? 0) > 0) return 'charged';
        if (status === 'n/a' || (status === 'captured' && (l.final_fee_cents ?? 0) === 0)) return 'none';
        return 'unknown';
    } catch { return 'unknown'; }
}

// Bestaetigung an den Nutzer (Fachpruefung 23.12.2026). Adresse und Sprache
// aus `users`, Zeitzone aus dem Header des Browsers. Nie fatal fuer die Route.
async function mailBookingUser(p: { userId: string | null | undefined; kind: BookingUserMailKind; bookingId: string; providerKey: string; slotIso: string; fromIso?: string | null; timeZone?: unknown; companyName?: string | null; correlationId?: string }): Promise<void> {
    if (!p.userId) return;
    const users = (await supabaseApi.select('users', { id: p.userId }, { limit: 1 })) as Array<{ email?: string | null; language?: string | null }>;
    const provs = (await supabaseApi.select('providers', { provider_key: p.providerKey }, { limit: 1 })) as Array<{ name?: string | null; is_test?: boolean | null }>;
    await sendBookingUserMail({
        to: users[0]?.email || null, kind: p.kind, bookingId: p.bookingId, providerKey: p.providerKey,
        providerName: provs[0]?.name ?? null, slotIso: p.slotIso, fromIso: p.fromIso ?? null,
        locale: users[0]?.language ?? null, timeZone: typeof p.timeZone === 'string' ? p.timeZone : null,
        isTest: !!provs[0]?.is_test, companyName: p.companyName ?? null, correlationId: p.correlationId,
    });
}


orchestrator.registerExecutable({
    id: "compliance-check-agent" as AgentId,
    execute: async (context: TaskContext) => {
        // Bridge the input/output manually
        const input = { title: "Compliance Check", payload: context.payload as Record<string, unknown> };
        const res = await complianceCheckAgent.run(input, { correlationId: context.correlationId });
        if (res.status === "failed") {
            return { ok: false, durationMs: 0, agentId: "compliance-check-agent" as AgentId, error: { name: "AgentRunError", message: res.error?.message || "unknown" } };
        }
        return { ok: true, durationMs: 0, agentId: "compliance-check-agent" as AgentId, data: res.data };
    }
});

// 2. HTTP Server
const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    // 2.a Strict Security Headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

    // 2.b Strict CORS
    const origin = req.headers.origin || '';
    const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map(o => o.trim());

    // We only set Allow-Origin if it matches the configured allowed list, or in dev/fallback mode
    if (allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
    } else if (process.env.NODE_ENV !== 'production') {
        res.setHeader('Access-Control-Allow-Origin', '*');
    }

    res.setHeader('Access-Control-Allow-Methods', 'OPTIONS, GET, POST, PATCH, PUT, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-correlation-id, Authorization, x-api-key, x-client-timezone');
    // Ohne Expose bleibt der Antwort-Header fuer den Browser unsichtbar, sobald
    // UI und API auf verschiedenen Origins liegen (Staging).
    res.setHeader('Access-Control-Expose-Headers', 'x-correlation-id');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    const correlationId = normalizeCorrelationId(req.headers['x-correlation-id']);

    // Phase 7 (ADR-0010): ein Enterprise-API-Client weist sich mit
    // `Authorization: Bearer chk_live_…` aus. Er bekommt ausschliesslich
    // /api/v1/ext/*, ein eigenes Limit je Client und eine Protokollzeile je
    // Aufruf — und laeuft NICHT in die JWT-Kette unten: ein API-Schluessel ist
    // kein Login und kein Server-Key.
    const bearer = typeof req.headers['authorization'] === 'string' && req.headers['authorization'].startsWith('Bearer ')
        ? req.headers['authorization'].substring(7) : '';
    if (looksLikeApiKey(bearer)) {
        const startedAt = Date.now();
        const clientIp = typeof req.headers['x-forwarded-for'] === 'string'
            ? (req.headers['x-forwarded-for'] as string).split(',')[0].trim() : (req.socket.remoteAddress || 'unknown');
        res.setHeader('x-correlation-id', correlationId);
        let auth;
        try { auth = await authenticateApiClient(bearer); } catch {
            structuredLog('error', 'API client auth failed', { correlationId, errorCode: 'ERR_API_AUTH', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'API authentication failed', correlationId }));
            return;
        }
        if (!auth.ok) {
            res.writeHead(auth.status, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: auth.code, message: auth.message, correlationId }));
            return;
        }
        const apiClient = auth.client;
        res.on('finish', () => { void logApiRequest({ client: apiClient, method: req.method || '', url: req.url || '', status: res.statusCode, durationMs: Date.now() - startedAt, correlationId, ip: clientIp }); });
        if (!(req.url || '').startsWith('/api/v1/ext/')) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'API_ROUTE_FORBIDDEN', message: 'API keys may only call /api/v1/ext/* routes', correlationId }));
            return;
        }
        const rl = clientRateLimiter.check(apiClient.id, apiClient.rate_limit_per_minute);
        setRateLimitHeaders(res, rl);
        if (!rl.allowed) {
            res.writeHead(429, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests for this API client', retry_after_seconds: rl.retryAfterSec, correlationId }));
            return;
        }
        await handleExtRoutes(req, res, correlationId, apiClient);
        return;
    }

    // Caller identity from a valid Supabase JWT (phase ③ subscription gate).
    let authUserId: string | null = null;
    let authEmail: string | null = null;
    // Firma aus dem Profil (user_metadata.company_name) — die Quelle, die der
    // Pruefdialog zeigt und die Buchung festhaelt (Schritt 4, B1).
    let authCompany: string | null = null;
    // True only for the server-to-server API key — gates admin-only routes.
    let authViaApiKey = false;
    // True when the verified JWT carries the app-level admin role in
    // app_metadata. NUR app_metadata: user_metadata schreibt der Nutzer selbst
    // (supabase.auth.updateUser), eine Rolle von dort waere selbst verliehen.
    let authIsAdmin = false;
    // Gekennzeichnetes Testkonto (app_metadata.test_account, nur mit dem
    // Service-Schluessel setzbar). Wirkt allein in einem Test-Build, siehe
    // MATCH_TEST_MODE in der Suche.
    let authIsTestAccount = false;

    // Public routes (audit P1 #4): guest-usable by DESIGN — the funnel runs
    // pre-registration (spec v2 §3: wizard → risk map before the gate), and
    // the provider routes carry their own single-use token / intake secret as
    // the credential. Everything else requires a user JWT or the server key;
    // the frontend bundle no longer ships a shared x-api-key. A JWT that IS
    // sent on a public route is still verified and attaches identity.
    const PUBLIC_ROUTES: Array<[string, RegExp]> = [
        ['POST', /^\/api\/v1\/search$/],                   // guest risk map
        ['POST', /^\/api\/v1\/session$/],                  // guest wizard-session save (guest_key)
        ['POST', /^\/api\/v1\/market-requests$/],          // „Request This Market“ (guest_key or JWT)
        ['POST', /^\/api\/v1\/contact$/],
        ['GET', /^\/api\/v1\/nylas\/callback(\?|$)/],      // Nylas Hosted Auth: der signierte state ist das Credential                  // Kontaktseite + Partner-Bewerbung (eigenes Limit)
        ['GET', /^\/api\/v1\/acknowledgement(\?|$)/],       // booking acknowledgement text (public legal copy)
        ['GET', /^\/api\/v1\/agreements\/[a-z-]+(\?|$)/],  // Beta-Vereinbarung / AGB: Text ist oeffentlich
        ['GET', /^\/api\/v1\/sessions(\?|$)/],             // guest session list (guest_key = bearer)
        ['POST', /^\/api\/v1\/provider\/intake$/],         // intake token checked in-handler
        ['GET', /^\/api\/v1\/provider\/magic\//],          // single-use token IS the credential
        ['POST', /^\/api\/v1\/provider\/confirm$/],
        ['POST', /^\/api\/v1\/provider\/confirm-email$/],
        ...INVITE_PUBLIC_ROUTES,                           // Einladung: der Link ist der Ausweis
    ];
    const isPublicRoute = PUBLIC_ROUTES.some(([m, rx]) => req.method === m && rx.test(req.url || ''));

    // 2.c Native Supabase JWT Authentication (Skip for /health and /ready)
    if (req.url !== '/health' && req.url !== '/ready') {
        let isAuthenticated = false;
        const authHeader = req.headers['authorization'];
        const devKey = req.headers['x-api-key'];

        // 1. Verify the Supabase access token (HS256 secret or ES256 signing
        //    key via JWKS — supabaseJwt.ts): signature there, exp/nbf/role here.
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.substring(7);
            const check = await checkSupabaseJwt(token);
            const payload = check.payload;
            // Bis 20.10.2026 lehnte das Tor still ab: Beta-Login, sofortiger
            // Logout, kein Wort im Log. Jetzt steht der Grund da — ohne Token.
            let rejected: string | null = check.reason;
            if (payload) {
                const nowSec = Math.floor(Date.now() / 1000);
                const notExpired = typeof payload.exp !== 'number' || payload.exp > nowSec;
                const active = typeof payload.nbf !== 'number' || payload.nbf <= nowSec;
                const role = typeof payload.role === 'string' ? payload.role : '';
                // Reject the public anon key (role 'anon'): it ships to browsers and is
                // NOT a per-user credential. Only real, unexpired user/service tokens pass.
                if (notExpired && active && role && role !== 'anon') {
                    isAuthenticated = true;
                    if (typeof payload.sub === 'string') authUserId = payload.sub;
                    if (typeof payload.email === 'string') authEmail = payload.email;
                    if (payload.user_metadata && typeof payload.user_metadata.company_name === 'string') authCompany = payload.user_metadata.company_name;
                    // Die Rolle steht in app_metadata.role und nur dort. Bis
                    // 2026-11-28 galt user_metadata.role als Rueckfall — damit
                    // konnte sich jedes angemeldete Konto selbst zum Admin
                    // machen. user_metadata ist Profil, keine Berechtigung.
                    const appRole = payload.app_metadata && typeof payload.app_metadata.role === 'string' ? payload.app_metadata.role : undefined;
                    if (appRole === 'admin') authIsAdmin = true;
                    if (payload.app_metadata && payload.app_metadata.test_account === true) authIsTestAccount = true;
                } else {
                    rejected = !notExpired ? 'expired' : !active ? 'not_yet_valid' : 'role';
                }
            }
            if (rejected) {
                structuredLog("warn", "Bearer token rejected", {
                    correlationId, errorCode: "ERR_JWT_REJECTED", severity: "warn", route: (req.url || '').split('?')[0],
                    reason: rejected, alg: check.alg, kid: check.kid, knownKeys: check.knownKeys,
                });
            }
        }

        // 2. Fallback to API_KEY if JWT not provided or invalid (for server-to-server internal admin)
        const expectedApiKey = process.env.API_KEY;
        if (!isAuthenticated && expectedApiKey && devKey === expectedApiKey) {
            isAuthenticated = true;
            authViaApiKey = true;
        }

        if (!isAuthenticated && !isPublicRoute) {
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                errorCode: 'UNAUTHORIZED',
                message: 'Missing or invalid Supabase JWT or API Key',
                correlationId
            }));
            return;
        }
    }

    // 2.d Security Hardening: Production Rate Limiting
    const forwardedFor = req.headers['x-forwarded-for'];
    const ip = typeof forwardedFor === 'string' ? forwardedFor.split(',')[0].trim() : (req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const limitStats = ipRateLimits.get(ip) || { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };

    if (now > limitStats.resetAt) {
        limitStats.count = 0;
        limitStats.resetAt = now + RATE_LIMIT_WINDOW_MS;
    }

    limitStats.count++;
    ipRateLimits.set(ip, limitStats);

    if (limitStats.count > RATE_LIMIT_MAX) {
        res.setHeader('x-correlation-id', correlationId);
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            errorCode: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many requests',
            correlationId
        }));
        return;
    }

    if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        // schema: ob die Datenbank alle Migrationen des Repos hat (schemaCheck.ts).
        // ok bleibt die Lebensanzeige; deploy-beta.yml prueft schema getrennt.
        const sc = schemaStatus();
        res.end(JSON.stringify({ status: "up", ok: true, version: "0.1.0", schema: sc.state, missingMigrations: sc.missing.length }));
        return;
    }

    if (req.method === 'GET' && req.url === '/ready') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: "ready" }));
        return;
    }

    /** Schritt 4 (#8): welche Seite der Aufrufer an einer Anfrage ist —
     *  'user' (Ersteller), 'provider' (Mitglied des Anbieters), 'server'
     *  (Server-Key oder Admin) oder null (fremd). */
    /** P4: die Anfrage, wie die Anbieterseite sie sieht — ohne Identitaet des Nutzers. */
    const engagementForProvider = (eng: Record<string, unknown>): Record<string, unknown> => {
        const { user_id: _u, session_id: _s, requester_email: _e, ...rest } = eng as Record<string, unknown> & { user_id?: unknown; session_id?: unknown; requester_email?: unknown };
        void _u; void _s; void _e;
        const IDENTITY_KEYS = new Set(['company', 'company_name', 'email', 'requester_email', 'name', 'contact_name', 'phone', 'website', 'vat_id']);
        const answers = rest.structured_answers && typeof rest.structured_answers === 'object' && !Array.isArray(rest.structured_answers)
            ? Object.fromEntries(Object.entries(rest.structured_answers as Record<string, unknown>).filter(([k]) => !IDENTITY_KEYS.has(k.toLowerCase())))
            : rest.structured_answers;
        return { ...rest, structured_answers: answers };
    };
    const engagementSide = async (eng: Record<string, unknown>): Promise<'user' | 'provider' | 'server' | null> => {
        if (authViaApiKey || authIsAdmin) return 'server';
        if (authUserId && eng.user_id === authUserId) return 'user';
        if (typeof eng.provider_key === 'string' && await canAccessProvider({ userId: authUserId, isAdmin: authIsAdmin, viaApiKey: authViaApiKey }, eng.provider_key).catch(() => false)) return 'provider';
        return null;
    };

    // Ownership: Anbieter-eigene Routen nur fuer Mitglieder (providerAuth.ts).
    // Einmal hier statt in jedem Handler — eine neue Route unter dem Pfad ist
    // damit von Anfang an geschuetzt. 404 statt 403 fuer Fremde, damit die
    // Antwort nicht verraet, welche Anbieter-Schluessel es gibt.
    const ownKey = ownProviderRouteKey(req.url);
    if (ownKey) {
        let guardFailed = false;
        const allowed = await canAccessProvider(
            { userId: authUserId, isAdmin: authIsAdmin, viaApiKey: authViaApiKey }, ownKey,
        ).catch(() => { guardFailed = true; return false; });
        if (!allowed) {
            // C1 (Schritt 4): ein angemeldeter Fremder bei einem Anbieter, den es
            // gibt, ist ein Zugriffsversuch. Ein Datenbankfehler ist keiner, und
            // ein Tippfehler im Schluessel auch nicht.
            if (guardFailed) {
                structuredLog('error', 'Provider ownership check failed', { correlationId, errorCode: 'ERR_OWNERSHIP', severity: 'error', route: req.url });
            } else if (authUserId) {
                void (async () => {
                    const exists = (await supabaseApi.select('providers', { provider_key: ownKey }, { limit: 1 }).catch(() => [])) as unknown[];
                    if (exists.length) await logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'provider', target: ownKey, status: 404, correlationId });
                })();
            }
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
            return;
        }
    }

    if (req.method === 'POST' && req.url === '/api/v1/auth/signin-locale') {
        // Sprache des Anmeldelinks (Fachpruefung 64007f4b, 24.12.2026): Die
        // Anmeldeseite meldet die gewaehlte Sprache unmittelbar vor
        // signInWithOtp. Antwort ist IMMER 204, auch bei unbekannter Adresse,
        // falscher Sprache oder Limit — die Route verraet nicht, ob ein Konto
        // existiert. Geschrieben wird nur user_metadata.locale.
        res.setHeader('x-correlation-id', correlationId);
        let raw = '';
        req.on('data', (chunk: any) => { raw += chunk.toString(); if (raw.length > 1000) req.destroy(); });
        req.on('end', async () => {
            res.writeHead(204);
            res.end();
            let body: { email?: unknown; locale?: unknown } = {};
            try { body = raw ? JSON.parse(raw) : {}; } catch { return; }
            const locale = asMailLanguage(body.locale);
            const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
            if (!locale || !email || email.length > 320 || !email.includes('@')) return;
            if (signinLocaleLimited(ip, email)) return;
            try { await supabaseApi.rpc('set_signin_locale', { p_email: email, p_locale: locale }); }
            catch { structuredLog('warn', 'signin locale hint failed', { correlationId, route: req.url, severity: 'warning', errorCode: 'ERR_SIGNIN_LOCALE' }); }
        });
        return;
    }

    if (req.method === 'PUT' && req.url === '/api/v1/me/language') {
        // Sprache der Benachrichtigungen (Fachpruefung 22.12.2026): die App
        // meldet die gewaehlte Sprache nach der Anmeldung und bei jedem
        // Wechsel. Gespeichert am Konto, nie aus dem Land abgeleitet.
        res.setHeader('x-correlation-id', correlationId);
        if (!authUserId) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'UNAUTHORIZED', message: 'Login required', correlationId }));
            return;
        }
        let raw = '';
        req.on('data', (chunk: any) => { raw += chunk.toString(); if (raw.length > 1000) req.destroy(); });
        req.on('end', async () => {
            let body: { language?: unknown } = {};
            try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
            const language = asMailLanguage(body.language);
            if (!language) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'language must be one of en, de, es, tr', correlationId }));
                return;
            }
            try {
                const existing = (await supabaseApi.select('users', { id: authUserId }, { limit: 1 })) as any[];
                if (existing.length) {
                    if (existing[0].language !== language) await supabaseApi.update('users', { id: authUserId }, { language });
                } else {
                    await supabaseApi.insert('users', { id: authUserId, email: authEmail ?? '', role: 'registered', language })
                        .catch(() => supabaseApi.update('users', { id: authUserId }, { language }));
                }
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, language, correlationId }));
            } catch {
                structuredLog('error', 'Account language update failed', { correlationId, errorCode: 'ERR_LANGUAGE', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Language could not be saved', correlationId }));
            }
        });
        return;
    }

    if (req.method === 'GET' && req.url === '/api/v1/me/provider') {
        await handleMeProvider(res, correlationId, authUserId);
        return;
    }

    // Beta-Vereinbarung: Text (oeffentlich), Stand und Annahme des Nutzers.
    if (/^\/api\/v1\/(agreements\/|me\/agreements)/.test(req.url || '')) {
        if (await handleAgreementsRoute(req, res, { correlationId, authUserId })) return;
    }

    // Gemerkte Anbieter (Handover 1.0 §5 "Add to Selection"): anonym, nicht
    // abrechnend, der Anbieter erfaehrt nichts davon.
    if (/^\/api\/v1\/me\/saved-providers(\/|$|\?)/.test(req.url || '')) {
        if (await handleSavedProvidersRoute(req, res, { correlationId, authUserId }, { matchableRows, areaLabels })) return;
    }

    const linkMatch = /^\/api\/v1\/admin\/provider\/([a-z0-9-]+)\/member$/.exec(req.url || '');
    if (req.method === 'POST' && linkMatch) {
        await handleAdminLinkMember(req, res, correlationId,
            { userId: authUserId, isAdmin: authIsAdmin, viaApiKey: authViaApiKey }, linkMatch[1]);
        return;
    }

    // Phase 2 — Onboarding (Anbieterseite, hinter dem Guard oben) und
    // Review-Arbeitsplatz (Admin). Beide Module sagen selbst, ob die URL
    // ihnen gehoert; sonst laeuft die Kette unten weiter.
    const caller = { userId: authUserId, isAdmin: authIsAdmin, viaApiKey: authViaApiKey };
    const forwardedIp = typeof req.headers['x-forwarded-for'] === 'string'
        ? (req.headers['x-forwarded-for'] as string).split(',')[0].trim() : (req.socket.remoteAddress || 'unknown');
    if (await handleProviderApplication(req, res, correlationId, caller, forwardedIp)) return;
    // Leistungskatalog fuer die Auswahl im Dossier (serviceCatalog.ts).
    if (await handleServiceCatalog(req, res, correlationId, supabaseApi)) return;
    // Bewerbung sichten, einladen, einloesen (providerInvites.ts).
    if (/^\/api\/v1\/(?:admin\/provider-applications|provider-invite)(?:[/?]|$)/.test(req.url || '')) {
        if (await handleProviderInvites(req, res, correlationId, caller, {
            db: supabaseApi,
            send: resendSender(process.env.RESEND_API_KEY),
            mailFrom: process.env.MAIL_FROM || 'CompliHub360 <onboarding@resend.dev>',
            inbox: process.env.CONTACT_INBOX?.trim() || null,
            appUrl: process.env.PUBLIC_APP_URL || 'https://staging.complihub360.com',
            createUser: supabaseUserCreator(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY),
            now: () => new Date(),
        }, forwardedIp)) return;
    }
    // Phase 7 (ADR-0010): Enterprise-API — Antrag und Schluessel des Anbieters
    // (hinter dem Ownership-Guard), Entscheidung des Teams (Admin-Gate).
    {
        const own = /^\/api\/v1\/provider\/([a-z0-9-]+)\/api-access(?:\/key|\/log)?$/.exec((req.url || '').split('?')[0]);
        if (own && await handleProviderApiAccess(req, res, correlationId, own[1], authUserId)) return;
        if (/^\/api\/v1\/admin\/(?:api-access|api-clients\/)/.test(req.url || '')) {
            if (!authViaApiKey && !authIsAdmin) {
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(403, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Admin only', correlationId }));
                return;
            }
            if (await handleAdminApiAccess(req, res, correlationId, authUserId)) return;
        }
    }
    if (await handleProviderReview(req, res, correlationId, caller)) return;

    if (req.method === 'POST' && req.url === '/api/compliance/check') {
        const startTime = Date.now();

        // 2.e Reduce Payload Limit
        const MAX_PAYLOAD_SIZE = 100 * 1024; // 100KB
        let payloadSize = 0;
        let isTooLarge = false;
        let body = '';

        req.on('data', (chunk: any) => {
            if (isTooLarge) return;
            payloadSize += chunk.length;
            if (payloadSize > MAX_PAYLOAD_SIZE) {
                isTooLarge = true;
                req.destroy();
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(413, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'PAYLOAD_TOO_LARGE', message: 'Payload exceeds 100KB limit', correlationId }));
                return;
            }
            body += chunk.toString();
        });

        req.on('end', async () => {
            if (isTooLarge) return;
            structuredLog('info', 'Incoming compliance check request', { correlationId, route: req.url, method: req.method });

            let requestData: ComplianceCheckRequest;
            try {
                // 2.f Handle JSON Parsing errors explicitly
                requestData = JSON.parse(body);
            } catch {
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INVALID_JSON', message: 'Invalid JSON payload', correlationId }));
                return;
            }

            try {
                // Security Hardening: Request Validation and Explicit Destructuring
                if (!requestData.tenantId || typeof requestData.tenantId !== 'string' || requestData.tenantId.trim() === '') {
                    res.setHeader('x-correlation-id', correlationId);
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'tenantId is required and must be a non-empty string', correlationId }));
                    return;
                }

                if (!requestData.text || typeof requestData.text !== 'string' || requestData.text.trim() === '') {
                    res.setHeader('x-correlation-id', correlationId);
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'text is required and must be a non-empty string', correlationId }));
                    return;
                }

                if (requestData.tags !== undefined && (!Array.isArray(requestData.tags) || requestData.tags.some((t: any) => typeof t !== 'string'))) {
                    res.setHeader('x-correlation-id', correlationId);
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'tags must be an array of strings', correlationId }));
                    return;
                }

                // Discard unwanted properties to prevent prototype pollution / mass assignment
                const cleanRequestData: ComplianceCheckRequest = {
                    tenantId: requestData.tenantId,
                    appId: requestData.appId || "vs1-demo",
                    tags: requestData.tags,
                    text: requestData.text
                };

                const fallbackCtx = createTaskContext({
                    tenantId: cleanRequestData.tenantId,
                    appId: cleanRequestData.appId,
                    correlationId
                });

                const responseData = await orchestrator.runComplianceCheck(cleanRequestData, fallbackCtx);

                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(responseData));
                structuredLog('info', 'Compliance check request completed', { correlationId, route: req.url, status: 200, latencyMs: Date.now() - startTime });
            } catch (err) {
                const message = process.env.NODE_ENV === 'production' ? 'Internal Server Error' : (err instanceof Error ? err.message : String(err));
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    errorCode: 'ERR_COMPLIANCE_API',
                    message,
                    correlationId
                }));
                structuredLog('error', 'Compliance check request failed', {
                    correlationId,
                    route: req.url,
                    status: 400,
                    errorCode: 'ERR_COMPLIANCE_API',
                    severity: 'error',
                    stack: err instanceof Error ? err.stack : undefined,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        });
    } else if (req.method === 'POST' && req.url === '/api/events') {
        // Nur der Server-Schluessel (24.12.2026). `event_log` ist das
        // Betriebsprotokoll, aus dem Audit, Waechter und Kennzahlen lesen. Bis
        // hierher konnte jedes angemeldete Konto Eintraege mit beliebigem Typ
        // hineinschreiben, also auch faelschen. Kein Client ruft die Route auf.
        if (!authViaApiKey) {
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Server key required', correlationId }));
            return;
        }
        const MAX_PAYLOAD_SIZE = 100 * 1024; // 100KB
        let payloadSize = 0;
        let isTooLarge = false;
        let body = '';

        req.on('data', (chunk: any) => {
            if (isTooLarge) return;
            payloadSize += chunk.length;
            if (payloadSize > MAX_PAYLOAD_SIZE) {
                isTooLarge = true;
                req.destroy();
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(413, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'PAYLOAD_TOO_LARGE', message: 'Payload exceeds 100KB limit', correlationId }));
                return;
            }
            body += chunk.toString();
        });

        req.on('end', async () => {
            if (isTooLarge) return;

            let eventData: AnalyticsEvent;
            try {
                eventData = JSON.parse(body);
            } catch {
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INVALID_JSON', message: 'Invalid JSON payload', correlationId }));
                return;
            }

            try {
                // Add server receive timestamp if client clock is missing/trusted less
                const recordedEvent = {
                    ...eventData,
                    timestamp: new Date().toISOString()
                };

                await supabaseApi.insert('event_log', {
                    type: recordedEvent.eventName,
                    actor_id: null,
                    payload: recordedEvent
                });

                structuredLog('info', 'Analytics Event Processed', {
                    correlationId,
                    eventId: recordedEvent.eventId,
                    eventName: recordedEvent.eventName
                });

                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(202, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, id: recordedEvent.eventId }));
            } catch {
                const message = process.env.NODE_ENV === 'production' ? 'Internal Server Error' : 'Invalid event payload';
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    errorCode: 'ERR_INGESTION_PAYLOAD',
                    message,
                    correlationId
                }));
                structuredLog('error', 'Analytics event ingestion failed', {
                    correlationId,
                    errorCode: 'ERR_INGESTION_PAYLOAD',
                    severity: 'warn',
                    route: req.url
                });
            }
        });
    } else if (req.method === 'GET' && req.url?.startsWith('/api/v1/requests')) {
        // Anfragen des AUFRUFERS (newest first, capped at 50).
        //
        // Bis 2026-08-31 stand hier ein leerer Filter: jedes angemeldete Konto
        // bekam alle Anfragen aller Nutzer — samt requester_email, Firmenname
        // und Freitext in structured_answers. Derselbe Befund wie beim alten
        // /notifications-Feed, eine Etage tiefer. Der Server-Schluessel sieht
        // weiterhin alles (Betriebs-/Admin-Sicht); der Anbieter-Arbeitsbereich
        // faellt damit auf seine Fixture zurueck, bis Anbieter an einem Konto
        // haengen — wie bei der Glocke, und ehrlicher als fremde Vorgaenge.
        try {
            const rows = await supabaseApi.select(
                'engagement_requests',
                authViaApiKey ? {} : { user_id: authUserId as string },
                { order: 'created_at.desc', limit: 50 },
            ) as Array<Record<string, unknown> & { provider_key?: string }>;
            // 11A "Alternative available" (Canvas-Wahl 28.11.2026): die Oberflaeche
            // sucht nach einer verpassten Antwortfrist eine Alternative im selben
            // Bereich und muss den angefragten Anbieter dabei ausschliessen. Die
            // Suche kennt nur den anonymen public_ref — deshalb steht er hier an
            // jeder Anfrage. Ein Lookup je Anbieter, nicht je Zeile.
            // Der Server-Schluessel (Betriebssicht) sieht die Zeile wie bisher,
            // plus Ref. Das Unternehmen bekommt den provider_key NIE: er traegt
            // den Namen des Anbieters (Privacy-Befund 28.11.2026).
            const views = await anonProviderViews(rows.map((r) => r.provider_key ?? ''));
            const withRefs = authViaApiKey
                ? rows.map((r) => ({ ...r, provider_ref: r.provider_key ? views.get(r.provider_key)?.provider_ref ?? null : null }))
                : rows.map((r) => engagementForUser(r, views));
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, requests: withRefs }));
        } catch {
            structuredLog('error', 'Requests list failed', { correlationId, errorCode: 'ERR_REQUESTS_LIST', severity: 'error', route: req.url });
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Failed to load requests', correlationId }));
        }
    } else if (req.method === 'GET' && req.url?.startsWith('/api/v1/metrics')) {
        // Provider performance KPIs computed from engagement_requests. Transition
        // timestamps don't exist yet (only created_at/updated_at), so the time
        // averages are approximations until per-transition events land.
        try {
            const rows = (await supabaseApi.select('engagement_requests', {}, { order: 'created_at.desc', limit: 500 })) as
                Array<{ status: string; created_at: string; updated_at?: string; sla_confirm_deadline?: string }>;
            const total = rows.length;
            const confirmed = rows.filter(r => r.status === 'confirmed' || r.status === 'replied').length;
            const replied = rows.filter(r => r.status === 'replied').length;
            const expired = rows.filter(r => r.status === 'expired').length;
            const avgMs = (subset: typeof rows) => {
                const ds = subset
                    .filter(r => r.updated_at)
                    .map(r => new Date(r.updated_at as string).getTime() - new Date(r.created_at).getTime())
                    .filter(d => d > 0);
                return ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : null;
            };
            const metrics = {
                total,
                confirm_rate: total ? confirmed / total : null,
                reply_rate: confirmed ? replied / confirmed : null,
                sla_breach_rate: total ? expired / total : null,
                avg_confirm_ms: avgMs(rows.filter(r => r.status === 'confirmed' || r.status === 'replied')),
                avg_reply_ms: avgMs(rows.filter(r => r.status === 'replied')),
            };
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, metrics }));
        } catch {
            structuredLog('error', 'Metrics failed', { correlationId, errorCode: 'ERR_METRICS', severity: 'error', route: req.url });
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Failed to compute metrics', correlationId }));
        }
    } else if (req.method === 'POST' && req.url === '/api/v1/notifications/read') {
        // Gelesen-Markieren: eine Zeile (`id`) oder alle offenen (`all`).
        let readBody = '';
        req.on('data', (chunk: any) => readBody += chunk.toString());
        req.on('end', async () => {
            let parsed: { id?: string; all?: boolean } = {};
            try { parsed = readBody ? JSON.parse(readBody) : {}; } catch { parsed = {}; }
            await handleNotificationsRead(res, correlationId, authUserId, parsed);
        });
    } else if (req.method === 'GET' && req.url?.startsWith('/api/v1/notifications')) {
        // Benachrichtigungen des ANGEMELDETEN Kontos aus `notifications`.
        //
        // Bis 2026-08-31 stand hier `select('event_log', {})` — ein leerer
        // Filter auf das Betriebsprotokoll. Jedes angemeldete Konto bekam
        // damit alle Zeilen aller Nutzer, samt der Mailadressen in den
        // `email_sent`-Nutzlasten. Eine Einschraenkung war nicht nachtraeglich
        // moeglich: `actor_id` wird an keiner Schreibstelle gesetzt, das
        // Protokoll weiss schlicht nicht, wen eine Zeile angeht. Deshalb die
        // eigene Tabelle (notifications.ts, Migration 20260831000000).
        //
        // Das Protokoll selbst bleibt lesbar — unter /api/v1/admin/events,
        // wo es hingehoert.
        await handleNotificationsList(res, correlationId, authUserId);
    } else if (req.method === 'GET' && req.url?.startsWith('/api/v1/admin/events')) {
        // Das Betriebsprotokoll, neueste zuerst. Frueher /api/v1/notifications;
        // hier ist es das, was es immer war — eine Betriebssicht, keine
        // Nutzer-Post. `timestamp` heisst in der Antwort `created_at`, weil die
        // Frontend-Mapper das erwarten.
        res.setHeader('x-correlation-id', correlationId);
        if (!authViaApiKey && !authIsAdmin) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Event log is admin-only', correlationId }));
        } else {
            try {
                const rows = (await supabaseApi.select('event_log', {}, { order: 'timestamp.desc', limit: 50 })) as
                    Array<{ timestamp?: string; created_at?: string }>;
                const events = rows.map(r => ({ ...r, created_at: r.created_at || r.timestamp }));
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, events }));
            } catch {
                structuredLog('error', 'Event log list failed', { correlationId, errorCode: 'ERR_EVENTS', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Failed to load events', correlationId }));
            }
        }
    } else if (req.method === 'GET' && req.url?.startsWith('/api/v1/reads')) {
        // C1: read-state watermark for a viewer key. Unread = newer than this.
        try {
            const u = new URL(req.url, 'http://localhost');
            const viewer = u.searchParams.get('viewer') || 'provider-notifications';
            const rows = (await supabaseApi.select('notification_reads', { viewer })) as Array<{ last_seen_at: string }>;
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, viewer, last_seen_at: rows[0]?.last_seen_at ?? null }));
        } catch {
            structuredLog('error', 'Read-state fetch failed', { correlationId, errorCode: 'ERR_READS', severity: 'error', route: req.url });
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Failed to load read state', correlationId }));
        }
    } else if (req.method === 'POST' && req.url === '/api/v1/reads') {
        // C1: "Mark all seen" — move the viewer's watermark to now (upsert).
        let readsBody = '';
        req.on('data', (chunk: any) => readsBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = readsBody ? JSON.parse(readsBody) : {};
                const viewer = d.viewer || 'provider-notifications';
                const now = new Date().toISOString();
                const updated = (await supabaseApi.update('notification_reads', { viewer }, { last_seen_at: now })) as unknown[];
                if (!updated.length) await supabaseApi.insert('notification_reads', { viewer, last_seen_at: now });
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, viewer, last_seen_at: now }));
            } catch {
                structuredLog('error', 'Read-state update failed', { correlationId, errorCode: 'ERR_READS', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Failed to mark seen', correlationId }));
            }
        });
    } else if (req.method === 'PATCH' && /^\/api\/v1\/session\/[0-9a-f-]{36}$/.test(req.url || '')) {
        // B13: rename (label) / archive (status) a saved session.
        // 2026-09-05 (Canvas-Wahl 2B): auch `answers` — die Antworten der
        // Sitzung werden ersetzt, country/markets/categories folgen daraus,
        // die Ergebnisseite rechnet beim naechsten /search neu. Gebunden an
        // den Eigentuemer (fremde 404 — sechstes Vorkommen des Musters
        // "Empfaengerbindung fehlt"); der Server-Key behaelt die Betriebssicht.
        const sessionId = (req.url || '').split('/').pop() as string;
        let patchBody = '';
        req.on('data', (chunk: any) => patchBody += chunk.toString());
        req.on('end', async () => {
            try {
                const own = (await supabaseApi.select('sessions', { id: sessionId }, { limit: 1 })) as Array<{ user_id: string | null }>;
                if (!own.length || !(authViaApiKey || (authUserId && own[0].user_id === authUserId))) {
                    if (own.length) void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'session', target: String(sessionId), status: 404, correlationId });
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Session not found', correlationId }));
                    return;
                }
                const d = JSON.parse(patchBody || '{}');
                const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
                if (typeof d.label === 'string') patch.label = d.label.slice(0, 120) || null;
                if (d.status === 'active' || d.status === 'archived') patch.status = d.status;
                if (d.answers && typeof d.answers === 'object' && !Array.isArray(d.answers)) {
                    const a = d.answers as Record<string, unknown>;
                    const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 40) : null);
                    patch.answers = a;
                    const markets = strList(a.markets);
                    const categories = strList(a.categories);
                    if (markets) patch.markets = markets;
                    if (categories) patch.categories = categories;
                    if (typeof a.country === 'string') patch.country = a.country || (markets?.[0] ?? null);
                }
                const updated = (await supabaseApi.update('sessions', { id: sessionId }, patch)) as unknown[];
                if (!updated.length) {
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Session not found', correlationId }));
                    return;
                }
                await supabaseApi.insert('event_log', { type: 'session_updated', payload: { sessionId, fields: Object.keys(patch) } });
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, id: sessionId, session: updated[0] }));
            } catch {
                structuredLog('error', 'Session patch failed', { correlationId, errorCode: 'ERR_SESSION_PATCH', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Session update failed', correlationId }));
            }
        });
    } else if (req.method === 'GET' && /^\/api\/v1\/session\/[0-9a-f-]{36}\/obligations$/.test(req.url || '')) {
        // Bearbeitungs-Stand der Pflichten einer Sitzung. Nur ABWEICHUNGEN
        // liegen in der Tabelle — was nicht drinsteht, ist 'open'. Gebunden an
        // den Eigentümer der Sitzung: fremde Sitzungen sind unsichtbar (404,
        // nicht 403 — Existenz nicht verraten); der Server-Key behält die
        // Betriebssicht.
        const sessionId = (req.url || '').split('/')[4];
        try {
            const own = (await supabaseApi.select('sessions', { id: sessionId }, { limit: 1 })) as Array<Record<string, unknown>>;
            if (!own.length || !(authViaApiKey || (authUserId && own[0].user_id === authUserId))) {
                if (own.length) void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'session', target: String(sessionId), status: 404, correlationId });
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Session not found', correlationId }));
                return;
            }
            const rows = (await supabaseApi.select('session_obligation_status', { session_id: sessionId }, { limit: 200 })) as Array<Record<string, unknown>>;
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                items: rows.map((r) => ({
                    obligation_id: r.obligation_id,
                    status: r.status,
                    done_at: r.done_at ?? null,
                    note: r.note ?? null,
                    updated_at: r.updated_at,
                })),
            }));
        } catch {
            structuredLog('error', 'Obligation status read failed', { correlationId, errorCode: 'ERR_OBLIGATION_READ', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Failed to read obligation status', correlationId }));
        }
    } else if (req.method === 'PUT' && /^\/api\/v1\/session\/[0-9a-f-]{36}\/obligations\/[a-z0-9-]{1,64}$/.test(req.url || '')) {
        // Eine Pflicht auf einen Zustand setzen. 'open' loescht die Zeile —
        // der Ausgangszustand braucht keinen Eintrag.
        const parts = (req.url || '').split('/');
        const sessionId = parts[4];
        const obligationId = parts[6];
        let obBody = '';
        req.on('data', (chunk: any) => obBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(obBody || '{}');
                const status = String(d.status || '');
                if (!['open', 'in_progress', 'done', 'not_applicable'].includes(status)) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'BAD_STATUS', message: 'Unknown status', correlationId }));
                    return;
                }
                const owner = (await supabaseApi.select('sessions', { id: sessionId }, { limit: 1 })) as Array<Record<string, unknown>>;
                // Wie beim Lesen: nur der Eigentümer (oder der Server-Key)
                // darf Stände setzen — fremde Sitzungen bleiben ein 404.
                if (!owner.length || !(authViaApiKey || (authUserId && owner[0].user_id === authUserId))) {
                    if (owner.length) void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'session', target: String(sessionId), status: 404, correlationId });
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Session not found', correlationId }));
                    return;
                }

                if (status === 'open') {
                    await supabaseApi.remove('session_obligation_status', { session_id: sessionId, obligation_id: obligationId });
                    res.setHeader('x-correlation-id', correlationId);
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: true, obligation_id: obligationId, status: 'open' }));
                    return;
                }

                // Das Datum setzt der Server, nicht der Client: "erledigt am"
                // ist eine Systemaussage, keine Eingabe. Nur 'done' traegt eins
                // — der CHECK in der Migration erzwingt das ohnehin.
                const doneAt = status === 'done'
                    ? (typeof d.done_at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.done_at) ? d.done_at : new Date().toISOString().slice(0, 10))
                    : null;
                const row = {
                    session_id: sessionId,
                    obligation_id: obligationId,
                    status,
                    done_at: doneAt,
                    note: typeof d.note === 'string' ? d.note.slice(0, 500) || null : null,
                    updated_at: new Date().toISOString(),
                };
                await supabaseApi.upsert('session_obligation_status', 'session_id,obligation_id', row);
                await supabaseApi.insert('event_log', { type: 'obligation_status_set', payload: { sessionId, obligationId, status } });
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, obligation_id: obligationId, status, done_at: doneAt }));
            } catch {
                structuredLog('error', 'Obligation status write failed', { correlationId, errorCode: 'ERR_OBLIGATION_WRITE', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Failed to set obligation status', correlationId }));
            }
        });
    } else if (req.method === 'POST' && /^\/api\/v1\/session\/[0-9a-f-]{36}\/duplicate$/.test(req.url || '')) {
        // B13: duplicate a session as an editable copy. Das Label liefert das
        // Frontend in der Sprache des Nutzers ("Kopie von …"); ohne Label
        // bleibt der englische Fallback. Eigentuemer-Bindung wie beim PATCH.
        const sessionId = (req.url || '').split('/')[4];
        let dupBody = '';
        req.on('data', (chunk: any) => dupBody += chunk.toString());
        req.on('end', async () => {
        try {
            const rows = (await supabaseApi.select('sessions', { id: sessionId }, { limit: 1 })) as Array<Record<string, unknown>>;
            if (!rows[0] || !(authViaApiKey || (authUserId && rows[0].user_id === authUserId))) {
                if (rows[0]) void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'session', target: String(sessionId), status: 404, correlationId });
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Session not found', correlationId }));
                return;
            }
            const src = rows[0];
            let wantedLabel = '';
            try { const d = JSON.parse(dupBody || '{}'); if (typeof d.label === 'string') wantedLabel = d.label.trim(); } catch { /* leerer Body */ }
            const copy = (await supabaseApi.insert('sessions', {
                user_id: src.user_id ?? null,
                guest_key: src.guest_key ?? null,
                country: src.country ?? null,
                markets: src.markets ?? [],
                categories: src.categories ?? [],
                answers: src.answers ?? {},
                risk_summary: src.risk_summary ?? null,
                label: (wantedLabel || `Copy of ${String(src.label || src.country || 'session')}`).slice(0, 120),
                status: 'active',
            })) as Array<{ id: string }>;
            await supabaseApi.insert('event_log', { type: 'session_duplicated', payload: { sourceId: sessionId, copyId: copy?.[0]?.id } });
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, id: copy?.[0]?.id }));
        } catch {
            structuredLog('error', 'Session duplicate failed', { correlationId, errorCode: 'ERR_SESSION_DUP', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Session duplicate failed', correlationId }));
        }
        });
    } else if (req.method === 'GET' && /^\/api\/v1\/p\/[0-9a-f]{12}\/detail$/.test(req.url || '')) {
        // Matchmaking v2 (spec §8): stage-2 ANONYMOUS provider detail, ab Phase 3
        // ueber den opaken public_ref. Sichtbar ist, wer in der View steht
        // (§3 × §4 × §19), nicht wer `partner_status = active` traegt. Welche
        // Felder die Antwort traegt, entscheidet das Register (§13); Freitexte
        // gehen durch das Identitaets-Netz. Oeffnen schreibt das Event
        // `provider_detail_opened`, dedupliziert je (user, provider) auf 30 Tage.
        const ref = (req.url || '').split('/')[4];
        res.setHeader('x-correlation-id', correlationId);
        if (!authUserId && !authViaApiKey) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'UNAUTHORIZED', message: 'Login required', correlationId }));
        } else {
            try {
                const p = await resolveRef(ref);
                const view = p ? await matchableRows(p.provider_key, process.env.MATCH_TEST_MODE === '1' && authIsTestAccount) : [];
                if (!p || !view.length) {
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                    return;
                }
                const providerKey = p.provider_key as string;
                let charged = false;
                try {
                    const recent = (await supabaseApi.select('event_log', { type: 'provider_detail_opened' }, { order: 'timestamp.desc', limit: 200 })) as any[];
                    const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
                    const dup = recent.some((e: any) => e.payload?.providerKey === providerKey
                        && e.payload?.userId === authUserId
                        && new Date(e.timestamp).getTime() > cutoff);
                    if (!dup) {
                        await supabaseApi.insert('event_log', {
                            type: 'provider_detail_opened',
                            payload: { providerKey, userId: authUserId, billable: !isTestProvider(p) },
                        });
                        charged = true;
                    }
                } catch { /* event logging must never break the read */ }

                // A1 (Schritt 4, Checklist "Identity reveal after booking"): wer bei
                // DIESEM Anbieter gebucht hat, sieht ihn offen — Name, Website,
                // Kontakt und das Dossier ohne Maske. Alle anderen bleiben anonym,
                // auch wer ihn nur ausgewaehlt hat.
                // Server-Key ohne Nutzer: niemand hat gebucht, nichts nachzuschlagen.
                const ownBookings = authUserId
                    ? (await supabaseApi.select('scheduling', { user_id: authUserId, provider_key: providerKey }, { limit: 50 })) as any[]
                    : [];
                const revealed = ownBookings.some((b: any) => b.identity_revealed === true);
                const reg = await visibilityRegister();
                const { areas, services: specializations } = approvedNamesOf(view, await serviceLabelMap());
                const labels = await areaLabels(areas);
                const evidence = (await supabaseApi.select('provider_evidence', { provider_key: providerKey }, { limit: 200 })) as any[];
                const { required, usable } = depthFor(view, evidence);
                const reviewRows = (await supabaseApi.select('reviews', { provider_key: providerKey, from_role: 'user' }, { limit: 500 })) as any[];
                const usableReviews = reviewRows.filter((r: any) => r.verified !== false && r.booking_id && r.rating != null);
                const ratingFromBookings = usableReviews.length
                    ? Math.round((usableReviews.reduce((sum: number, r: any) => sum + Number(r.rating), 0) / usableReviews.length) * 10) / 10 : null;
                // Ohne Listenposition gibt es keinen Buchstaben — das Detail traegt
                // nur die Beschreibung; den Buchstaben kennt die aufrufende Liste.
                // P10: die Region traegt bei Altbestand die Identitaet ("Kanzlei
                // Schmidt, Hamburg") — vor der Offenlegung nur maskiert, wie in /search.
                const regionShown = revealed ? (p.region ?? null) : (typeof p.region === 'string' ? maskIdentity(p.region, identityCtx(p)) : null);
                const title = publicTitle(0, areas.map((a) => labels.get(a) ?? a), regionShown);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    ok: true,
                    detail: {
                        ...serializeProvider(p, reg, revealed ? 'revealed' : 'anonymous'),
                        ...(revealed ? openDossier(p) : maskDossier(p)),
                        revealed,
                        descriptor: title.descriptor,
                        // 3 V3 (2026-10-01): die Bereiche als Codes, damit das UI
                        // sie in der Sprache des Nutzers zeigt — `descriptor`
                        // traegt die englischen Taxonomie-Namen.
                        area_codes: [...areas].sort(),
                        descriptor_region: regionShown,
                        // Freigegebene Leistungsnamen aus der View — nicht die
                        // Selbstauskunft aus `categories`.
                        specializations,
                        // Maerkte, in denen mindestens eine Leistung freigegeben ist.
                        markets: [...new Set(view.map((r: any) => r.country_code as string))].sort(),
                        rating: p.rating != null ? Number(p.rating) : null,
                        completed_count: p.completed_count ?? null,
                        avg_response_hours: p.avg_response_hours != null ? Number(p.avg_response_hours) : null,
                        billing_model: p.billing_model || 'project',
                        is_verified: true,
                        availability: p.availability || 'available',
                        // Kann hier gebucht werden? Dieselbe Quelle wie der
                        // Buchungspfad (View-Spalte, gepflegt von
                        // syncBillingReadiness). Bei false zeigt die Seite GAR
                        // KEINEN Buchen-Knopf, statt den Nutzer erst nach der
                        // Terminwahl mit 409 abzuweisen (Nutzer-Entscheidung
                        // 2026-10-01, TKT-PROV-06).
                        // Phase 6: Buchungspause (§24) und Abwesenheit nehmen den
                        // Knopf ebenso — dieselbe Regel wie in POST /scheduling.
                        bookable_chargeable: (isTestProvider(p) || view.some((r: any) => r.bookable_chargeable)) && bookingOpen({ availability: p.availability, booking_paused_at: p.booking_paused_at }).open,
                        rank_basis: rankBasis({
                            required, evidence: usable,
                            avg_response_hours: p.avg_response_hours, confirmation_rate: p.confirmation_rate,
                            rating: ratingFromBookings, reviews_count: usableReviews.length,
                        }),
                        // "Gilt ab" (D V2): freigegebene, geplante Preise —
                        // neutral angezeigt, in beide Richtungen.
                        planned_prices: await plannedPrices(providerKey, view),
                    },
                    detail_open_charged: charged,
                    correlationId,
                }));
            } catch {
                structuredLog('error', 'Provider detail failed', { correlationId, errorCode: 'ERR_DETAIL', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Provider detail failed', correlationId }));
            }
        }
    } else if (req.method === 'GET' && /^\/api\/v1\/p\/[0-9a-f]{12}\/slots$/.test(req.url || '')) {
        // Matchmaking v2: bookable slots for the scheduling page. Until the
        // calendar-sync integration (spec §11 P4) lands, generate business-hour
        // slots for the next 5 business days minus already-booked ones.
        // Phase 3: Aufloesung ueber public_ref; auf dem Draht steht nur der Ref.
        const ref = (req.url || '').split('/')[4];
        res.setHeader('x-correlation-id', correlationId);
        try {
            const prov = await resolveRef(ref);
            if (!prov) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                return;
            }
            const providerKey = prov.provider_key as string;
            // Pausiert (C2) oder Buchungspause (Phase 6, ADR-0009): keine Slots,
            // mit Grund auf dem Draht, damit die Terminseite ehrlich sagt, warum.
            // `paused` bleibt fuer aeltere Bundles stehen.
            const gate = bookingOpen({ availability: (prov as any).availability, booking_paused_at: (prov as any).booking_paused_at });
            if (!gate.open) {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, public_ref: ref, slots: [], paused: true, calendar_checked: false, booking_open: false, reason: gate.reason, correlationId }));
                return;
            }
            const booked = (await supabaseApi.select('scheduling', { provider_key: providerKey, status: 'confirmed' }, { limit: 200 })) as any[];
            const bookedSet = new Set(booked.map((b: any) => new Date(b.slot_start).toISOString()));
            // Kandidaten aus den Fenstern des Anbieters in seiner Zeitzone
            // (performance.ts); ohne Fenster gilt die bisherige Vorgabe.
            const slots = availabilitySlots({ hours: (prov as any).availability_hours ?? null, timezone: (prov as any).timezone ?? 'Europe/Berlin', fromIso: new Date().toISOString(), days: 14, max: 60 })
                .filter((iso) => !bookedSet.has(iso));
            // Hat der Anbieter seinen Kalender verbunden, zaehlt dessen echte
            // Belegung — der Generator oben liefert nur noch die Kandidaten.
            // Faellt Nylas aus, bleiben die Kandidaten stehen: lieber ein Slot
            // zu viel (der Anbieter sagt ab) als eine leere Buchungsseite.
            // `calendar_checked` sagt dann aber die Wahrheit: true nur, wenn
            // der Kalender geantwortet hat. Dem Anbieter sagen wir "Mandanten
            // sehen nur Zeiten, an denen Sie frei sind" — gilt das gerade
            // nicht, steht es als Fehler im Log statt als Zusicherung im JSON.
            let out = slots;
            let calendarChecked = false;
            const grant = (prov as any).nylas_grant_id as string | undefined;
            if (nylasConfigured() && grant) {
                const from = Math.floor(Date.now() / 1000);
                const to = from + 21 * 24 * 3600;
                const busy = await fetchBusy(grant, ((prov as any).nylas_calendar_id as string) || '', from, to);
                if (busy) {
                    out = subtractBusy(slots, busy);
                    calendarChecked = true;
                } else {
                    structuredLog('error', 'Calendar busy lookup failed — slots shown without the provider calendar', { correlationId, errorCode: 'ERR_CALENDAR_BUSY', severity: 'error', route: '/api/v1/p/:ref/slots', providerKey } as any);
                }
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, public_ref: ref, slots: out, calendar_checked: calendarChecked, booking_open: true, reason: null, correlationId }));
        } catch {
            structuredLog('error', 'Slots fetch failed', { correlationId, errorCode: 'ERR_SLOTS', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Slots fetch failed', correlationId }));
        }
    } else if (req.method === 'GET' && /^\/api\/v1\/p\/[0-9a-f]{12}\/reviews$/.test(req.url || '')) {
        // Bewertungen eines Anbieters fuer die Partnerseite (Canvas 5B).
        //
        // Nur Bewertungen, die an einer echten Buchung haengen: `from_role='user'`
        // UND `verified` UND eine `booking_id`. Eine Bewertung ohne Buchung ist
        // eine Behauptung — die Seite zeigt sie nicht, auch wenn sie in der
        // Tabelle steht. Damit ist "verifiziert nach Buchung" unter jedem Zitat
        // keine Marke, sondern die Bedingung, unter der es hier ueberhaupt steht.
        //
        // Ausgegeben wird, was niemanden identifiziert: Note, Text, Kategorien,
        // Monat. Die Tabelle fuehrt keine user_id, der Mandant bleibt anonym.
        // Phase 3: der Text geht durch das Identitaets-Netz — ein Mandant, der
        // den Anbieter beim Namen nennt, verraet ihn sonst vor der Buchung.
        const ref = (req.url || '').split('/')[4];
        res.setHeader('x-correlation-id', correlationId);
        if (!authUserId && !authViaApiKey) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'UNAUTHORIZED', message: 'Login required', correlationId }));
        } else {
            try {
                const prov = await resolveRef(ref);
                if (!prov) {
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                    return;
                }
                const providerKey = prov.provider_key as string;
                const ctx = identityCtx(prov);
                const rows = (await supabaseApi.select('reviews', { provider_key: providerKey, from_role: 'user' }, { order: 'created_at.desc', limit: 500 })) as any[];
                const usable = rows.filter((r: any) => r.verified !== false && r.booking_id && r.rating != null);
                const average = usable.length
                    ? Math.round((usable.reduce((sum: number, r: any) => sum + Number(r.rating), 0) / usable.length) * 10) / 10
                    : null;
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    ok: true,
                    reviews: usable.slice(0, 50).map((r: any) => ({
                        rating: Number(r.rating),
                        body: typeof r.body === 'string' && r.body.trim() ? maskIdentity(r.body, ctx) : null,
                        categories: r.categories || [],
                        created_at: r.created_at,
                    })),
                    summary: { count: usable.length, average },
                    correlationId,
                }));
            } catch {
                structuredLog('error', 'Provider reviews failed', { correlationId, errorCode: 'ERR_REVIEWS', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Provider reviews failed', correlationId }));
            }
        }
    } else if (req.method === 'GET' && req.url === '/api/v1/bookings') {
        // Matchmaking v2: the user's bookings ("Termine"). Identity is revealed
        // post-booking (spec §5 stage 3), so provider name/contact ride along.
        res.setHeader('x-correlation-id', correlationId);
        if (!authUserId) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'UNAUTHORIZED', message: 'Login required', correlationId }));
        } else {
            try {
                const rows = (await supabaseApi.select('scheduling', { user_id: authUserId }, { order: 'slot_start.desc', limit: 100 })) as any[];
                const attPolicy = await loadAttendancePolicy();
                const attNow = new Date().toISOString();
                const provs = (await supabaseApi.select('providers', {})) as any[];
                const byKey: Record<string, any> = {};
                provs.forEach((p: any) => { byKey[p.provider_key] = p; });
                // Phase 3: auf dem Draht steht der public_ref, nie der Schluessel.
                // Vor der Offenlegung heisst der Anbieter "Verified Provider" mit
                // seiner Beschreibung; einen Listenbuchstaben gibt es hier nicht.
                const viewAll = (await supabaseApi.select('matchable_provider_services', {}, { limit: 5000 })) as any[];
                const labels = await areaLabels([...new Set(viewAll.map((r: any) => r.area_code as string).filter(Boolean))]);
                // Canvas F V1: ein kommender Termin bei einer pausierten
                // Leistung traegt das Flag, damit "Termine" es sagt statt zu
                // schweigen. Ohne Pause kostet das genau eine Abfrage.
                const paused = await pausedAreasByProvider();
                const nowIso = new Date().toISOString();
                const pausedFlag: Record<string, boolean> = {};
                for (const b of rows) {
                    if (!paused.has(b.provider_key) || b.slot_start <= nowIso || b.status === 'cancelled') continue;
                    const r = await requestOf(authUserId, b.provider_key);
                    pausedFlag[b.id] = bookingAffected(paused.get(b.provider_key), r?.category);
                }
                // Punkt 1 (Canvas E1, 15.10.2026): ob der Nutzer den Termin
                // schon bewertet hat, kommt vom Server. Vorher kannte das nur
                // der Speicher der Seite — nach dem Neuladen stand „Rate
                // provider“ wieder da und der zweite Versuch endete in 409.
                // Reviews tragen keinen user_id: je gebuchtem Anbieter einmal
                // lesen und gegen die eigenen Buchungs-IDs abgleichen.
                const reviewedIds = new Set<string>();
                try {
                    const ownIds = new Set(rows.map((b: any) => b.id));
                    for (const key of new Set(rows.map((b: any) => b.provider_key as string))) {
                        const revs = (await supabaseApi.select('reviews', { provider_key: key, from_role: 'user' }, { limit: 1000 })) as any[];
                        for (const r of revs) if (r.booking_id && ownIds.has(r.booking_id)) reviewedIds.add(r.booking_id);
                    }
                } catch {
                    // Die Termine bleiben lesbar; ohne Flag zeigt die Karte
                    // „Rate provider“, und der Server antwortet ALREADY_REVIEWED
                    // (der Drawer sagt das dann ehrlich, E1). Nicht still: geloggt.
                    structuredLog('warn', 'Reviewed flag lookup failed', { correlationId, errorCode: 'ERR_BOOKINGS_REVIEWED', severity: 'warn', route: req.url });
                }
                const bookings = rows.map((b: any) => {
                    const p = byKey[b.provider_key] || {};
                    const areas = [...new Set(viewAll.filter((r: any) => r.provider_key === b.provider_key).map((r: any) => r.area_code as string).filter(Boolean))];
                    // P10: Region vor der Offenlegung maskiert, wie in /search.
                    const regionShown = b.identity_revealed ? (p.region ?? null) : (typeof p.region === 'string' ? maskIdentity(p.region, identityCtx(p)) : null);
                    const title = publicTitle(0, areas.map((a) => labels.get(a) ?? a), regionShown);
                    return {
                        id: b.id,
                        public_ref: p.public_ref ?? null,
                        provider_name: b.identity_revealed ? (p.name ?? 'Verified Provider') : 'Verified Provider',
                        provider_descriptor: title.descriptor,
                        provider_area_codes: [...areas].sort(),
                        provider_region: regionShown,
                        identity_revealed: !!b.identity_revealed,
                        // Affiliate 1b: the provider's website is a POST-BOOKING
                        // reveal only — never before, to preserve stage-1/2 anonymity.
                        // The UI links here directly and counts the click in
                        // parallel via /p/:ref/website (future affiliate line).
                        provider_website: b.identity_revealed ? (p.website_url ?? null) : null,
                        slot_start: b.slot_start,
                        slot_end: b.slot_end,
                        status: b.status,
                        message: b.message ?? null,
                        provider_paused: !!pausedFlag[b.id],
                        reviewed: reviewedIds.has(b.id),
                        ...attendanceFields(b, attPolicy, attNow),
                    };
                });
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, bookings, correlationId }));
            } catch {
                structuredLog('error', 'Bookings fetch failed', { correlationId, errorCode: 'ERR_BOOKINGS', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Bookings fetch failed', correlationId }));
            }
        }
    } else if (req.method === 'GET' && /^\/api\/v1\/p\/[0-9a-f]{12}\/website$/.test(req.url || '')) {
        // Affiliate 1b: counted outclick to the provider website. Only a user
        // who has ALREADY booked this provider may follow it (post-booking
        // reveal) — this is the tracking hook for the later affiliate revenue
        // line, not yet monetised. Logs provider_website_outclick and answers
        // 200 { url } — no 302: the UI calls this via apiFetch (Bearer), a
        // browser navigation in a new tab carries no token and got 401.
        const ref = (req.url || '').split('/')[4];
        res.setHeader('x-correlation-id', correlationId);
        if (!authUserId) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'UNAUTHORIZED', message: 'Login required', correlationId }));
        } else {
            try {
                const prov = await resolveRef(ref);
                if (!prov) {
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                    return;
                }
                const providerKey = prov.provider_key as string;
                const booked = (await supabaseApi.select('scheduling', { user_id: authUserId, provider_key: providerKey }, { limit: 1 })) as any[];
                if (!booked[0] || !booked[0].identity_revealed) {
                    void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'provider_reveal', target: String(ref), status: 403, correlationId });
                    res.writeHead(403, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Website is revealed after booking only', correlationId }));
                    return;
                }
                const url = prov.website_url;
                if (!url) {
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'No website on file', correlationId }));
                    return;
                }
                await supabaseApi.insert('event_log', { type: 'provider_website_outclick', payload: { providerKey, userId: authUserId, bookingId: booked[0].id } }).catch(() => { /* non-blocking */ });
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ url }));
            } catch {
                structuredLog('error', 'Website outclick failed', { correlationId, errorCode: 'ERR_OUTCLICK', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Website outclick failed', correlationId }));
            }
        }
    } else if (req.method === 'GET' && /^\/api\/v1\/provider\/[a-z0-9-]+\/performance(\?.*)?$/.test(req.url || '')) {
        // Phase 6 (ADR-0009): Performance aus Buchungs-Fakten je Anbieter; Tiefe je
        // Tarif (Verlauf ab enhanced, CSV ab advanced), Fakten fuer alle gleich.
        await handleProviderPerformance(req, res, correlationId, (req.url || '').split('/')[4].split('?')[0]);
    } else if (req.method === 'GET' && /^\/api\/v1\/provider\/[a-z0-9-]+\/overview$/.test(req.url || '')) {
        // Phase 6: Startseite des Partner-Dashboards (Spec B "Overview").
        await handleProviderOverview(req, res, correlationId, (req.url || '').split('/')[4]);
    } else if (req.method === 'POST' && /^\/api\/v1\/provider\/[a-z0-9-]+\/enforcement\/[0-9a-f-]+\/appeal$/.test(req.url || '')) {
        // Phase 6 (§24): Einspruch gegen eine Massnahme, z. B. die Buchungspause.
        const parts = (req.url || '').split('/');
        await handleEnforcementAppeal(req, res, correlationId, authUserId, parts[4], parts[6]);
    } else if (req.method === 'PATCH' && /^\/api\/v1\/admin\/providers\/[a-z0-9-]+\/enforcement\/[0-9a-f-]+$/.test(req.url || '')) {
        // Phase 6 (§24): Admin entscheidet — aufheben oder bestaetigen. Server-Key only.
        res.setHeader('x-correlation-id', correlationId);
        if (!authViaApiKey) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Admin only', correlationId }));
        } else {
            const parts = (req.url || '').split('/');
            await handleAdminEnforcement(req, res, correlationId, parts[5], parts[7]);
        }
    } else if (req.method === 'PATCH' && /^\/api\/v1\/provider\/[a-z0-9-]+\/bookings\/[0-9a-f-]+\/attendance$/.test(req.url || '')) {
        // Phase 5 (Spec B "Booking attendance", ADR-0007): der Anbieter meldet,
        // ob das Gespraech stattfand, der Nutzer fehlte oder die Plattform
        // versagte. Geld fliesst hier nie — attendanceRoutes.ts.
        const parts = (req.url || '').split('/');
        await handleProviderAttendance(req, res, correlationId, authUserId, parts[4], parts[6]);
    } else if (req.method === 'PATCH' && /^\/api\/v1\/provider\/[a-z0-9-]+\/bookings\/[0-9a-f-]+\/proposal$/.test(req.url || '')) {
        // Phase 4 (Spec B "Mandatory user discount"): der Anbieter bestaetigt je
        // Lead, ob ein Angebot erstellt und der 10 %-Rabatt ausgewiesen wurde.
        // Eine Zeile je Buchung, Korrektur per Upsert, Historie im Protokoll.
        const parts = (req.url || '').split('/');
        const providerKey = parts[4]; const bookingId = parts[6];
        res.setHeader('x-correlation-id', correlationId);
        let prBody = '';
        req.on('data', (chunk: any) => prBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(prBody || '{}');
                if (typeof d.proposal_issued !== 'boolean' || typeof d.discount_shown !== 'boolean') {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'proposal_issued and discount_shown (boolean) required', correlationId }));
                    return;
                }
                if (d.discount_shown && !d.proposal_issued) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'A discount cannot be shown without a proposal', correlationId }));
                    return;
                }
                const rows = (await supabaseApi.select('scheduling', { id: bookingId, provider_key: providerKey }, { limit: 1 })) as any[];
                if (!rows[0]) {
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Booking not found', correlationId }));
                    return;
                }
                const now = new Date().toISOString();
                const report = {
                    booking_id: bookingId, provider_key: providerKey,
                    proposal_issued: d.proposal_issued, discount_shown: d.discount_shown,
                    discount_pct: rows[0].user_discount_pct ?? null, policy_version: rows[0].user_discount_policy_version ?? null,
                    note: typeof d.note === 'string' ? d.note.slice(0, 500) : null,
                    reported_by: authUserId, reported_at: now,
                };
                await supabaseApi.upsert('lead_proposal_reports', 'booking_id', report);
                await supabaseApi.insert('event_log', { type: 'lead_proposal_reported', payload: { bookingId, providerKey, proposalIssued: d.proposal_issued, discountShown: d.discount_shown, by: authUserId } });
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, proposal: { proposal_issued: d.proposal_issued, discount_shown: d.discount_shown, reported_at: now }, correlationId }));
            } catch {
                structuredLog('error', 'Proposal report failed', { correlationId, errorCode: 'ERR_PROPOSAL', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Proposal report failed', correlationId }));
            }
        });
    } else if (req.method === 'POST' && /^\/api\/v1\/provider\/[a-z0-9-]+\/billing\/recheck$/.test(req.url || '')) {
        // ADR-0008 A2: das gescheiterte Zahlungsmittel auf Anstoss des Anbieters
        // pruefen (SetupIntent, kein Geld). Bestaetigt Stripe es, faellt
        // `payment_failed` weg. Hoechstens drei Pruefungen in 24 h.
        const providerKey = (req.url || '').split('/')[4];
        res.setHeader('x-correlation-id', correlationId);
        const send = (status: number, body: Record<string, unknown>) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ...body, correlationId })); };
        try {
            if (!isStripeConfigured()) { send(503, { errorCode: 'STRIPE_NOT_CONFIGURED', message: 'Stripe is not connected yet' }); return; }
            const r = await recheckPaymentMethod(providerKey, authUserId);
            const readiness = (x: any) => x ? { ready: x.ready, reasons: x.reasons, synced_at: x.syncedAt, payment_method: x.paymentMethodLabel } : null;
            switch (r.result) {
                case 'not_found': send(404, { errorCode: 'NOT_FOUND', message: 'Provider not found' }); return;
                case 'rate_limited': send(429, { errorCode: 'RECHECK_LIMIT', message: 'Too many checks — try again later', retry_after: r.retryAfter }); return;
                case 'stripe_error': send(502, { errorCode: 'STRIPE_ERROR', message: 'The payment service did not respond right now. Please try again in a moment.' }); return;
                case 'declined': case 'needs_action': send(200, { ok: true, result: r.result, reason: r.reason }); return;
                default: send(200, { ok: true, result: r.result, readiness: readiness(r.readiness) });
            }
        } catch (err) {
            structuredLog('error', 'Payment method recheck failed', { correlationId, errorCode: 'ERR_RECHECK', severity: 'error', route: req.url, detail: err instanceof Error ? err.message : String(err) } as any);
            send(500, { errorCode: 'INTERNAL', message: 'The card could not be rechecked right now. Nothing was changed — please try again in a moment.' });
        }
    } else if (req.method === 'POST' && /^\/api\/v1\/provider\/[a-z0-9-]+\/billing\/sync$/.test(req.url || '')) {
        // Phase 4: Zahlungsbereitschaft aus Stripe und Datenbank neu berechnen —
        // beim Rueckweg aus dem Portal und auf Knopfdruck. Nie im Buchungspfad.
        const providerKey = (req.url || '').split('/')[4];
        res.setHeader('x-correlation-id', correlationId);
        try {
            if (!isStripeConfigured()) {
                res.writeHead(503, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'STRIPE_NOT_CONFIGURED', message: 'Stripe is not connected yet', correlationId }));
                return;
            }
            const r = await syncBillingReadiness(providerKey);
            if (!r) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, readiness: { ready: r.ready, reasons: r.reasons, synced_at: r.syncedAt, payment_method: r.paymentMethodLabel, changed: r.changed }, correlationId }));
        } catch (err) {
            // Die Stripe-Meldung gehoert ins Log, nicht auf den Draht: ein
            // fehlendes Recht am Restricted Key (permission_error) ist sonst
            // von einem Netzfehler nicht zu unterscheiden (Befund 2026-10-04).
            const detail = err instanceof StripeError ? { stripeStatus: err.status, stripeCode: err.code, stripeType: err.type, detail: err.message } : { detail: err instanceof Error ? err.message : String(err) };
            structuredLog('error', 'Billing sync failed', { correlationId, errorCode: 'ERR_BILLING_SYNC', severity: 'error', route: req.url, ...detail });
            res.writeHead(502, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'STRIPE_ERROR', message: 'The payment service did not respond right now. Please try again in a moment.', correlationId }));
        }
    } else if (req.method === 'GET' && /^\/api\/v1\/provider\/[a-z0-9-]+\/bookings$/.test(req.url || '')) {
        // Matchmaking v2: the provider's paid leads (bookings). The dossier —
        // user identity + intake message — is included from booking time
        // (spec §11 P7: charged at booking, value delivered immediately).
        const providerKey = (req.url || '').split('/')[4];
        res.setHeader('x-correlation-id', correlationId);
        try {
            const rows = (await supabaseApi.select('scheduling', { provider_key: providerKey }, { order: 'slot_start.desc', limit: 100 })) as any[];
            const attPolicy = await loadAttendancePolicy();
            const nowIso = new Date().toISOString();
            const users = (await supabaseApi.select('users', {})) as any[];
            const byId: Record<string, any> = {};
            users.forEach((u: any) => { byId[u.id] = u; });
            // Canvas-Wahl 2 V1 (2026-10-01): die Firma kommt aus der Anfrage des
            // Nutzers an DIESEN Anbieter (structured_answers.company), dazu
            // Bereich und Markt als Thema. Vorher riet das UI die Firma aus der
            // E-Mail-Domain. Die Buchung hat die Identitaet bereits freigegeben
            // (Dossier-Regel); ohne Anfrage oder ohne Angabe bleibt sie null —
            // das UI schreibt dann "Firma nicht angegeben", nie eine Domain.
            const engagements = (await supabaseApi.select('engagement_requests', { provider_key: providerKey }, { order: 'created_at.desc', limit: 200 })) as any[];
            const anfrageVon: Record<string, any> = {};
            for (const e of engagements) {
                if (!e.user_id) continue;
                const bisher = anfrageVon[e.user_id];
                // Neueste Anfrage gewinnt; eine aeltere fuellt nur eine fehlende Firma.
                if (!bisher) anfrageVon[e.user_id] = e;
                else if (!bisher.structured_answers?.company && e.structured_answers?.company) anfrageVon[e.user_id] = { ...bisher, structured_answers: { ...bisher.structured_answers, company: e.structured_answers.company } };
            }
            // Phase 4: je Lead, was er gekostet hat (Spec B "standard fee,
            // discount, final charge") und die 10 % fuer den Nutzer samt
            // Selbstauskunft des Anbieters.
            const ledgerIds = rows.map((b: any) => b.lead_ledger_id).filter(Boolean);
            const ledgerRows = (await Promise.all(ledgerIds.map((id: string) => supabaseApi.select('provider_lead_ledger', { id }, { limit: 1 }) as Promise<any[]>))).flat();
            const eventRows = (await Promise.all(ledgerIds.map((id: string) => supabaseApi.select('provider_lead_ledger_payment_events', { ledger_id: id }, { order: 'created_at.asc', limit: 20 }) as Promise<any[]>))).flat();
            const reports = (await supabaseApi.select('lead_proposal_reports', { provider_key: providerKey }, { limit: 500 })) as any[];
            const ledgerById: Record<string, any> = {}; ledgerRows.forEach((l: any) => { ledgerById[l.id] = l; });
            const reportByBooking: Record<string, any> = {}; reports.forEach((r: any) => { reportByBooking[r.booking_id] = r; });
            // Lead-Bewertung (wie Punkt 1 beim Nutzer): ob der Anbieter den
            // Lead schon bewertet hat, kommt vom Server. Vorher kannte das nur
            // der Speicher der Seite — nach dem Neuladen standen die Sterne
            // wieder da. Scheitert der Abgleich, bleiben die Termine lesbar;
            // der Server antwortet dann ALREADY_REVIEWED, und die Seite sagt es.
            const reviewedByProvider = new Set<string>();
            try {
                const revs = (await supabaseApi.select('reviews', { provider_key: providerKey, from_role: 'provider' }, { limit: 1000 })) as any[];
                for (const r of revs) if (r.booking_id) reviewedByProvider.add(r.booking_id);
            } catch {
                structuredLog('warn', 'Provider reviewed flag lookup failed', { correlationId, errorCode: 'ERR_PROVIDER_BOOKINGS_REVIEWED', severity: 'warn', route: req.url });
            }
            const bookings = rows.map((b: any) => {
                const anfrage = b.user_id ? anfrageVon[b.user_id] : undefined;
                const company = typeof anfrage?.structured_answers?.company === 'string' ? anfrage.structured_answers.company.trim() : '';
                const l = b.lead_ledger_id ? ledgerById[b.lead_ledger_id] : null;
                const rep = reportByBooking[b.id];
                return {
                    id: b.id,
                    slot_start: b.slot_start,
                    slot_end: b.slot_end,
                    status: b.status,
                    lead_charged: !!b.lead_charged,
                    // B1: nur, was der Nutzer bestaetigt hat (shared_snapshot); aeltere
                    // Buchungen ohne Schnappschuss nur nach shared_fields. Und nur nach
                    // der Freigabe: ohne Audit der Offenlegung keine Daten (disclosure.ts).
                    ...(b.shared_released_at
                        ? providerSharedView(b, { email: b.user_id && byId[b.user_id] ? byId[b.user_id].email : null, company: company || null })
                        : { user_email: null, user_company: null, message: null }),
                    // released · pending (folgt, der Abgleich gibt frei) · withheld
                    // (storniert vor der Freigabe — kommt nicht mehr).
                    disclosure: b.shared_released_at ? 'released' : b.sharing_confirmed_at && b.status !== 'cancelled' ? 'pending' : 'withheld',
                    // Thema des Leads: was gebucht und berechnet wurde (Ledger), nicht
                    // die juengste Anfrage des Nutzers an diesen Anbieter — die kann
                    // ein ganz anderes Thema sein (Testlauf Phase 4, 2026-10-09:
                    // USt DE/NL gebucht, Karte zeigte „Company Setup · United States").
                    category: l?.area_code ?? anfrage?.category ?? null,
                    country: (Array.isArray(l?.countries) && l.countries[0]) || anfrage?.country || null,
                    countries: Array.isArray(l?.countries) && l.countries.length ? l.countries : null,
                    acknowledgement_version: b.acknowledgement_version ?? null,
                    price_snapshot: b.price_snapshot ?? null,
                    lead: l ? {
                        band: l.computed_band, standard_fee_cents: l.standard_fee_cents, discount_pct: l.discount_pct,
                        discount_sequence: l.discount_sequence ?? null, final_fee_cents: l.final_fee_cents, currency: l.currency,
                        payment_status: resolveLedgerStatus(l, eventRows.filter((e: any) => e.ledger_id === l.id)),
                        fee_enabled: l.payment_status !== 'n/a',
                    } : null,
                    user_discount_pct: b.user_discount_pct ?? null,
                    proposal: rep ? { proposal_issued: !!rep.proposal_issued, discount_shown: !!rep.discount_shown, reported_at: rep.reported_at } : null,
                    reviewed: reviewedByProvider.has(b.id),
                    ...attendanceFields(b, attPolicy, nowIso),
                };
            });
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, providerKey, bookings, correlationId }));
        } catch {
            structuredLog('error', 'Provider bookings fetch failed', { correlationId, errorCode: 'ERR_PROVIDER_BOOKINGS', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Provider bookings fetch failed', correlationId }));
        }
    } else if (req.method === 'PATCH' && /^\/api\/v1\/scheduling\/[0-9a-f-]+$/.test(req.url || '')) {
        // Cancel / mark outcome of a booking. Owner (user) or service key only.
        // Lead fee is NOT refunded on cancel/no-show (spec §11 P7 value principle).
        const bookingId = (req.url || '').split('/')[4];
        res.setHeader('x-correlation-id', correlationId);
        let patchBody = '';
        req.on('data', (chunk: any) => patchBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(patchBody || '{}');
                const status = typeof d.status === 'string' ? d.status : '';
                const newSlot = typeof d.slot_start === 'string' ? d.slot_start : '';
                const action = d.action === 'dispute' ? 'dispute' : '';
                if (!action && !newSlot && !['cancelled', 'completed', 'no_show'].includes(status)) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'status must be cancelled|completed|no_show, or slot_start for a reschedule', correlationId }));
                    return;
                }
                const rows = (await supabaseApi.select('scheduling', { id: bookingId }, { limit: 1 })) as any[];
                const b = rows[0];
                if (!b) {
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Booking not found', correlationId }));
                    return;
                }
                if (!authViaApiKey && (!authUserId || b.user_id !== authUserId)) {
                    void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'booking', target: String(b.id), status: 403, correlationId });
                    res.writeHead(403, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Not your booking', correlationId }));
                    return;
                }
                // Phase 5: Widerspruch gegen einen gemeldeten Nutzer-No-Show,
                // binnen attendance_policy.dispute_hours. Entscheidet der Admin.
                if (action === 'dispute') {
                    const r = await openDispute(b, typeof d.note === 'string' ? d.note.slice(0, 500) : null, authUserId, correlationId);
                    if (!r.ok) {
                        res.writeHead(r.status, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ errorCode: r.code, message: r.message, correlationId }));
                        return;
                    }
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: true, id: bookingId, dispute_status: 'open', dispute_open_until: r.until, correlationId }));
                    return;
                }
                // Reschedule path: move a confirmed booking to a new slot. Same
                // lead — the fee was charged at booking and is NOT charged again.
                // Phase 5: nach No-Show oder Plattformfehler ist dasselbe eine
                // NEUBUCHUNG in der Frist (neue Zeile am selben Lead, Spec B 4);
                // ein bestaetigter Termin laesst sich hoechstens
                // attendance_policy.reschedule_limit mal verschieben.
                if (newSlot) {
                    const attPolicy = await loadAttendancePolicy();
                    const rebookOpen = (b.status === 'no_show' || b.status === 'cancelled') && !!b.rebook_deadline && !b.credit_decided_at
                        && new Date().toISOString().slice(0, 10) <= String(b.rebook_deadline);
                    if (b.status !== 'confirmed' && !rebookOpen) {
                        res.writeHead(409, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ errorCode: 'CONFLICT', message: 'Only confirmed bookings can be rescheduled', correlationId }));
                        return;
                    }
                    if (!rebookOpen && !rescheduleAllowed(b, attPolicy)) {
                        res.writeHead(409, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ errorCode: 'RESCHEDULE_LIMIT', message: 'This appointment has been moved as often as possible — please cancel and book again', limit: attPolicy.rescheduleLimit, correlationId }));
                        return;
                    }
                    const start = new Date(newSlot);
                    if (isNaN(start.getTime()) || start.getTime() <= Date.now()) {
                        res.writeHead(400, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'slot_start must be a future ISO timestamp', correlationId }));
                        return;
                    }
                    const clash = (await supabaseApi.select('scheduling', { provider_key: b.provider_key, status: 'confirmed', slot_start: start.toISOString() }, { limit: 1 })) as any[];
                    if (clash[0] && clash[0].id !== bookingId) {
                        res.writeHead(409, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ errorCode: 'SLOT_TAKEN', message: 'Slot already booked', correlationId }));
                        return;
                    }
                    const end = new Date(start.getTime() + 30 * 60 * 1000);
                    if (rebookOpen) {
                        const row = await rebookWithoutFee(b, start.toISOString(), authUserId);
                        (async () => {
                            const members = (await supabaseApi.select('provider_members', { provider_key: b.provider_key }, { limit: 20 })) as Array<{ user_id: string }>;
                            for (const m of members) {
                                await notify({ to: m.user_id, actor: authUserId, type: 'booking_created', subject: 'booking', subjectId: String(row?.id),
                                    payload: { providerKey: b.provider_key, slot: start.toISOString() }, dedupeKey: `booking_created:${String(row?.id)}:${m.user_id}` });
                            }
                            const provs = (await supabaseApi.select('providers', { provider_key: b.provider_key }, { limit: 1 })) as any[];
                            await sendBookingMail({ to: provs[0]?.contact_email ?? null, bookingId: String(row?.id), providerKey: b.provider_key, slotIso: start.toISOString(), locale: await providerLocale(supabaseApi, b.provider_key, provs[0]?.languages), correlationId, fee: isTestProvider(provs[0]) ? 'test' : 'none', providerName: provs[0]?.name ?? null });
                            await mailBookingUser({ userId: b.user_id, kind: 'confirmed', bookingId: String(row?.id), providerKey: b.provider_key, slotIso: start.toISOString(), timeZone: req.headers['x-client-timezone'], companyName: authUserId === b.user_id ? authCompany : null, correlationId });
                        })().catch(() => { /* im Mailer protokolliert */ });
                        res.writeHead(201, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ ok: true, id: row?.id, status: 'confirmed', slot_start: start.toISOString(), slot_end: end.toISOString(), rebooked_from: bookingId, correlationId }));
                        return;
                    }
                    await supabaseApi.update('scheduling', { id: bookingId }, { slot_start: start.toISOString(), slot_end: end.toISOString(), reschedule_count: Number(b.reschedule_count ?? 0) + 1, updated_at: new Date().toISOString() });
                    await supabaseApi.insert('event_log', { type: 'booking_rescheduled', payload: { bookingId, providerKey: b.provider_key, userId: b.user_id, from: b.slot_start, to: start.toISOString() } });
                    // Der Kalendereintrag muss mitwandern. Sonst steht beim
                    // Anbieter weiter die alte Uhrzeit, und die Mail unten
                    // widerspricht seinem eigenen Kalender.
                    (async () => {
                        const provRows = (await supabaseApi.select('providers', { provider_key: b.provider_key }, { limit: 1 })) as any[];
                        const ref = calendarRefFor(provRows[0], b);
                        if (!ref) return;
                        const ok = await updateEventTime(ref.grantId, ref.calendarId, ref.eventId, Math.floor(start.getTime() / 1000), Math.floor(end.getTime() / 1000));
                        if (!ok) await supabaseApi.insert('event_log', { type: 'calendar_event_move_failed', payload: { bookingId, providerKey: b.provider_key, to: start.toISOString() } }).catch(() => {});
                    })().catch(() => { /* Kalender darf das Verschieben nicht kippen */ });
                    // `actor` gesetzt: wer selbst verschiebt, bekommt keine
                    // Nachricht darueber. Uebrig bleibt der Fall, dass jemand
                    // anderes den Termin bewegt hat.
                    await notify({
                        to: b.user_id, actor: authUserId, type: 'booking_rescheduled',
                        subject: 'booking', subjectId: bookingId,
                        payload: { providerRef: await refOf(b.provider_key), from: b.slot_start, to: start.toISOString() },
                    });
                    // Partner-Glocke: Wer neu bucht, landet dort (booking_created) —
                    // wer verschiebt, bisher nicht, nur per Mail (Testlauf 2026-10-11).
                    await notifyProviderMembers(b.provider_key, authUserId, 'booking_rescheduled', bookingId,
                        { providerKey: b.provider_key, from: b.slot_start, slot: start.toISOString() }, `booking_rescheduled:${bookingId}:${start.toISOString()}`);
                    // Notify the provider (fire-and-forget, in their language):
                    // the user moved the slot, the provider's calendar must not
                    // silently drift. Delivery problems are events, not errors.
                    (async () => {
                        const provs = (await supabaseApi.select('providers', { provider_key: b.provider_key }, { limit: 1 })) as any[];
                        await sendRescheduleMail({
                            to: provs[0]?.contact_email ?? null,
                            bookingId,
                            providerKey: b.provider_key,
                            fromIso: b.slot_start,
                            toIso: start.toISOString(),
                            locale: await providerLocale(supabaseApi, b.provider_key, provs[0]?.languages),
                            correlationId,
                        });
                        await mailBookingUser({ userId: b.user_id, kind: 'rescheduled', bookingId, providerKey: b.provider_key, slotIso: start.toISOString(), fromIso: b.slot_start, timeZone: req.headers['x-client-timezone'], correlationId });
                    })().catch(() => { /* logged inside the mailer */ });
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: true, id: bookingId, status: b.status, slot_start: start.toISOString(), slot_end: end.toISOString(), correlationId }));
                    return;
                }
                const jetzt = new Date().toISOString();
                // Nutzer-Absage wie ein Nutzer-No-Show (Entscheidung 2026-10-11,
                // ADR-0007 Ergaenzung): 14 Tage Neubuchung beim selben Anbieter,
                // danach 30 % Guthaben fuer den Anbieter — der Waechter entscheidet.
                // Nur fuer eine bestaetigte Buchung mit Lead-Gebuehr; no_show_by
                // bleibt leer, damit die Absage nirgends als No-Show zaehlt und
                // kein Widerspruchsweg entsteht. Keine Erinnerungen an den Nutzer:
                // er hat sich bewusst entschieden.
                const absageMitFrist = status === 'cancelled' && !authViaApiKey && b.status === 'confirmed' && !!b.lead_ledger_id;
                const fristFelder = absageMitFrist
                    ? { rebook_deadline: rebookDeadline(jetzt, (await loadAttendancePolicy(jetzt.slice(0, 10))).rebookDays), rebook_reminders_sent: 0 }
                    : {};
                // Wer abgesagt hat, wird mitgeschrieben. Ohne diese Spalte ist
                // eine Absage des Mandanten von einer des Anbieters nicht zu
                // unterscheiden — und damit jede Auswertung darueber Raterei
                // (Migration 20260831000001).
                await supabaseApi.update('scheduling', { id: bookingId }, {
                    status, updated_at: jetzt,
                    ...(status === 'cancelled'
                        // Diese Route gehoert dem Mandanten (403 oben, wenn die
                        // Buchung nicht seine ist). Der Server-Key handelt im
                        // Auftrag des Betriebs, nicht des Anbieters.
                        ? { cancelled_by: authViaApiKey ? 'system' : 'user', cancelled_at: jetzt }
                        : {}),
                    ...fristFelder,
                });
                const evType = status === 'cancelled' ? 'user_cancelled' : status === 'no_show' ? 'no_show' : 'outcome_check';
                await supabaseApi.insert('event_log', { type: evType, payload: { bookingId, providerKey: b.provider_key, userId: b.user_id, status } });
                // Phase 5: no_show aus dieser Route heisst "der Anbieter kam nicht"
                // — Vorfall statt Guthaben (Spec B "provider no-show").
                // B13: der Nutzer meldet, dass der Anbieter fehlte. Der Statuswechsel
                // steht; faellt der Vorfall danach aus (Zeile, Benachrichtigung,
                // Serienpruefung), bleibt die 200 — aber die Luecke wird sichtbar,
                // statt in einem leeren catch zu verschwinden.
                if (status === 'no_show') {
                    await recordProviderNoShow({ ...b, id: bookingId }, authUserId, correlationId).catch(async (err) => {
                        structuredLog('error', 'Provider no-show could not be recorded', { correlationId, errorCode: 'ERR_PROVIDER_NO_SHOW', severity: 'error', bookingId, providerKey: b.provider_key, detail: String(err).slice(0, 200) } as any);
                        await supabaseApi.insert('event_log', { type: 'provider_no_show_record_failed', payload: { bookingId, providerKey: b.provider_key, userId: b.user_id, error: String(err).slice(0, 200) } })
                            .catch((e) => structuredLog('error', 'event_log insert failed', { correlationId, errorCode: 'ERR_EVENT_LOG', severity: 'error', type: 'provider_no_show_record_failed', detail: String(e).slice(0, 200) } as any));
                    });
                }
                if (status === 'cancelled') {
                    // Bis hierher blieb der Termin im Anbieterkalender stehen:
                    // abgesagt im System, gebucht im Kalender. Derselbe Fehler
                    // wie 2026-08-31 bei der fehlenden Absage-Mail, eine Ebene
                    // tiefer — der Anbieter haelt den Slot frei fuer nichts.
                    (async () => {
                        const provRows = (await supabaseApi.select('providers', { provider_key: b.provider_key }, { limit: 1 })) as any[];
                        const ref = calendarRefFor(provRows[0], b);
                        if (!ref) return;
                        const ok = await cancelEvent(ref.grantId, ref.calendarId, ref.eventId);
                        if (ok) await supabaseApi.update('scheduling', { id: bookingId }, { nylas_event_id: null }).catch(() => {});
                        else await supabaseApi.insert('event_log', { type: 'calendar_event_cancel_failed', payload: { bookingId, providerKey: b.provider_key, eventId: ref.eventId } }).catch(() => {});
                    })().catch(() => { /* Absage gilt auch ohne Kalender */ });
                    await notify({
                        to: b.user_id, actor: authUserId, type: 'booking_cancelled',
                        subject: 'booking', subjectId: bookingId,
                        payload: { providerRef: await refOf(b.provider_key), from: b.slot_start },
                    });
                    // Partner-Glocke: dieselbe Luecke wie beim Verschieben — die Absage
                    // kam nur als Mail, die Glocke zeigte weiter die Buchung.
                    await notifyProviderMembers(b.provider_key, authUserId, 'booking_cancelled', bookingId,
                        { providerKey: b.provider_key, slot: b.slot_start }, `booking_cancelled:${bookingId}`);
                    // Der Anbieter erfuhr bis 2026-08-31 GAR NICHTS von einer
                    // Absage — der Verschieben-Pfad mailte, dieser nicht. Er
                    // behielt den Termin im Kalender und erschien zum Gespraech.
                    // Wie beim Verschieben: nebenlaeufig, Zustellprobleme sind
                    // Ereignisse im Protokoll und keine Fehler der Route.
                    (async () => {
                        const provs = (await supabaseApi.select('providers', { provider_key: b.provider_key }, { limit: 1 })) as any[];
                        await sendCancellationMail({
                            to: provs[0]?.contact_email ?? null,
                            bookingId,
                            providerKey: b.provider_key,
                            slotIso: b.slot_start,
                            locale: await providerLocale(supabaseApi, b.provider_key, provs[0]?.languages),
                            correlationId,
                            fee: await cancellationFeeState(b, provs[0]),
                        });
                        await mailBookingUser({ userId: b.user_id, kind: 'cancelled', bookingId, providerKey: b.provider_key, slotIso: b.slot_start, timeZone: req.headers['x-client-timezone'], correlationId });
                    })().catch(() => { /* im Mailer protokolliert */ });
                }
                // Outcome "completed" feeds the quality score (spec §6): bump the
                // provider's completed_count used in the anonymous listing card.
                if (status === 'completed') {
                    try {
                        const provs = (await supabaseApi.select('providers', { provider_key: b.provider_key }, { limit: 1 })) as any[];
                        if (provs[0]) await supabaseApi.update('providers', { provider_key: b.provider_key }, { completed_count: (provs[0].completed_count || 0) + 1 });
                    } catch { /* aggregate update must not break the outcome */ }
                }
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, id: bookingId, status, correlationId }));
            } catch {
                structuredLog('error', 'Booking patch failed', { correlationId, errorCode: 'ERR_BOOKING_PATCH', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Booking patch failed', correlationId }));
            }
        });
    } else if (req.method === 'GET' && /^\/api\/v1\/acknowledgement(\?|$)/.test(req.url || '')) {
        // Phase 4: der Text, den der Nutzer vor der Buchung bestaetigt, mit
        // Fassung und der Liste der geteilten Felder. Oeffentlich — er steht
        // ohnehin auf dem Bildschirm, bevor jemand bucht.
        res.setHeader('x-correlation-id', correlationId);
        try {
            const lang = (new URL(req.url || '/', 'http://x').searchParams.get('lang') || 'en').slice(0, 2).toLowerCase();
            const rows = (await supabaseApi.select('booking_acknowledgements', {}, { limit: 100 })) as any[];
            const ack = currentAcknowledgement(rows, lang);
            const policies = (await supabaseApi.select('user_discount_policy', {}, { limit: 50 })) as any[];
            const today = new Date().toISOString().slice(0, 10);
            const policy = policies.filter((r) => String(r.effective_from) <= today).sort((a, b) => b.version - a.version)[0] ?? null;
            if (!ack) {
                res.writeHead(503, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'ACKNOWLEDGEMENT_MISSING', message: 'No booking acknowledgement is configured', correlationId }));
                return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                ok: true, version: ack.version, language: ack.language, body: ack.body, shared_fields: ack.shared_fields,
                user_discount: policy ? { pct: policy.pct, policy_version: policy.version, recurring_treatment: policy.recurring_treatment } : null,
                // B1 (Schritt 4): mit Login die Werte, die beim Buchen festgehalten
                // werden — der Dialog zeigt genau diese, nicht eine eigene Quelle.
                shared_preview: authUserId ? sharedPreview(ack.shared_fields ?? [], { email: authEmail, company: authCompany }) : null,
                correlationId,
            }));
        } catch {
            structuredLog('error', 'Acknowledgement fetch failed', { correlationId, errorCode: 'ERR_ACK', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Acknowledgement fetch failed', correlationId }));
        }
    } else if (req.method === 'POST' && req.url === '/api/v1/scheduling') {
        // Phase 4 (Spec B "Booking confirmation and data handover", ADR-0005):
        // Bestaetigung mit Fassung → Preis-Snapshot → Band + Rabatt → Belastung
        // der Anbieterkarte → ERST DANN die Buchung mit Offenlegung. Scheitert
        // die Belastung, gibt es keine Buchung, keinen Namen, keinen Slot-
        // Verlust; der Nutzer liest einen neutralen Satz, der Anbieter den
        // Grund. Reihenfolge und Fehlerzweige: leadCharge.ts.
        res.setHeader('x-correlation-id', correlationId);
        if (!authUserId) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'UNAUTHORIZED', message: 'Login required to book', correlationId }));
        } else {
            let schedBody = '';
            req.on('data', (chunk: any) => schedBody += chunk.toString());
            req.on('end', async () => {
                const fail = (status: number, errorCode: string, message: string, extra: Record<string, unknown> = {}) => {
                    res.writeHead(status, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode, message, ...extra, correlationId }));
                };
                try {
                    const d = JSON.parse(schedBody || '{}');
                    const ref = typeof d.public_ref === 'string' ? d.public_ref : '';
                    const slotStart = typeof d.slot_start === 'string' ? d.slot_start : '';
                    const ackVersion = typeof d.acknowledgement_version === 'string' ? d.acknowledgement_version.slice(0, 40) : '';
                    const lang = typeof d.language === 'string' ? d.language.slice(0, 2).toLowerCase() : 'en';
                    if (!ref || Number.isNaN(Date.parse(slotStart))) {
                        fail(400, 'VALIDATION_ERROR', 'public_ref and slot_start (ISO) required'); return;
                    }
                    if (Date.parse(slotStart) < Date.now()) { fail(400, 'VALIDATION_ERROR', 'slot_start is in the past'); return; }
                    if (!ackVersion) { fail(400, 'VALIDATION_ERROR', 'acknowledgement_version required'); return; }
                    // B8: der Schluessel des Versuchs. Optional (alte Clients, Enterprise-API).
                    const requestKey = typeof d.request_id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(d.request_id) ? d.request_id : null;
                    if (d.request_id !== undefined && !requestKey) { fail(400, 'VALIDATION_ERROR', 'request_id must be 8–64 characters [A-Za-z0-9_-]'); return; }

                    const p = await resolveRef(ref);
                    const view = p ? await matchableRows(p.provider_key, process.env.MATCH_TEST_MODE === '1' && authIsTestAccount) : [];
                    if (!p || !view.length) { fail(404, 'NOT_FOUND', 'Provider not found'); return; }
                    // Buchbar heisst matchbar UND zahlungsbereit (Spec A §21.1). Das
                    // Gate sperrt die Buchung, nie das Matching (§14).
                    // B14: der Nutzer-Draht nennt den Zahlungszustand des Anbieters
                    // nicht — ein neutraler Code, dieselbe Lage wie bei einer Pause.
                    // Fiktive Testprofile brauchen keine Zahlungsbereitschaft: sie werden nie belastet.
                    if (!isTestProvider(p) && !view.some((r: any) => r.bookable_chargeable)) {
                        fail(409, 'PROVIDER_NOT_BOOKABLE', 'This provider cannot take bookings at the moment'); return;
                    }
                    // Pausiert (C2): etwa aus einem alten Tab. Fuer den Nutzer dieselbe
                    // neutrale Lage wie PROVIDER_NOT_BOOKABLE — mit anderen Anbietern.
                    if (isPaused(p)) { fail(409, 'PROVIDER_PAUSED', 'This provider is not taking new bookings right now'); return; }
                    // Phase 6: Buchungspause (§24) sperrt die Buchung — nie das
                    // Matching. Derselbe neutrale Fehler: der Nutzer erfaehrt keinen Grund.
                    const gate = bookingOpen({ availability: (p as any).availability, booking_paused_at: (p as any).booking_paused_at });
                    if (!gate.open) { fail(409, gate.reason === 'paused' ? 'BOOKING_PAUSED' : 'PROVIDER_UNAVAILABLE', 'This provider cannot take bookings at the moment'); return; }
                    const providerKey = p.provider_key as string;

                    // B8: Wiederholung desselben Versuchs (Netz weg nach der Antwort,
                    // Doppelklick). Steht die Buchung schon, bekommt der Client
                    // dieselbe Antwort noch einmal — keine zweite Zeile, keine
                    // zweite Belastung. Laeuft der Zwilling noch, 409 ohne Stripe.
                    if (requestKey) {
                        const seen = await lookupRequest(authUserId, requestKey);
                        if (seen.kind === 'booked') {
                            const b = seen.booking;
                            const snap = b.shared_snapshot ?? null;
                            res.writeHead(201, { 'Content-Type': 'application/json' });
                            res.end(JSON.stringify({
                                ok: true,
                                replay: true,
                                booking: {
                                    id: b.id, public_ref: ref, slot_start: b.slot_start, slot_end: b.slot_end, status: b.status,
                                    acknowledgement_version: b.acknowledgement_version, shared_fields: b.shared_fields ?? [],
                                    user_discount: b.user_discount_pct != null ? { pct: b.user_discount_pct, policy_version: b.user_discount_policy_version ?? null } : null,
                                    rebooked_from: b.rebooked_from ?? null,
                                    topic: snap?.topic ?? null,
                                    shared_snapshot: snap,
                                },
                                provider_identity: { name: p.name, website_url: p.website_url ?? null, contact_email: p.contact_email ?? null },
                                correlationId,
                            }));
                            return;
                        }
                        if (seen.kind === 'in_progress') {
                            fail(409, 'BOOKING_IN_PROGRESS', 'This booking is already being processed. Please wait a moment.'); return;
                        }
                    }

                    // Geschlossene Beta: keine Buchung ohne die geltende Beta-Vereinbarung
                    // (Entscheidungen 15.10. und 23.11.2026). Die Oberflaeche fragt vor dem
                    // Workspace und vor /results; diese Pruefung ist das Netz fuer alte
                    // Tabs und fuer den Fall, dass das Gate dort offen ausfaellt. Sie steht
                    // nach der Wiederholungs-Pruefung, damit eine schon angelegte Buchung
                    // weiter zurueckkommt. Ein Lesefehler landet im catch unten: lieber
                    // keine Buchung als eine ohne Blatt.
                    const beta = await betaAgreementState(authUserId as string, lang);
                    if (beta.required) {
                        fail(409, 'AGREEMENT_REQUIRED', 'The beta agreement must be accepted before booking', { agreement: 'beta', current_version: beta.current_version }); return;
                    }

                    // Die Fassung, die der Nutzer gesehen hat, muss die gueltige sein.
                    const ackRows = (await supabaseApi.select('booking_acknowledgements', {}, { limit: 100 })) as any[];
                    const ack = currentAcknowledgement(ackRows, lang);
                    if (!ack) { fail(503, 'ACKNOWLEDGEMENT_MISSING', 'No booking acknowledgement is configured'); return; }
                    if (ack.version !== ackVersion) {
                        fail(409, 'ACKNOWLEDGEMENT_OUTDATED', 'The booking acknowledgement has changed — please read it again', { current_version: ack.version }); return;
                    }

                    // Ein bestaetigter Termin je Slot — vor der Belastung geprueft, vom
                    // Unique Index garantiert.
                    const clash = (await supabaseApi.select('scheduling', { provider_key: providerKey, status: 'confirmed', slot_start: slotStart }, { limit: 1 })) as any[];
                    if (clash.length) { fail(409, 'SLOT_TAKEN', 'This slot has just been taken'); return; }

                    // Phase 5 (Entscheidung 5, Spec B Schritt 4): derselbe Nutzer beim
                    // selben Anbieter binnen 30 Tagen oder in einer offenen
                    // Neubuchungsfrist → die Buchung haengt am bestehenden Lead,
                    // kein zweites Ledger, keine zweite Gebuehr.
                    const attPolicy = await loadAttendancePolicy();
                    const ownBookings = (await supabaseApi.select('scheduling', { user_id: authUserId, provider_key: providerKey }, { limit: 200 })) as any[];
                    const linkedRoot = findRecentLead({ bookings: ownBookings, userId: authUserId, providerKey, nowIso: new Date().toISOString(), windowDays: attPolicy.sameUserWindowDays }) as any;

                    // Opportunity aus der Sitzung des Nutzers, begrenzt auf das Angebot.
                    let session: { country?: string | null; categories?: string[] | null; markets?: string[] | null } | null = null;
                    if (typeof d.session_id === 'string' && d.session_id) {
                        const own = (await supabaseApi.select('sessions', { id: d.session_id }, { limit: 1 })) as any[];
                        if (!own[0] || own[0].user_id !== authUserId) {
                            if (own[0]) void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'session', target: String(d.session_id), status: 404, correlationId });
                            fail(404, 'NOT_FOUND', 'Session not found'); return;
                        }
                        session = own[0];
                    }
                    const opp = deriveOpportunity(view, session, d);
                    if (!opp.ok) { fail(400, opp.code, 'The booking needs the area and markets it refers to'); return; }

                    // Band, Rabatt, Policy, Snapshot — alles Konfiguration, nichts Hardcoding.
                    const [cfg, sub] = await Promise.all([loadPricingConfig(), getActiveSubscription(providerKey)]);
                    const now = new Date();
                    const cycleStart = cycleStartFor(sub, now);
                    const used = await getDiscountCounter(providerKey, cycleStart);
                    const fullQuote = quoteLeadFee(cfg, sub, opp.opp, used, now);
                    // Fiktives Testprofil: dieselbe Rechnung (Band, Betrag stehen im
                    // Ledger), aber ohne Belastung und ohne Rabattzaehler. Das Ledger
                    // fuehrt die Zeile mit payment_status 'n/a'; das Ereignis
                    // `test_booking_not_charged` haelt den Betrag fest, der faellig waere.
                    const testBooking = isTestProvider(p);
                    const quote = testBooking ? { ...fullQuote, enabled: false } : fullQuote;
                    if (sub && !quote.planVersionExact) {
                        // B4: Konfigurationsluecke, kein Normalfall — der Rabatt der juengsten
                        // Version greift, aber jemand muss sehen, dass der Katalog die
                        // gebundene Version nicht mehr fuehrt.
                        structuredLog('warn', 'Subscription plan version missing from catalog — using latest', { correlationId, errorCode: 'PLAN_VERSION_FALLBACK', severity: 'warning', providerKey, planCode: sub.planCode, planVersion: sub.planVersion, usedVersion: quote.planVersion } as any);
                        await supabaseApi.insert('event_log', { type: 'plan_version_fallback', payload: { providerKey, planCode: sub.planCode, planVersion: sub.planVersion, usedVersion: quote.planVersion } })
                            .catch((e) => structuredLog('error', 'event_log insert failed', { correlationId, errorCode: 'ERR_EVENT_LOG', severity: 'error', type: 'plan_version_fallback', detail: String(e).slice(0, 200) } as any));
                    }
                    const policies = (await supabaseApi.select('user_discount_policy', {}, { limit: 50 })) as any[];
                    const today = now.toISOString().slice(0, 10);
                    const policy = policies.filter((r) => String(r.effective_from) <= today).sort((a, b) => b.version - a.version)[0] ?? null;
                    const svcRows = (await supabaseApi.select('provider_services', { id: opp.serviceRow.service_id }, { limit: 1 })) as any[];
                    const terms = (await supabaseApi.select('provider_agreement_acceptance', { provider_key: providerKey, agreement_type: 'commercial_terms' }, { limit: 10 })) as any[];
                    const termsVersion = terms.find((t) => !t.superseded_at)?.version ?? null;
                    const snapshot = priceSnapshotFrom(opp.serviceRow, svcRows[0] ?? null, termsVersion, now);

                    // Zahlungsmittel: ohne Karte wird nichts versucht und nichts geschrieben.
                    const chargeable = quote.enabled && quote.finalFeeCents > 0;
                    let paymentMethodId: string | null = null;
                    if (chargeable && !linkedRoot) {
                        const customerId = p.stripe_customer_id ? String(p.stripe_customer_id) : null;
                        if (customerId && isStripeConfigured()) {
                            try { paymentMethodId = (await getCustomerBilling(customerId)).defaultPaymentMethodId; } catch { paymentMethodId = null; }
                        }
                        if (!customerId || !paymentMethodId) {
                            await syncBillingReadiness(providerKey).catch(() => null);
                            fail(409, 'PROVIDER_NOT_BOOKABLE', 'This provider cannot take bookings at the moment'); return;
                        }
                    }

                    // ── Ab hier wird geschrieben: Ledger → Stripe → Buchung ──
                    const charge: ChargeOutcome | { ledgerId: string; outcome: 'linked' } = linkedRoot
                        ? { ledgerId: String(linkedRoot.lead_ledger_id), outcome: 'linked' }
                        : await chargeLeadFee({
                            providerKey, userId: authUserId, quote, opp: opp.opp,
                            customerId: p.stripe_customer_id ? String(p.stripe_customer_id) : null, paymentMethodId,
                            receiptEmail: p.contact_email ?? null, correlationId, requestKey,
                        });
                    if (charge.outcome === 'duplicate') {
                        // B8: der Zwilling hat die Zeile — nichts belastet, nichts geschrieben.
                        fail(409, 'BOOKING_IN_PROGRESS', 'This booking is already being processed. Please wait a moment.'); return;
                    }
                    if (charge.outcome === 'unknown') {
                        // B1: keine verwertbare Antwort. Nicht „gescheitert" — die
                        // Karte kann belastet sein. Anbieter gesperrt, bis der
                        // Abgleich (Watcher) nachgeschaut hat; eine Erstattung, falls
                        // noetig, kommt von dort. Fuer den Nutzer: nichts gebucht,
                        // nichts zu zahlen, derselbe Anbieter ist gleich nicht
                        // waehlbar — damit nicht zweimal belastet wird.
                        await recordPaymentUnresolved({ providerKey, ledgerId: charge.ledgerId, result: charge.result, correlationId });
                        fail(502, 'BILLING_ERROR', 'The payment service did not answer. Nothing has been booked; this provider is unavailable for a short while. You can choose another provider or try later.');
                        return;
                    }
                    if (charge.outcome === 'failed') {
                        if (charge.result.kind === 'card') {
                            await recordPaymentFailure({ providerKey, ledgerId: charge.ledgerId, result: charge.result, paymentMethodId, correlationId });
                            // Neutral, ohne Decline-Code und ohne Grund (B14): das liegt
                            // nicht am Nutzer, und mehr muss er nicht wissen.
                            fail(409, 'BOOKING_NOT_COMPLETED', 'The booking could not be completed. This is not on your side — the provider has been informed.');
                        } else {
                            await supabaseApi.insert('event_log', { type: 'lead_payment_error', payload: { providerKey, ledgerId: charge.ledgerId, detail: charge.result.detail.slice(0, 200) } }).catch(() => {});
                            structuredLog('error', 'Lead charge failed at Stripe', { correlationId, errorCode: 'ERR_LEAD_CHARGE', severity: 'error', route: req.url });
                            fail(502, 'BILLING_ERROR', 'The payment service did not answer. Please try again in a moment.');
                        }
                        return;
                    }

                    const slotEnd = new Date(Date.parse(slotStart) + 30 * 60 * 1000).toISOString();
                    const sharingAt = now.toISOString();
                    // B1: genau die Werte, die der Pruefdialog gezeigt hat — aus
                    // derselben Quelle (sharedSnapshot.ts). Der Anbieter liest nur sie.
                    // Dieselbe Feldliste wie der Dialog (ack.shared_fields) — sonst
                    // haelt der Schnappschuss fest, was der Dialog nie zeigte.
                    const sharedFields: string[] = Array.isArray(ack.shared_fields) && ack.shared_fields.length ? [...ack.shared_fields] : [...SHARED_FIELDS_V1];
                    const sharedSnapshot = buildSharedSnapshot(sharedFields, {
                        email: authEmail, company: authCompany,
                        message: typeof d.message === 'string' ? d.message : null,
                        topic: opp.opp.areaCode ? { area_code: opp.opp.areaCode, countries: opp.opp.countries } : null,
                    });
                    let booking: any;
                    try {
                        const inserted = (await supabaseApi.insert('scheduling', {
                            provider_key: providerKey,
                            user_id: authUserId,
                            slot_start: slotStart,
                            slot_end: slotEnd,
                            status: 'confirmed',
                            message: typeof d.message === 'string' ? d.message.slice(0, 2000) : null,
                            lead_charged: charge.outcome === 'captured' || (charge.outcome === 'linked' && !!linkedRoot?.lead_charged),
                            // Der Nutzer sieht den Anbieter ab jetzt. Die Gegenrichtung —
                            // seine bestaetigten Daten an den Anbieter — gibt erst
                            // revealAfterAudit frei (shared_released_at, disclosure.ts).
                            identity_revealed: true,
                            rebooked_from: linkedRoot?.id ?? null,
                            service_id: opp.serviceRow.service_id ?? null,
                            price_snapshot: snapshot,
                            shared_fields: sharedFields,
                            shared_snapshot: sharedSnapshot,
                            sharing_confirmed_at: sharingAt,
                            acknowledgement_version: ack.version,
                            lead_ledger_id: charge.ledgerId,
                            user_discount_pct: policy?.pct ?? null,
                            user_discount_policy_version: policy?.version ?? null,
                        })) as any[];
                        booking = inserted?.[0];
                        if (!booking?.id) throw new Error('scheduling insert returned no row');
                    } catch (insErr) {
                        // Belastet, aber keine Buchung: erstatten und protokollieren.
                        // B2: jeder Schritt einzeln, nichts hinter `.catch(() => {})`;
                        // bleibt etwas halb, sperrt `payment_unresolved` den Anbieter
                        // und der Abgleich-Tick holt die Erstattung nach.
                        if (charge.outcome === 'captured') {
                            await reverseOrphanCharge({ providerKey, ledgerId: charge.ledgerId, paymentIntentId: charge.paymentIntentId, reason: 'booking insert failed', correlationId });
                        }
                        const dup = /23505|duplicate|unique/i.test(String(insErr));
                        if (dup) fail(409, 'SLOT_TAKEN', 'This slot has just been taken');
                        else { structuredLog('error', 'Scheduling insert failed after charge', { correlationId, errorCode: 'ERR_SCHEDULING', severity: 'error', route: req.url }); fail(500, 'INTERNAL', 'Scheduling create failed'); }
                        return;
                    }

                    if (quote.enabled && !linkedRoot) {
                        // B9: die Datenbank zaehlt — atomar, ohne Read-before-write. Zwei
                        // parallele Buchungen koennen so den Zaehler nicht mehr um eins zu
                        // niedrig hinterlassen. (Welche Rabattstufe DIESE Buchung bekam,
                        // stand schon fest, als die Belastung lief — das bleibt.) Ein
                        // Fehler hier kippt die Buchung nicht, aber er wird gesehen.
                        const step = Math.max(0, quote.counterUsedAfter - used);
                        try {
                            await supabaseApi.rpc('increment_discount_counter', { p_provider_key: providerKey, p_cycle_start: cycleStart, p_increment: step });
                        } catch (cntErr) {
                            structuredLog('error', 'Discount counter increment failed', { correlationId, errorCode: 'ERR_DISCOUNT_COUNTER', severity: 'error', providerKey, cycleStart, step, detail: String(cntErr).slice(0, 200) } as any);
                            await supabaseApi.insert('event_log', { type: 'discount_counter_failed', payload: { providerKey, cycleStart, step, ledgerId: charge.ledgerId, error: String(cntErr).slice(0, 200) } })
                                .catch((e) => structuredLog('error', 'event_log insert failed', { correlationId, errorCode: 'ERR_EVENT_LOG', severity: 'error', type: 'discount_counter_failed', detail: String(e).slice(0, 200) } as any));
                        }
                    }
                    // Kalendereintrag beim Anbieter. BEWUSST nach dem Insert und
                    // bewusst nicht fatal: Die Buchung ist bezahlt und gilt — ein
                    // Kalender, der gerade nicht antwortet, darf sie nicht kippen.
                    // Scheitert es, steht es im event_log; der Termin fehlt dann im
                    // Kalender, nicht im System.
                    const provGrant = (p as any).nylas_grant_id as string | undefined;
                    if (nylasConfigured() && provGrant) {
                        const ev = await createEvent({
                            grantId: provGrant,
                            calendarId: ((p as any).nylas_calendar_id as string) || '',
                            title: 'CompliHub360 — Beratungstermin',
                            description: `Gebucht ueber CompliHub360. Buchung ${booking.id}.`,
                            startSec: Math.floor(Date.parse(slotStart) / 1000),
                            endSec: Math.floor(Date.parse(slotEnd) / 1000),
                        });
                        if (ev) {
                            await supabaseApi.update('scheduling', { id: booking.id }, { nylas_event_id: ev.id }).catch(() => {});
                        } else {
                            await supabaseApi.insert('event_log', { type: 'calendar_event_failed', payload: { bookingId: booking.id, providerKey, slotStart } }).catch(() => {});
                        }
                    }
                    // Offenlegung: erst das Audit (mit den Feldern, die der Nutzer
                    // bestaetigt hat), dann die Freigabe. Scheitert das Audit, bleibt
                    // der Termin bestehen; der Anbieter sieht die Daten erst, wenn
                    // runDisclosureAuditTick es nachgetragen hat (disclosure.ts).
                    await revealAfterAudit({
                        id: booking.id, provider_key: providerKey, user_id: authUserId, shared_fields: sharedFields,
                        acknowledgement_version: ack.version, sharing_confirmed_at: sharingAt,
                    }, { correlationId });
                    // B3: Die uebrigen Ereignisse sind Betriebsspuren, keine
                    // Grenzuebertritte — scheitert eins, wird es geloggt, die Buchung bleibt.
                    const audit = async (type: string, payload: Record<string, unknown>) => {
                        try { await supabaseApi.insert('event_log', { type, payload }); }
                        catch (err) {
                            structuredLog('error', 'Booking audit event failed', {
                                correlationId, errorCode: 'ERR_AUDIT_EVENT', severity: 'error', route: req.url,
                                detail: `${type}: ${String(err).slice(0, 200)}`,
                            });
                        }
                    };
                    await audit('scheduling_confirmed', { bookingId: booking.id, providerKey, userId: authUserId, slotStart, ledgerId: charge.ledgerId });
                    if (testBooking) await audit('test_booking_not_charged', { bookingId: booking.id, providerKey, ledgerId: charge.ledgerId, band: fullQuote.band, wouldChargeCents: fullQuote.enabled ? fullQuote.finalFeeCents : 0, currency: fullQuote.currency });
                    if (linkedRoot) {
                        await audit('booking_linked_to_lead', { bookingId: booking.id, providerKey, userId: authUserId, ledgerId: charge.ledgerId, rootBookingId: linkedRoot.id });
                        // Eine offene Frist ist damit erfuellt — ohne Guthaben.
                        if (linkedRoot.rebook_deadline && !linkedRoot.credit_decided_at) await supabaseApi.update('scheduling', { id: linkedRoot.id }, { credit_decided_at: sharingAt }).catch(() => {});
                    } else await audit('provider_lead_charged', {
                        bookingId: booking.id, providerKey, userId: authUserId, ledgerId: charge.ledgerId,
                        band: quote.band, finalFeeCents: quote.finalFeeCents, currency: quote.currency,
                        paymentIntentId: charge.outcome === 'captured' ? charge.paymentIntentId : null, feeEnabled: quote.enabled,
                    });
                    // Der Anbieter erfaehrt es im Dashboard und per Mail; beides ohne Nutzeridentitaet im Text.
                    (async () => {
                        const members = (await supabaseApi.select('provider_members', { provider_key: providerKey }, { limit: 20 })) as Array<{ user_id: string }>;
                        for (const m of members) {
                            await notify({ to: m.user_id, actor: authUserId, type: 'booking_created', subject: 'booking', subjectId: booking.id,
                                payload: { providerKey, slot: slotStart }, dedupeKey: `booking_created:${booking.id}:${m.user_id}` });
                        }
                        await sendBookingMail({ to: p.contact_email ?? null, bookingId: booking.id, providerKey, slotIso: slotStart, locale: await providerLocale(supabaseApi, providerKey, p.languages), correlationId, fee: testBooking ? 'test' : (charge.outcome === 'captured' && chargeable ? 'charged' : 'none'), providerName: p.name ?? null });
                        await mailBookingUser({ userId: authUserId, kind: 'confirmed', bookingId: booking.id, providerKey, slotIso: slotStart, timeZone: req.headers['x-client-timezone'], companyName: authCompany, correlationId });
                    })().catch(() => { /* non-blocking */ });

                    res.writeHead(201, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        ok: true,
                        booking: {
                            id: booking.id, public_ref: ref, slot_start: slotStart, slot_end: slotEnd, status: 'confirmed',
                            acknowledgement_version: ack.version, shared_fields: sharedFields,
                            user_discount: policy ? { pct: policy.pct, policy_version: policy.version } : null,
                            rebooked_from: linkedRoot?.id ?? null,
                            // Das Thema, das der Anbieter mit der Buchung sieht
                            // (Bereich und Maerkte des Leads). Die Bestaetigung
                            // nennt es neben den shared_fields — "We have shared
                            // only the information shown in your booking
                            // confirmation" (Checklist v1.0) gilt nur, wenn es
                            // dort steht.
                            topic: { area_code: opp.opp.areaCode, countries: opp.opp.countries },
                            // B1: was geteilt wurde, Wert fuer Wert — die Bestaetigung zeigt es.
                            shared_snapshot: sharedSnapshot,
                        },
                        // Offenlegung erst jetzt (Spec B Schritt 5): Name und Kontakt nach der Belastung.
                        provider_identity: { name: p.name, website_url: p.website_url ?? null, contact_email: p.contact_email ?? null },
                        correlationId,
                    }));
                } catch (err) {
                    // Bis 23.10.2026 ohne Ursache: Die erste Beta-Testbuchung scheiterte
                    // vor der Belastung, und das Log sagte nur "create failed".
                    structuredLog('error', 'Scheduling create failed', {
                        correlationId, errorCode: 'ERR_SCHEDULING', severity: 'error', route: req.url,
                        detail: err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300),
                        at: err instanceof Error ? (err.stack ?? '').split('\n').slice(1, 4).map((l) => l.trim()).join(' | ').slice(0, 400) : undefined,
                    } as any);
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Scheduling create failed', correlationId }));
                }
            });
        }
    } else if (req.method === 'POST' && req.url === '/api/v1/reviews') {
        // Matchmaking v2 (notifications-alerts-concept §2): two-sided reviews,
        // only from real bookings. user→provider ratings update the provider's
        // aggregate rating (ranking quality factor); provider→user feeds the
        // internal lead-quality signal.
        res.setHeader('x-correlation-id', correlationId);
        if (!authUserId && !authViaApiKey) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'UNAUTHORIZED', message: 'Login required', correlationId }));
        } else {
            let revBody = '';
            req.on('data', (chunk: any) => revBody += chunk.toString());
            req.on('end', async () => {
                try {
                    const d = JSON.parse(revBody || '{}');
                    const fromRole = d.from_role === 'provider' ? 'provider' : 'user';
                    const rating = typeof d.rating === 'number' ? Math.max(0, Math.min(5, d.rating)) : null;
                    // Bewertungen tragen 0.3 des Ranking-Scores. Bis 2026-09-22
                    // nahm diese Route jede Bewertung ohne Buchung an und
                    // stempelte sie `verified: true` — damit war das Ranking
                    // kaeuflich per Fake-Account. Jetzt: nur aus einer echten,
                    // bereits stattgefundenen Buchung, nur von deren Beteiligten,
                    // einmal je Seite. Der Anbieter kommt aus der Buchung, nie
                    // aus dem Body.
                    if (typeof d.booking_id !== 'string' || !d.booking_id || rating === null) {
                        res.writeHead(400, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'booking_id and rating required', correlationId }));
                        return;
                    }
                    const booking = ((await supabaseApi.select('scheduling', { id: d.booking_id }, { limit: 1 })) as any[])[0];
                    const beteiligt = booking && (fromRole === 'user'
                        ? (authViaApiKey || booking.user_id === authUserId)
                        : await canAccessProvider({ userId: authUserId, isAdmin: authIsAdmin, viaApiKey: authViaApiKey }, booking.provider_key));
                    if (!booking || !beteiligt) {
                        if (booking) void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'booking', target: String(booking?.id), status: 404, correlationId });
                        res.writeHead(404, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Booking not found', correlationId }));
                        return;
                    }
                    const stattgefunden = booking.status !== 'cancelled'
                        && (booking.status === 'completed' || (booking.slot_start && new Date(booking.slot_start).getTime() <= Date.now()));
                    if (!stattgefunden) {
                        res.writeHead(409, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ errorCode: 'BOOKING_NOT_HELD', message: 'Reviews are possible after the consultation took place', correlationId }));
                        return;
                    }
                    const schon = (await supabaseApi.select('reviews', { booking_id: d.booking_id, from_role: fromRole }, { limit: 1 })) as any[];
                    if (schon.length) {
                        res.writeHead(409, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ errorCode: 'ALREADY_REVIEWED', message: 'This booking has already been reviewed', correlationId }));
                        return;
                    }
                    const providerKey: string = booking.provider_key;
                    const reviewBody = typeof d.body === 'string' ? d.body.slice(0, 2000) : null;
                    // P12: Bewertungen sind vor der Buchung lesbar — der Name des
                    // Anbieters darf nicht ueber den Mandanten hineinkommen. Das
                    // Lese-Netz (maskIdentity) bleibt fuer den Altbestand.
                    if (reviewBody) {
                        const prov = ((await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as any[])[0];
                        const findings = scanFields({ body: reviewBody }, identityCtx(prov));
                        if (findings.length) { identityRejection(res, correlationId, findings); return; }
                    }
                    await supabaseApi.insert('reviews', {
                        booking_id: d.booking_id,
                        provider_key: providerKey,
                        from_role: fromRole,
                        to_role: fromRole === 'user' ? 'provider' : 'user',
                        rating,
                        categories: Array.isArray(d.categories) ? d.categories : [],
                        body: reviewBody,
                        verified: true, // jetzt begruendet: an eine gehaltene Buchung gebunden
                    });
                    if (fromRole === 'user') {
                        // Aggregat nur aus buchungsgebundenen Bewertungen. Alt-Zeilen
                        // ohne booking_id zaehlen nicht mehr mit.
                        try {
                            const all = (await supabaseApi.select('reviews', { provider_key: providerKey, from_role: 'user' }, { limit: 500 })) as any[];
                            const rated = all.filter((r: any) => r.rating != null && r.booking_id);
                            if (rated.length) {
                                const avg = rated.reduce((s: number, r: any) => s + Number(r.rating), 0) / rated.length;
                                await supabaseApi.update('providers', { provider_key: providerKey }, { rating: Math.round(avg * 10) / 10 });
                            }
                        } catch { /* aggregate must not break the write */ }
                    }
                    await supabaseApi.insert('event_log', { type: 'review_submitted', payload: { providerKey, bookingId: d.booking_id, fromRole, rating } });
                    res.writeHead(201, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: true, correlationId }));
                } catch {
                    structuredLog('error', 'Review submit failed', { correlationId, errorCode: 'ERR_REVIEW', severity: 'error', route: req.url });
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Review submit failed', correlationId }));
                }
            });
        }
    } else if (req.method === 'POST' && req.url === '/api/v1/provider/intake') {
        // Matchmaking v2 (spec §10): token-gated provider intake. Providers are
        // recruited offline/B2B and submit their package via a link; vetting is a
        // manual admin step before partner_status becomes 'active'. The intake
        // token is issued server-side (admin) — verified here via x-api-key OR a
        // dedicated intake token in the body (checked against env secret).
        res.setHeader('x-correlation-id', correlationId);
        let intakeBody = '';
        req.on('data', (chunk: any) => intakeBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(intakeBody || '{}');
                const intakeToken = typeof d.intake_token === 'string' ? d.intake_token : '';
                const expected = process.env.PROVIDER_INTAKE_TOKEN || '';
                if (!authViaApiKey && (!expected || intakeToken !== expected)) {
                    res.writeHead(403, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Valid intake token required', correlationId }));
                    return;
                }
                const name = typeof d.name === 'string' ? d.name.trim() : '';
                if (!name) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', field: 'name', message: 'name required', correlationId }));
                    return;
                }
                // Punkt 3: ein Jahr von 1900 bis heute oder nichts — am Feld benannt.
                const since = readActiveSince(d.active_since);
                if (since === 'invalid') {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', field: 'active_since', message: 'active_since must be a year from 1900 to the current year, or null', correlationId }));
                    return;
                }
                const providerKey = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
                // Phase 3: Freitexte, die ein Nutzer vor der Buchung sieht, duerfen
                // keine Identitaet tragen. Gefunden wird benannt, nicht still
                // gespeichert — der Anbieter soll wissen, was er aendern muss.
                const intakeFindings = scanFields({
                    region: d.region, work_mode: d.work_mode, services: d.services, credentials: d.certifications,
                    excluded_services: d.excluded_services, pricing_table: d.pricing_table,
                }, { providerName: name, website: typeof d.website_url === 'string' ? d.website_url : null });
                if (intakeFindings.length) { identityRejection(res, correlationId, intakeFindings); return; }
                // B2B evidence for the reverse-charge invoicing (VAT brief #4):
                // validate the VAT ID against VIES and persist the verdict WITH
                // its timestamp. Fail-soft — a VIES outage must not block intake,
                // the admin sees the status during vetting either way.
                const vatRaw = typeof d.vat_id === 'string' ? d.vat_id : '';
                const vat = vatRaw ? await checkVatId(vatRaw) : null;
                await supabaseApi.insert('providers', {
                    provider_key: providerKey,
                    name,
                    website_url: d.website_url ?? null,
                    vat_id: vat?.vatId ?? null,
                    vat_id_status: vat?.status ?? null,
                    vat_id_checked_at: vat?.checkedAt ?? null,
                    billing_country: typeof d.billing_country === 'string' ? d.billing_country.toUpperCase().slice(0, 2) : (vat?.countryCode ?? null),
                    partner_status: 'inactive', // vetting gate: admin flips to 'active' after review
                    countries_supported: Array.isArray(d.countries_supported) ? d.countries_supported : [],
                    languages: Array.isArray(d.languages) ? d.languages : [],
                    categories: Array.isArray(d.categories) ? d.categories : [],
                    billing_model: ['abo', 'hourly', 'project', 'mixed'].includes(d.billing_model) ? d.billing_model : 'project',
                    pricing_table: d.pricing_table ?? null,
                    // pseudonym_label wird nicht mehr angenommen: der Titel vor der
                    // Buchung entsteht in der API (anonymity.ts).
                    region: d.region ?? null,
                    active_since: since?.value ?? null,
                    // Dossier fuer die Partnerseite: bisher zaehlte der Intake die
                    // Nachweise nur fuer das Event-Log und warf sie dann weg. Jetzt
                    // werden sie gespeichert — sonst bleibt die Karte "Qualifikation"
                    // auf der Partnerseite fuer immer leer.
                    services: Array.isArray(d.services) ? d.services : null,
                    credentials: Array.isArray(d.certifications) ? d.certifications : null,
                    excluded_services: Array.isArray(d.excluded_services) ? d.excluded_services : null,
                    work_mode: typeof d.work_mode === 'string' ? d.work_mode.slice(0, 120) : null,
                });
                await supabaseApi.insert('event_log', { type: 'provider_intake_submitted', payload: { providerKey, certifications: Array.isArray(d.certifications) ? d.certifications.length : 0, vatIdStatus: vat?.status ?? null } });
                // Kommt der Intake mit einem Login, gehoert der neue Anbieter
                // diesem Login (provider_members). Ohne Login verknuepft ein
                // Admin spaeter per POST /api/v1/admin/provider/:key/member.
                // Ein Login, der schon einem Anbieter gehoert, bekommt keinen zweiten.
                if (authUserId && !authViaApiKey) {
                    const schonMitglied = (await supabaseApi.select('provider_members', { user_id: authUserId }, { limit: 1 })) as any[];
                    if (!schonMitglied.length) {
                        await supabaseApi.insert('provider_members', { provider_key: providerKey, user_id: authUserId, role: 'owner' });
                    }
                }
                res.writeHead(201, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, provider_key: providerKey, status: 'in_review', vat_id_status: vat?.status ?? null, correlationId }));
            } catch {
                structuredLog('error', 'Provider intake failed', { correlationId, errorCode: 'ERR_INTAKE', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Provider intake failed', correlationId }));
            }
        });
    } else if (req.method === 'GET' && /^\/api\/v1\/provider\/[a-z0-9-]+\/coverage$/.test(req.url || '')) {
        // B5: current public coverage for the Add-Market drawer.
        const providerKey = (req.url || '').split('/')[4];
        try {
            const rows = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as
                Array<{ provider_key: string; name: string; countries_supported: string[]; languages: string[]; sla_target_confirm_hours: number }>;
            if (!rows[0]) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                return;
            }
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, coverage: rows[0] }));
        } catch {
            structuredLog('error', 'Coverage fetch failed', { correlationId, errorCode: 'ERR_COVERAGE', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Coverage fetch failed', correlationId }));
        }
    } else if (req.method === 'PATCH' && /^\/api\/v1\/provider\/[a-z0-9-]+\/coverage$/.test(req.url || '')) {
        // B5: add a market to the provider's coverage. New markets require a
        // 2-business-day re-verification before ranking — recorded as an event.
        const providerKey = (req.url || '').split('/')[4];
        let covBody = '';
        req.on('data', (chunk: any) => covBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(covBody || '{}');
                const country = typeof d.add_country === 'string' ? d.add_country.trim().toUpperCase().slice(0, 2) : '';
                if (!/^[A-Z]{2}$/.test(country)) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'add_country (ISO-2) required', correlationId }));
                    return;
                }
                const rows = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as
                    Array<{ countries_supported: string[] | null }>;
                if (!rows[0]) {
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                    return;
                }
                const current = rows[0].countries_supported ?? [];
                if (current.includes(country)) {
                    res.writeHead(409, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'ALREADY_COVERED', message: `${country} is already in your coverage`, correlationId }));
                    return;
                }
                await supabaseApi.update('providers', { provider_key: providerKey }, {
                    countries_supported: [...current, country],
                    updated_at: new Date().toISOString(),
                });
                await supabaseApi.insert('event_log', {
                    type: 'provider_coverage_updated',
                    payload: { providerKey, added: country, verification: 'pending-2bd' },
                });
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, providerKey, countries_supported: [...current, country], verification: 'pending-2bd' }));
            } catch {
                structuredLog('error', 'Coverage patch failed', { correlationId, errorCode: 'ERR_COVERAGE_PATCH', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Coverage update failed', correlationId }));
            }
        });
    } else if (req.method === 'PATCH' && /^\/api\/v1\/provider\/[a-z0-9-]+\/profile$/.test(req.url || '')) {
        // Matchmaking v2 (spec §10): provider self-service for the anonymous
        // listing card + detail page — billing model, full pricing table and the
        // anonymized identity fields. All provider-entered, editable any time.
        const providerKey = (req.url || '').split('/')[4];
        res.setHeader('x-correlation-id', correlationId);
        let profBody = '';
        req.on('data', (chunk: any) => profBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(profBody || '{}');
                const patch: Record<string, unknown> = {};
                if (typeof d.billing_model === 'string' && ['abo', 'hourly', 'project', 'mixed'].includes(d.billing_model)) patch.billing_model = d.billing_model;
                if (d.pricing_table !== undefined) patch.pricing_table = d.pricing_table;
                // pseudonym_label wird seit Phase 3 ignoriert (kein Fehler): der
                // Titel entsteht in der API. Region und Preistabelle laufen durch
                // den Identitaets-Scan, weil ein Nutzer sie vor der Buchung sieht.
                if (typeof d.region === 'string') patch.region = d.region.slice(0, 80);
                {
                    const own = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as any[];
                    const findings = scanFields({ region: patch.region, pricing_table: patch.pricing_table }, identityCtx(own[0]));
                    if (findings.length) { identityRejection(res, correlationId, findings); return; }
                }
                // Punkt 3 (O2): „Aktiv seit" ist eine gepruefte Angabe und laeuft
                // ueber die Bewerbung (Change-Control). Hier wuerde es ungeprueft
                // live gehen — deshalb benannt abgelehnt, nicht still verworfen.
                if (d.active_since !== undefined) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', field: 'active_since', message: 'active_since is changed through the application', correlationId }));
                    return;
                }
                if (Object.keys(patch).length === 0) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'No valid profile fields', correlationId }));
                    return;
                }
                patch.updated_at = new Date().toISOString();
                await supabaseApi.update('providers', { provider_key: providerKey }, patch);
                await supabaseApi.insert('event_log', { type: 'provider_profile_updated', payload: { providerKey, fields: Object.keys(patch) } });
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, providerKey, updated: Object.keys(patch), correlationId }));
            } catch {
                structuredLog('error', 'Provider profile update failed', { correlationId, errorCode: 'ERR_PROFILE', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Profile update failed', correlationId }));
            }
        });
    } else if (req.method === 'GET' && /^\/api\/v1\/provider\/[a-z0-9-]+\/invoices$/.test(req.url || '')) {
        // B7: invoice history incl. line items. Stripe-issued via the monthly
        // billing run; open rows pull their payment status here.
        // Why polling and not a webhook: this was once justified with the
        // staging basic-auth wall supposedly sitting in front of /api. That is
        // wrong — the API's Traefik router carries only `complihub-noindex`
        // (checked 2026-08-30). No webhook endpoint has been built yet, so the
        // polling stays until one is; the wall was never the reason.
        const providerKey = (req.url || '').split('/')[4];
        try {
            const settled = await syncOpenInvoices(providerKey).catch(() => 0 /* list still renders */);
            // Eine Rechnung, die eben auf paid/void/failed gewechselt ist, zaehlt
            // nicht mehr als ueberfaellig. Ohne diesen Anstoss bliebe
            // `overdue_invoice` stehen, bis der Auffang-Lauf des Watchers den
            // Anbieter wieder aufnimmt. Nur bei einer echten Aenderung — die
            // Liste oeffnet der Anbieter oft, der Abgleich fragt Stripe.
            if (settled > 0) await syncBillingReadiness(providerKey).catch(() => null);
            const all = (await supabaseApi.select('invoices', { provider_key: providerKey }, { order: 'period.desc', limit: 24 })) as any[];
            // B7: ein `draft` ist bei Stripe angelegt, aber noch keine Rechnung an
            // den Anbieter — der naechste Monatslauf nimmt ihn auf. Nicht zeigen.
            const invoices = all.filter((r) => r.status !== 'draft');
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, invoices }));
        } catch {
            structuredLog('error', 'Invoices fetch failed', { correlationId, errorCode: 'ERR_INVOICES', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Invoices fetch failed', correlationId }));
        }
    } else if (req.method === 'PATCH' && /^\/api\/v1\/provider\/[a-z0-9-]+\/availability$/.test(req.url || '')) {
        // C2: availability toggle. 'ooo' = pausiert: nicht in /search, keine
        // Slots, Buchung 409 PROVIDER_PAUSED. Rang bleibt unberuehrt.
        const providerKey = (req.url || '').split('/')[4];
        let availBody = '';
        req.on('data', (chunk: any) => availBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(availBody || '{}');
                // Phase 6 (ADR-0009): derselbe Aufruf traegt jetzt auch die
                // Verfuegbarkeitsfenster und die Zeitzone. Jeder Teil ist optional;
                // was fehlt, bleibt wie es ist.
                const hasStatus = d.status !== undefined;
                const hasHours = d.hours !== undefined;
                const hasTz = d.timezone !== undefined;
                if (!hasStatus && !hasHours && !hasTz) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: "status, hours or timezone required", correlationId }));
                    return;
                }
                if (hasStatus && !['available', 'ooo'].includes(d.status)) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: "status must be 'available' or 'ooo'", correlationId }));
                    return;
                }
                const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
                if (hasStatus) { patch.availability = d.status; patch.ooo_until = d.status === 'ooo' ? (d.until ?? null) : null; }
                if (hasHours) {
                    const v = validateAvailabilityHours(d.hours);
                    if (!v.ok) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: v.message, correlationId })); return; }
                    patch.availability_hours = Object.keys(v.hours).length ? v.hours : null;
                }
                if (hasTz) {
                    if (!validTimezone(d.timezone)) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'timezone must be an IANA time zone', correlationId })); return; }
                    patch.timezone = d.timezone;
                }
                const updated = (await supabaseApi.update('providers', { provider_key: providerKey }, patch)) as any[];
                if (!updated.length) {
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                    return;
                }
                await supabaseApi.insert('event_log', {
                    type: 'provider_availability_changed',
                    payload: { providerKey, status: hasStatus ? d.status : undefined, until: hasStatus ? (d.until ?? null) : undefined, hours: hasHours ? patch.availability_hours : undefined, timezone: hasTz ? d.timezone : undefined },
                });
                const row = updated[0] ?? {};
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, providerKey, availability: row.availability ?? (hasStatus ? d.status : undefined), ooo_until: row.ooo_until ?? null,
                    hours: row.availability_hours ?? null, timezone: row.timezone ?? 'Europe/Berlin', booking_paused_at: row.booking_paused_at ?? null }));
            } catch {
                structuredLog('error', 'Availability patch failed', { correlationId, errorCode: 'ERR_AVAILABILITY', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Availability update failed', correlationId }));
            }
        });
    } else if (req.method === 'POST' && /^\/api\/v1\/provider\/[a-z0-9-]+\/billing-portal$/.test(req.url || '')) {
        // C3: Stripe billing portal (spec: Stripe-issued invoices + payment
        // methods). Lazily creates the Stripe customer on first use. Returns
        // 503 with a clear code until STRIPE_SECRET_KEY is configured.
        const providerKey = (req.url || '').split('/')[4];
        try {
            if (!isStripeConfigured()) {
                res.writeHead(503, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'STRIPE_NOT_CONFIGURED', message: 'Stripe is not connected yet', correlationId }));
                return;
            }
            const rows = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as
                Array<{ name: string; contact_email?: string | null; stripe_customer_id?: string | null }>;
            if (!rows[0]) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                return;
            }
            const customerId = await ensureStripeCustomer(providerKey);
            const appUrl = (process.env.PUBLIC_APP_URL || 'https://staging.complihub360.com').replace(/\/$/, '');
            // `?from=portal`: die Abrechnungsseite stoesst beim Rueckweg den
            // Readiness-Sync an (Phase 4) — so wird aus einer neuen Karte ohne
            // Webhook sofort `billing_ready`.
            const session = await stripeRequest('POST', 'billing_portal/sessions', {
                customer: customerId,
                return_url: `${appUrl}/en/provider-dashboard/billing?from=portal`,
            });
            await supabaseApi.insert('event_log', { type: 'billing_portal_opened', payload: { providerKey } });
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, url: session.url }));
        } catch {
            structuredLog('error', 'Billing portal failed', { correlationId, errorCode: 'ERR_BILLING_PORTAL', severity: 'error', route: req.url });
            res.writeHead(502, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'STRIPE_ERROR', message: 'The payment service did not respond right now. Please try again in a moment.', correlationId }));
        }
    } else if (req.method === 'POST' && /^\/api\/v1\/provider\/[a-z0-9-]+\/change-email$/.test(req.url || '')) {
        // B8: request a contact-email change. A single-use verify link (1h)
        // goes to the NEW address; nothing changes until it is clicked.
        const providerKey = (req.url || '').split('/')[4];
        let ceBody = '';
        req.on('data', (chunk: any) => ceBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(ceBody || '{}');
                const newEmail = typeof d.new_email === 'string' ? d.new_email.trim().toLowerCase() : '';
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(newEmail)) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', field: 'new_email', message: 'new_email must be a valid address', correlationId }));
                    return;
                }
                const rows = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as
                    Array<{ name: string; contact_email?: string | null }>;
                if (!rows[0]) {
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                    return;
                }
                if ((rows[0].contact_email ?? '').toLowerCase() === newEmail) {
                    res.writeHead(409, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'SAME_ADDRESS', message: 'This is already the contact address', correlationId }));
                    return;
                }
                const nodeCrypto = await import('node:crypto');
                const rawToken = nodeCrypto.randomBytes(32).toString('base64url');
                const tokenHash = nodeCrypto.createHash('sha256').update(rawToken).digest('hex');
                await supabaseApi.insert('email_change_tokens', {
                    provider_key: providerKey,
                    new_email: newEmail,
                    token_hash: tokenHash,
                    expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
                });
                await supabaseApi.insert('event_log', {
                    type: 'provider_email_change_requested',
                    payload: { providerKey, newEmailDomain: newEmail.split('@')[1] },
                });
                (async () => {
                    await sendEmailChangeMail({
                        providerKey,
                        providerName: rows[0].name || providerKey,
                        newEmail,
                        confirmQuery: `?token=${rawToken}`,
                        correlationId,
                        locale: typeof d.locale === 'string' ? d.locale : undefined,
                    });
                })().catch(() => { /* logged inside the mailer */ });
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, sent: true }));
            } catch {
                structuredLog('error', 'Email change request failed', { correlationId, errorCode: 'ERR_EMAIL_CHANGE', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Email change request failed', correlationId }));
            }
        });
    } else if (req.method === 'POST' && req.url === '/api/v1/provider/confirm-email') {
        // B8: redeem the verify token — applies the new contact address.
        let confBody = '';
        req.on('data', (chunk: any) => confBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(confBody || '{}');
                const token = typeof d.token === 'string' ? d.token : '';
                const nodeCrypto = await import('node:crypto');
                const tokenHash = nodeCrypto.createHash('sha256').update(token).digest('hex');
                const rows = (await supabaseApi.select('email_change_tokens', { token_hash: tokenHash }, { limit: 1 })) as
                    Array<{ id: string; provider_key: string; new_email: string; expires_at: string; used_at: string | null }>;
                const t = rows[0];
                if (!t || t.used_at || new Date(t.expires_at).getTime() < Date.now()) {
                    res.writeHead(403, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'INVALID_TOKEN', message: 'Link is invalid, used, or expired', correlationId }));
                    return;
                }
                const now = new Date().toISOString();
                await supabaseApi.update('email_change_tokens', { id: t.id }, { used_at: now });
                await supabaseApi.update('providers', { provider_key: t.provider_key }, { contact_email: t.new_email, updated_at: now });
                await supabaseApi.insert('event_log', {
                    type: 'provider_email_changed',
                    payload: { providerKey: t.provider_key, newEmailDomain: t.new_email.split('@')[1] },
                });
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, providerKey: t.provider_key, contact_email: t.new_email }));
            } catch {
                structuredLog('error', 'Email change confirm failed', { correlationId, errorCode: 'ERR_EMAIL_CONFIRM', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Email change confirm failed', correlationId }));
            }
        });
    } else if (req.method === 'GET' && req.url?.startsWith('/api/v1/alert-prefs')) {
        // B15: alert preferences for an owner key (guest_key today).
        try {
            const u = new URL(req.url, 'http://localhost');
            const owner = u.searchParams.get('owner') || 'demo-user';
            const rows = (await supabaseApi.select('alert_prefs', { owner_key: owner })) as Array<{ prefs: Record<string, unknown> }>;
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, owner, prefs: rows[0]?.prefs ?? null }));
        } catch {
            structuredLog('error', 'Alert prefs fetch failed', { correlationId, errorCode: 'ERR_ALERT_PREFS', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Alert prefs fetch failed', correlationId }));
        }
    } else if (req.method === 'PUT' && req.url === '/api/v1/alert-prefs') {
        // B15: upsert alert preferences.
        let prefsBody = '';
        req.on('data', (chunk: any) => prefsBody += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(prefsBody || '{}');
                const owner = typeof d.owner === 'string' && d.owner ? d.owner.slice(0, 120) : 'demo-user';
                const prefs = d.prefs && typeof d.prefs === 'object' ? d.prefs : {};
                const now = new Date().toISOString();
                const updated = (await supabaseApi.update('alert_prefs', { owner_key: owner }, { prefs, updated_at: now })) as unknown[];
                if (!updated.length) await supabaseApi.insert('alert_prefs', { owner_key: owner, prefs, updated_at: now });
                await supabaseApi.insert('event_log', { type: 'alert_prefs_updated', payload: { owner } });
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, owner, prefs }));
            } catch {
                structuredLog('error', 'Alert prefs save failed', { correlationId, errorCode: 'ERR_ALERT_PREFS', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Alert prefs save failed', correlationId }));
            }
        });
    } else if (/^\/api\/v1\/provider\/[a-z0-9-]+\/calendar$/.test(req.url || '') && (req.method === 'GET' || req.method === 'DELETE')) {
        // Kalender-Status und Trennen (nylasAuth.ts). Ownership prueft der
        // Guard oben (calendar steht in OWN_PROVIDER_ROUTE).
        res.setHeader('x-correlation-id', correlationId);
        const key = (req.url || '').split('/')[4];
        try {
            const rows = (await supabaseApi.select('providers', { provider_key: key }, { limit: 1 })) as any[];
            const prov = rows[0];
            if (!prov) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }));
                return;
            }
            if (req.method === 'DELETE') {
                if (prov.nylas_grant_id) {
                    const revoked = await revokeGrant(prov.nylas_grant_id);
                    await supabaseApi.update('providers', { provider_key: key }, { nylas_grant_id: null, nylas_calendar_id: null });
                    await supabaseApi.insert('event_log', { type: 'calendar_disconnected', payload: { provider_key: key, revoked, correlationId } });
                }
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, connected: false, configured: hostedAuthConfigured() }));
                return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                configured: hostedAuthConfigured(),
                connected: !!prov.nylas_grant_id,
                email: prov.nylas_grant_id ? (prov.nylas_calendar_id || null) : null,
            }));
        } catch {
            structuredLog('error', 'Calendar status failed', { correlationId, errorCode: 'ERR_CALENDAR', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Calendar status failed', correlationId }));
        }
    } else if (req.method === 'POST' && /^\/api\/v1\/provider\/[a-z0-9-]+\/calendar\/connect$/.test(req.url || '')) {
        // Schritt 1: Auth-URL mit signiertem state. Ohne Konfiguration 503 —
        // die Oberflaeche sagt dann, dass die Verbindung noch nicht moeglich ist.
        res.setHeader('x-correlation-id', correlationId);
        const key = (req.url || '').split('/')[4];
        let body = '';
        req.on('data', (chunk: any) => { body += chunk.toString(); if (body.length > 2000) body = body.slice(0, 2000); });
        req.on('end', () => {
            if (!hostedAuthConfigured()) {
                res.writeHead(503, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'CALENDAR_NOT_CONFIGURED', message: 'Calendar connection is not configured', correlationId }));
                return;
            }
            let locale = 'en';
            try { const d = JSON.parse(body || '{}'); if (typeof d.locale === 'string') locale = d.locale.toLowerCase().slice(0, 2); } catch { /* Standard */ }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ url: authUrl(signState(key, locale)) }));
        });
    } else if (req.method === 'GET' && /^\/api\/v1\/nylas\/callback(\?|$)/.test(req.url || '')) {
        // Schritt 3: Rueckweg von Nylas. Ohne gueltigen state wird nichts
        // gespeichert; der Browser landet in jedem Fall in den Einstellungen.
        const params = new URL(req.url || '', 'http://local').searchParams;
        const state = verifyState(params.get('state'));
        const code = params.get('code');
        const back = (result: 'connected' | 'failed') => {
            res.writeHead(302, { Location: settingsUrl(state?.l ?? 'en', result), 'x-correlation-id': correlationId });
            res.end();
        };
        if (!state || !code || params.get('error')) {
            await supabaseApi.insert('event_log', { type: 'calendar_connect_failed', payload: { reason: !state ? 'state' : !code ? 'code' : 'denied', correlationId } }).catch(() => {});
            back('failed');
            return;
        }
        const grant = await exchangeCode(code);
        if (!grant) {
            await supabaseApi.insert('event_log', { type: 'calendar_connect_failed', payload: { provider_key: state.p, reason: 'exchange', correlationId } }).catch(() => {});
            back('failed');
            return;
        }
        try {
            await supabaseApi.update('providers', { provider_key: state.p }, { nylas_grant_id: grant.grantId, nylas_calendar_id: grant.email });
            await supabaseApi.insert('event_log', { type: 'calendar_connected', payload: { provider_key: state.p, correlationId } });
            back('connected');
        } catch {
            structuredLog('error', 'Calendar grant save failed', { correlationId, errorCode: 'ERR_CALENDAR', severity: 'error', route: '/api/v1/nylas/callback' });
            back('failed');
        }
    } else if (req.method === 'POST' && req.url === '/api/v1/contact') {
        // Kontaktseite und /provider-apply (contact.ts). Ein Postfach, die
        // Nachricht geht dorthin und nicht in die Datenbank. Ausnahme seit
        // 24.11.2026: die Bewerbung wird zusaetzlich abgelegt (Admin-Bereich).
        res.setHeader('x-correlation-id', correlationId);
        if (contactRateLimited(ip)) {
            res.writeHead(429, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'RATE_LIMIT_EXCEEDED', message: 'Too many messages, please try again later', correlationId }));
            return;
        }
        let body = '';
        let tooLarge = false;
        req.on('data', (chunk: any) => {
            body += chunk.toString();
            if (body.length > 32_000) tooLarge = true;
        });
        req.on('end', async () => {
            if (tooLarge) {
                res.writeHead(413, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'PAYLOAD_TOO_LARGE', message: 'Message too large', correlationId }));
                return;
            }
            let input: Record<string, unknown>;
            try {
                input = JSON.parse(body || '{}');
            } catch {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INVALID_JSON', message: 'Invalid JSON payload', correlationId }));
                return;
            }
            const outcome = await handleContact(input, {
                inbox: process.env.CONTACT_INBOX?.trim() || null,
                mailFrom: process.env.MAIL_FROM || 'CompliHub360 <onboarding@resend.dev>',
                send: resendSender(process.env.RESEND_API_KEY),
                log: async (type, payload) => { await supabaseApi.insert('event_log', { type, payload: { ...payload, correlationId } }); },
                storeApplication: async (r, reference) => { await supabaseApi.insert('provider_applications', applicationRowOf(r, reference)); },
            }, correlationId);
            res.writeHead(outcome.status, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ...outcome.body, correlationId }));
        });
    } else if (req.method === 'POST' && req.url === '/api/v1/market-requests') {
        // „Request This Market“ (Zustand marketUnavailable). Pruefung und Zeile
        // in marketRequests.ts; hier nur Upsert und Protokoll. Das Protokoll
        // traegt den Markt, nie den guest_key.
        let body = '';
        req.on('data', (chunk: any) => body += chunk.toString());
        req.on('end', async () => {
            res.setHeader('x-correlation-id', correlationId);
            let input: Record<string, unknown>;
            try {
                input = JSON.parse(body || '{}');
            } catch {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INVALID_JSON', message: 'Invalid JSON payload', correlationId }));
                return;
            }
            const check = checkMarketRequest(input, authUserId);
            if (!check.ok) {
                res.writeHead(check.status, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: check.errorCode, message: check.message, correlationId }));
                return;
            }
            try {
                // Eine Zeile je Anfragendem und Markt. Was eine Wiederholung mit
                // der bestehenden Zeile macht, entscheidet mergeMarketRequest —
                // ein offenes Update geht dabei nicht still verloren.
                const existing = ((await supabaseApi.select('market_requests',
                    { requester_key: check.row.requester_key, market: check.row.market }, { limit: 1 })) as any[])[0] ?? null;
                const row = mergeMarketRequest(existing, check.row);
                await supabaseApi.upsert('market_requests', 'requester_key,market', row);
                await supabaseApi.insert('event_log', {
                    type: 'market_requested',
                    payload: { market: row.market, account: !!row.user_id, notify: row.notify },
                });
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, market: row.market, notify: row.notify, reason: row.reason }));
            } catch (err) {
                structuredLog('error', 'Market request failed', { correlationId, errorCode: 'ERR_MARKET_REQUEST', severity: 'error', route: req.url, detail: String(err).slice(0, 500) });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'The market request could not be saved right now. Nothing was changed — please try again in a moment.', correlationId }));
            }
        });
    } else if (req.method === 'POST' && req.url === '/api/v1/session') {
        // Wave A1: persist a wizard session (guest via guest_key, later adopted
        // by the account). The session is the user-side dossier source.
        let body = '';
        req.on('data', (chunk: any) => body += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(body);
                // Eigentuemer kommt aus dem verifizierten JWT, nie aus dem Body
                // (Wizard-Audit F3, 23.10.2026): sonst legt jeder Aufrufer
                // Sitzungen in fremde Konten, und die Sitzung eines angemeldeten
                // Nutzers landet mit user_id null ausserhalb seines Kontos.
                // Nur der Server-Schluessel darf einen Eigentuemer benennen.
                const ownerId: string | null = authUserId
                    ?? (authViaApiKey && typeof d.user_id === 'string' && d.user_id ? d.user_id : null);
                if (!d.guest_key && !ownerId) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'guest_key or user_id required', correlationId }));
                    return;
                }
                const row = {
                    country: d.country || null,
                    markets: d.markets || [],
                    categories: d.categories || [],
                    answers: d.answers || {},
                };
                // Dieselben Antworten sind dieselbe Bewertung. Die Ergebnisseite
                // speichert bei jedem Aufruf ohne `?session=` — nach dem Signup,
                // nach der Einwilligung, nach "Zurueck". Bis 04.12.2026 legte
                // jeder dieser Aufrufe eine weitere, gleiche Sitzung an: ein
                // neues Konto hatte nach einer einzigen Gastbewertung zwei bis
                // drei Risk Maps (Beta-Nachtest 03.12.2026, Build f3a32afe).
                // Wiederverwendet wird nur, was dem Aufrufer gehoert: seine
                // eigene Sitzung oder eine noch herrenlose unter seinem
                // guest_key. Ein guest_key allein reicht nicht — derselbe
                // Browser kann nacheinander mehreren Konten gehoert haben.
                const existing = await findSameSession(row, ownerId, typeof d.guest_key === 'string' ? d.guest_key : null);
                if (existing) {
                    // Die Gastsitzung gehoert ab jetzt dem Konto (wie adoption.ts).
                    if (ownerId && !existing.user_id) await supabaseApi.update('sessions', { id: existing.id }, { user_id: ownerId });
                    res.setHeader('x-correlation-id', correlationId);
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: true, id: existing.id, existing: true }));
                    return;
                }
                const inserted = (await supabaseApi.insert('sessions', {
                    user_id: ownerId,
                    guest_key: d.guest_key || null,
                    ...row,
                    risk_summary: d.risk_summary || null,
                })) as Array<{ id: string }>;
                await supabaseApi.insert('event_log', { type: 'session_saved', payload: { sessionId: inserted?.[0]?.id, guest: !ownerId } });
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(201, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, id: inserted?.[0]?.id }));
            } catch {
                structuredLog('error', 'Session save failed', { correlationId, errorCode: 'ERR_SESSION', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Your session could not be saved right now. Nothing was changed — please try again in a moment.', correlationId }));
            }
        });
    } else if (req.method === 'GET' && req.url?.startsWith('/api/v1/sessions')) {
        // Zwei Ausweise, nach Rang: ein verifizierter JWT schlaegt den
        // guest_key. Der guest_key steht im localStorage EINES Browsers —
        // wer sich am Telefon anmeldet, haette damit eine leere Liste, obwohl
        // die Sitzungen laengst seinem Konto gehoeren (adoption.ts setzt
        // user_id und laesst guest_key stehen). Deshalb entscheidet die
        // Anmeldung, nicht das Geraet.
        try {
            const u = new URL(req.url, 'http://localhost');
            const guestKey = u.searchParams.get('guest_key');
            if (!authUserId && !guestKey) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'guest_key required', correlationId }));
                return;
            }
            const filter = authUserId ? { user_id: authUserId } : { guest_key: guestKey as string };
            // Fachpruefung 22.12.2026: nach vielen Durchlaeufen zeigte das
            // Dashboard nur die neuesten 20 Karten, aeltere waren nicht mehr
            // erreichbar. Jetzt seitenweise (limit/offset); `has_more` sagt der
            // Liste, ob es weitere gibt. Ohne Parameter bleibt es bei 20.
            const { limit, offset } = sessionPage(u.searchParams);
            const fetched = (await supabaseApi.select('sessions', filter, { order: 'created_at.desc', limit: limit + 1, offset })) as unknown[];
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, sessions: fetched.slice(0, limit), has_more: fetched.length > limit, offset }));
        } catch {
            structuredLog('error', 'Sessions list failed', { correlationId, errorCode: 'ERR_SESSIONS', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Sessions list failed', correlationId }));
        }
    } else if (req.method === 'GET' && /^\/api\/v1\/engagement\/[0-9a-f-]{36}$/.test(req.url || '')) {
        // Wave B: engagement detail + thread — one payload for the Thread-Drawer
        // on both sides (provider /requests · user /requests).
        const engagementId = (req.url || '').split('/').pop() as string;
        try {
            const eng = (await supabaseApi.select('engagement_requests', { id: engagementId }, { limit: 1 })) as Array<Record<string, unknown>>;
            // Schritt 4 (#8): nur der Ersteller, ein Mitglied des Anbieters oder
            // der Server-Key. Vorher bekam jeder Angemeldete mit der UUID die
            // Anfrage samt structured_answers und Thread.
            const seite = eng[0] ? await engagementSide(eng[0]) : null;
            if (!eng[0] || !seite) {
                if (eng[0]) void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'engagement', target: engagementId, status: 404, correlationId });
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Engagement not found', correlationId }));
                return;
            }
            const messages = await supabaseApi.select('engagement_messages', { engagement_id: engagementId }, { order: 'created_at.asc', limit: 100 });
            // P4 (2026-10-18): die Anbieterseite bekam die rohe Zeile — user_id,
            // session_id, requester_email, company — vor jeder Offenlegung. Die
            // Offenlegung gehoert zur Buchung (Spec B Schritt 5), nicht zur
            // Anfrage. Der Anbieter liest die Anfrage ohne Identitaet des Nutzers;
            // Ersteller und Server-Key sehen weiter alles.
            // Das Unternehmen liest seine Anfrage ohne provider_key (wie /requests).
            const engagement = seite === 'provider' ? engagementForProvider(eng[0])
                : seite === 'user' ? engagementForUser(eng[0], await anonProviderViews([String(eng[0].provider_key ?? '')]))
                : eng[0];
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, engagement, messages }));
        } catch {
            structuredLog('error', 'Engagement detail failed', { correlationId, errorCode: 'ERR_ENGAGEMENT_DETAIL', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Engagement detail failed', correlationId }));
        }
    } else if (req.method === 'POST' && /^\/api\/v1\/engagement\/[0-9a-f-]{36}\/message$/.test(req.url || '')) {
        // Thread message from the dashboards (author user|provider). Magic-link
        // replies land here too via the provider/reply handler.
        const engagementId = (req.url || '').split('/')[4];
        let body = '';
        req.on('data', (chunk: any) => body += chunk.toString());
        req.on('end', async () => {
            try {
                const d = JSON.parse(body);
                if (!d.body || typeof d.body !== 'string' || !['user', 'provider'].includes(d.author)) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'author (user|provider) and body required', correlationId }));
                    return;
                }
                // Schritt 4 (#8): schreiben darf nur, wer an der Anfrage beteiligt
                // ist — und nur als die eigene Seite. Vorher konnte jeder
                // Angemeldete als "provider" in eine fremde Anfrage schreiben.
                const engRow = (await supabaseApi.select('engagement_requests', { id: engagementId }, { limit: 1 })) as Array<Record<string, unknown>>;
                const seite = engRow[0] ? await engagementSide(engRow[0]) : null;
                if (!engRow[0] || !seite || (seite !== 'server' && seite !== d.author)) {
                    if (engRow[0]) void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'engagement', target: engagementId, status: 404, correlationId });
                    res.writeHead(404, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Engagement not found', correlationId }));
                    return;
                }
                // B1 (Provider Flows §5): optional structured proposal on a reply.
                let proposal: Record<string, unknown> | null = null;
                if (d.proposal && typeof d.proposal === 'object') {
                    const p = d.proposal as Record<string, unknown>;
                    proposal = {
                        ...(typeof p.price_range === 'string' && p.price_range ? { price_range: p.price_range.slice(0, 120) } : {}),
                        ...(typeof p.timeline === 'string' && p.timeline ? { timeline: p.timeline.slice(0, 120) } : {}),
                        ...(Array.isArray(p.deliverables) ? { deliverables: p.deliverables.filter((x: unknown) => typeof x === 'string').slice(0, 10).map((x: string) => x.slice(0, 160)) } : {}),
                        ...(typeof p.engagement_model === 'string' && p.engagement_model ? { engagement_model: p.engagement_model.slice(0, 60) } : {}),
                    };
                    if (!Object.keys(proposal).length) proposal = null;
                }
                const inserted = (await supabaseApi.insert('engagement_messages', {
                    engagement_id: engagementId, author: d.author, body: d.body,
                    ...(proposal ? { proposal } : {}),
                })) as Array<{ id: string; created_at: string }>;
                await supabaseApi.insert('event_log', {
                    type: 'engagement_message_posted',
                    payload: { engagementId, author: d.author },
                });
                // Nur die Gegenrichtung: schreibt der Anbieter, erfaehrt es der
                // Anfragende. Schreibt der Anfragende, gibt es (noch) niemanden
                // zu benachrichtigen — Anbieter haengen an keinem Konto.
                if (d.author === 'provider') {
                    const msgEng = (await supabaseApi.select('engagement_requests', { id: engagementId }, { limit: 1 })) as
                        Array<{ user_id?: string | null; provider_key?: string | null }>;
                    await notify({
                        to: msgEng[0]?.user_id, type: 'engagement_message',
                        subject: 'engagement', subjectId: engagementId,
                        payload: { providerRef: await refOf(msgEng[0]?.provider_key) },
                    });
                }
                if (proposal) {
                    await supabaseApi.insert('event_log', {
                        type: 'proposal_submitted',
                        payload: { engagementId, fields: Object.keys(proposal) },
                    });
                }
                res.setHeader('x-correlation-id', correlationId);
                res.writeHead(201, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, id: inserted?.[0]?.id, created_at: inserted?.[0]?.created_at }));
            } catch {
                structuredLog('error', 'Thread message failed', { correlationId, errorCode: 'ERR_THREAD_MSG', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Thread message failed', correlationId }));
            }
        });
    } else if (req.method === 'POST' && /^\/api\/v1\/engagement\/[0-9a-f-]{36}\/remind$/.test(req.url || '')) {
        // B14: manual reminder — re-issue fresh single-use magic links and send
        // the mail again with an urgent subject. Only while awaiting confirm.
        // Core logic lives in issueReminder() (watchers.ts) so the manual route
        // and the autonomous SLA watcher share one code path.
        const engagementId = (req.url || '').split('/')[4];
        res.setHeader('x-correlation-id', correlationId);
        // Eigentuemer-Bindung (2026-09-05, gleiches Muster wie Anfragen-Liste
        // und Pflicht-Staende): nur der Ersteller (oder der Server-Key) darf
        // erinnern — fremde Anfragen bleiben ein 404.
        const own = (await supabaseApi.select('engagement_requests', { id: engagementId }, { limit: 1 })) as
            Array<{ id: string; user_id?: string | null }>;
        if (!own[0] || !(authViaApiKey || (authUserId && own[0].user_id === authUserId))) {
            if (own[0]) void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'engagement', target: String(own[0]?.id), status: 404, correlationId });
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Engagement not found', correlationId }));
            return;
        }
        const reminderOutcome = await issueReminder(engagementId, { auto: false });
        if (reminderOutcome === 'not_found') {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Engagement not found', correlationId }));
        } else if (reminderOutcome === 'invalid_state') {
            res.writeHead(409, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INVALID_STATE', message: 'Cannot remind — request is not awaiting confirmation', correlationId }));
        } else if (reminderOutcome === 'error') {
            structuredLog('error', 'Reminder failed', { correlationId, errorCode: 'ERR_REMIND', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'The reminder could not be sent right now. Nothing was changed — please try again in a moment.', correlationId }));
        } else {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, id: engagementId, reminded: true }));
        }
    } else if (req.method === 'POST' && /^\/api\/v1\/engagement\/[0-9a-f-]{36}\/withdraw$/.test(req.url || '')) {
        // B14: the requester withdraws an open request. Terminal state; all
        // open magic links are invalidated so the mailed buttons stop working.
        const engagementId = (req.url || '').split('/')[4];
        try {
            const eng = (await supabaseApi.select('engagement_requests', { id: engagementId }, { limit: 1 })) as
                Array<{ id: string; status: string; user_id?: string | null }>;
            // Eigentuemer-Bindung (2026-09-05): fremde Anfragen sind ein 404.
            if (!eng[0] || !(authViaApiKey || (authUserId && eng[0].user_id === authUserId))) {
                if (eng[0]) void logAccessDenied({ route: `${req.method} ${req.url}`, userId: authUserId, resource: 'engagement', target: String(eng[0]?.id), status: 404, correlationId });
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Engagement not found', correlationId }));
                return;
            }
            // 'expired' darf ebenfalls zurueckgezogen werden (Befund 2026-09-05):
            // sonst blieb eine vom Anbieter verpasste Anfrage fuer immer unter
            // "Wartet auf Sie", ohne dass der Nutzer sie schliessen konnte.
            if (!['created', 'delivered', 'viewed', 'expired'].includes(eng[0].status)) {
                res.writeHead(409, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INVALID_STATE', message: `Cannot withdraw in status '${eng[0].status}'`, correlationId }));
                return;
            }
            const now = new Date().toISOString();
            await supabaseApi.update('engagement_requests', { id: engagementId }, { status: 'withdrawn', updated_at: now });
            // Burn every still-open token for this engagement.
            const tokens = (await supabaseApi.select('magic_link_tokens', { engagement_id: engagementId })) as
                Array<{ id: string; used_at: string | null }>;
            for (const t of tokens.filter(t => !t.used_at)) {
                await supabaseApi.update('magic_link_tokens', { id: t.id }, { used_at: now });
            }
            await supabaseApi.insert('event_log', { type: 'engagement_withdrawn', payload: { engagementId } });
            await supabaseApi.insert('engagement_messages', {
                engagement_id: engagementId, author: 'system', body: 'Request withdrawn by the client — all pending action links were deactivated.',
            }).catch(() => { /* thread note is best-effort */ });
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, id: engagementId, status: 'withdrawn' }));
        } catch {
            structuredLog('error', 'Withdraw failed', { correlationId, errorCode: 'ERR_WITHDRAW', severity: 'error', route: req.url });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Withdraw failed', correlationId }));
        }
    } else if (req.method === 'GET' && req.url?.startsWith('/api/v1/admin/stats')) {
        // Admin control center: eine aggregierte Lesung ueber die lebenden
        // Quellen — Buchungen, Audit-Log, Nachweise. Die Rechnung steht in
        // adminStats.ts (20.10.2026: vorher tote Tabellen, siehe dort).
        // Befund Phase 2 (2026-09-22): bis dahin reichte jeder Login — das
        // Protokoll mit Anbieter-Schluesseln und Anfragen-Status war fuer jeden
        // Nutzer lesbar. Jetzt wie Cockpit: Admin-JWT oder Server-Key.
        res.setHeader('x-correlation-id', correlationId);
        if (!authViaApiKey && !authIsAdmin) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Admin stats are admin-only', correlationId }));
            return;
        }
        try {
            const LIMITS = { bookings: 500, events: 5000 };
            const NO_SHADOW = 'not.like.*_shadow';
            const bookings = (await supabaseApi.select('scheduling', {}, { order: 'created_at.desc', limit: LIMITS.bookings })) as BookingRow[];
            const from = windowStart().toISOString();
            const since = disclosureSince(bookings);
            const [events7, disclosureEvents, feed, evidence, policy] = await Promise.all([
                supabaseApi.selectWhere('event_log', { timestamp: `gte.${from}`, type: NO_SHADOW }, { order: 'timestamp.desc', limit: LIMITS.events }),
                since
                    ? supabaseApi.selectWhere('event_log', { timestamp: `gte.${since}`, type: 'in.("lead.revealed","booking_rebooked")' }, { limit: LIMITS.events })
                    : Promise.resolve([]),
                supabaseApi.selectWhere('event_log', { type: NO_SHADOW }, { order: 'timestamp.desc', limit: 12 }),
                supabaseApi.select('provider_evidence', {}, { limit: LIMITS.events }),
                loadAttendancePolicy(),
            ]);
            const stats = computeAdminStats({
                bookings, events7: events7 as EventRow[], disclosureEvents: disclosureEvents as EventRow[], feed: feed as EventRow[],
                evidence: evidence as EvidenceRow[], rateLimitPerMinute: RATE_LIMIT_MAX,
                reminder24h: policy.reminderOffsetsMin.includes(1440), limits: LIMITS,
            });
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, ...stats }));
        } catch (err) {
            structuredLog('error', 'Admin stats failed', { correlationId, errorCode: 'ERR_ADMIN_STATS', severity: 'error', route: req.url, detail: String(err).slice(0, 200) });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Failed to compute admin stats', correlationId }));
        }
    } else if (req.method === 'GET' && req.url?.startsWith('/api/v1/provider/magic/')) {
        // P0 #1: real token lookup — hash, match, expiry + single-use check.
        const token = req.url.split('/').pop() || '';
        try {
            const nodeCrypto = await import('node:crypto');
            const tokenHash = nodeCrypto.createHash('sha256').update(token).digest('hex');
            const rows = (await supabaseApi.select('magic_link_tokens', { token_hash: tokenHash }, { limit: 1 })) as
                Array<{ engagement_id: string; action: string; expires_at: string; used_at: string | null }>;
            const row = rows[0];
            const valid = !!row && row.used_at === null && new Date(row.expires_at).getTime() > Date.now();
            // Anonymized dossier (Addendum 2026-07-10): situational context +
            // redacted message. Requester identity is NEVER in this response —
            // it unlocks only via the confirm action.
            let dossier: Record<string, unknown> | null = null;
            if (valid) {
                const eng = (await supabaseApi.select('engagement_requests', { id: row.engagement_id }, { limit: 1 })) as
                    Array<{ country: string; category: string; message?: string; structured_answers?: Record<string, unknown>; created_at: string; sla_confirm_deadline?: string }>;
                if (eng[0]) {
                    const redacted = redactText(eng[0].message || '', { profile: 'strict' });
                    // Identity keys live inside structured_answers for the unlock
                    // stage — they must NEVER appear in the anonymized dossier.
                    const { requester_email: _re, company: _co, ...anonAnswers } = (eng[0].structured_answers || {}) as Record<string, unknown>;
                    dossier = {
                        country: eng[0].country,
                        category: eng[0].category,
                        structured_answers: anonAnswers,
                        message_redacted: redacted.sanitizedText,
                        created_at: eng[0].created_at,
                        sla_confirm_deadline: eng[0].sla_confirm_deadline,
                    };
                }
            }
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(valid ? 200 : 403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(valid
                ? { ok: true, engagementId: row.engagement_id, action: row.action, expiresAt: row.expires_at, dossier }
                : { ok: false, errorCode: 'INVALID_TOKEN', message: 'Magic link invalid, expired or already used' }));
        } catch {
            res.setHeader('x-correlation-id', correlationId);
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Token verification failed', correlationId }));
        }
    } else if (req.method === 'POST' && req.url === '/api/v1/provider/confirm') {
        let body = '';
        req.on('data', (chunk: any) => body += chunk.toString());
        req.on('end', async () => {
            try {
                const requestData = JSON.parse(body);
                const engagementId = requestData.engagementId;

                // P0 #1: a valid single-use magic token is mandatory.
                const tokenOk = await verifyAndBurnMagicToken(engagementId, 'confirm', requestData.token);
                if (!tokenOk) {
                    res.writeHead(403, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'INVALID_TOKEN', message: 'Magic link invalid, expired or already used' }));
                    return;
                }

                await supabaseApi.update('engagement_requests',
                    { id: engagementId },
                    { status: 'confirmed', updated_at: new Date().toISOString() }
                );

                await supabaseApi.insert('event_log', {
                    type: 'provider_confirmed',
                    payload: { engagementId }
                });

                // Dossier unlock (Addendum 2026-07-10): confirming reveals the
                // unredacted message + requester identity. Disclosure is an
                // auditable moment (dossier_unlocked).
                const engRows = (await supabaseApi.select('engagement_requests', { id: engagementId }, { limit: 1 })) as
                    Array<{ user_id?: string | null; provider_key?: string | null; message?: string; structured_answers?: Record<string, unknown> & { requester_email?: string; company?: string } }>;
                const eng = engRows[0];
                // Der Anfragende erfaehrt es in seinem Arbeitsbereich. Kein
                // Akteur-Vergleich noetig: hier handelt immer der Anbieter,
                // ueber einen Magic Link ohne angemeldetes Konto.
                await notify({
                    to: eng?.user_id, type: 'provider_confirmed',
                    subject: 'engagement', subjectId: engagementId,
                    payload: { providerRef: await refOf(eng?.provider_key) },
                });
                const unlocked = eng ? {
                    message: eng.message || '',
                    requester_identity: {
                        company: eng.structured_answers?.company ?? null,
                        email: eng.structured_answers?.requester_email ?? null,
                    },
                } : null;
                await supabaseApi.insert('event_log', {
                    type: 'dossier_unlocked',
                    payload: { engagementId }
                });

                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, message: "Provider confirmed", unlocked }));
            } catch (err) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: String(err) }));
            }
        });
    } else if (req.method === 'POST' && req.url === '/api/v1/provider/reply') {
        let body = '';
        req.on('data', (chunk: any) => body += chunk.toString());
        req.on('end', async () => {
            try {
                const requestData = JSON.parse(body);
                const engagementId = requestData.engagementId;

                // P0 #1: a valid single-use magic token is mandatory.
                const tokenOk = await verifyAndBurnMagicToken(engagementId, 'reply', requestData.token);
                if (!tokenOk) {
                    res.writeHead(403, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'INVALID_TOKEN', message: 'Magic link invalid, expired or already used' }));
                    return;
                }

                await supabaseApi.update('engagement_requests',
                    { id: engagementId },
                    { status: 'replied', updated_at: new Date().toISOString() }
                );

                // Wave B: the reply text joins the engagement thread so both
                // dashboards show one shared history.
                if (requestData.message && typeof requestData.message === 'string') {
                    await supabaseApi.insert('engagement_messages', {
                        engagement_id: engagementId, author: 'provider', body: requestData.message,
                    });
                }

                await supabaseApi.insert('event_log', {
                    type: 'provider_replied',
                    payload: { engagementId }
                });

                const replyEng = (await supabaseApi.select('engagement_requests', { id: engagementId }, { limit: 1 })) as
                    Array<{ user_id?: string | null; provider_key?: string | null }>;
                // Nur die Tatsache, nicht der Text: der Antworttext steht im
                // Verlauf, wo er hingehoert, und nicht in einer Nutzlast.
                await notify({
                    to: replyEng[0]?.user_id, type: 'provider_replied',
                    subject: 'engagement', subjectId: engagementId,
                    payload: { providerRef: await refOf(replyEng[0]?.provider_key) },
                });

                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, message: "Provider replied" }));
            } catch (err) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: String(err) }));
            }
        });
    } else if (req.method === 'POST' && req.url === '/api/v1/provider/decline') {
        let body = '';
        req.on('data', (chunk: any) => body += chunk.toString());
        req.on('end', async () => {
            try {
                const requestData = JSON.parse(body);
                const engagementId = requestData.engagementId;

                // Same magic-token contract as confirm/reply.
                const tokenOk = await verifyAndBurnMagicToken(engagementId, 'decline', requestData.token);
                if (!tokenOk) {
                    res.writeHead(403, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ errorCode: 'INVALID_TOKEN', message: 'Magic link invalid, expired or already used' }));
                    return;
                }

                await supabaseApi.update('engagement_requests',
                    { id: engagementId },
                    { status: 'declined', updated_at: new Date().toISOString() }
                );

                await supabaseApi.insert('event_log', {
                    type: 'provider_declined',
                    payload: { engagementId }
                });

                const declEng = (await supabaseApi.select('engagement_requests', { id: engagementId }, { limit: 1 })) as
                    Array<{ user_id?: string | null; provider_key?: string | null }>;
                await notify({
                    to: declEng[0]?.user_id, type: 'provider_declined',
                    subject: 'engagement', subjectId: engagementId,
                    payload: { providerRef: await refOf(declEng[0]?.provider_key) },
                });

                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, message: "Provider declined" }));
            } catch (err) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: String(err) }));
            }
        });
    } else if (req.method === 'POST' && req.url === '/api/v1/search') {
        // Die Referenz-ID steht auf JEDER Antwort, nicht nur auf Fehlern: der
        // Browser kennt sie ohnehin (er hat sie geschickt), und so laesst sich
        // auch eine erfolgreiche, aber falsche Risk Map im Log wiederfinden.
        res.setHeader('x-correlation-id', correlationId);
        let body = '';
        req.on('data', (chunk: any) => body += chunk.toString());
        req.on('end', async () => {
            let requestData: any;
            try {
                requestData = JSON.parse(body);
            } catch {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INVALID_JSON', message: 'Invalid JSON payload', correlationId }));
                return;
            }
            try {
                // 1. Compliance Engine - Generate structural subdomains.
                //    The engine only knows a subset of country profiles — an
                //    unknown country must not kill the search (providers are
                //    still scored; laws just come back empty).
                let engineResults: EnrichedSubdomain[] = [];
                // Hat die Engine gerechnet? `laws: []` heisst sonst zweierlei —
                // "nichts gefunden" und "nicht geprueft" —, und die Risk Map
                // zeigte beides als Entwarnung (DNA §4.5).
                let engineFailed = false;
                // All requested markets the engine knows a profile for; unknown
                // codes are dropped rather than killing the whole search.
                //
                // Heutige und geplante Maerkte bleiben getrennt (Core Wizard
                // Handover v1.1): ein US-Haendler mit Plaenen fuer DE/FR bekommt
                // US als heute und DE/FR als geplant — nicht nur US. Kein
                // stilles 'DE' mehr, wenn gar kein Land genannt ist: dann gibt
                // es keine Gesetze statt deutscher.
                // Dazu das geplante Gruendungsland (CW-F05): ein Gruender ohne
                // Verkaeufe bekommt eine Auswertung fuer sein Gruendungsland.
                // Der Sitz wird getrennt geprueft und ist nie Absatzmarkt
                // (Beta-QA 29.11.2026, T02): `seatCountries` bekommt nur die
                // Pruefungen, die am Sitz haengen, und steht weder in
                // `market_phase` noch in der Anbieter-Abdeckung.
                //
                // Der Pruefumfang grenzt die heutigen Laender ein (CW-F02):
                // "nur US" wertet DE nicht still mit aus. Lagerlaender sind
                // weder Markt noch Fakt (CW-F01); sie stehen in `assessment`
                // als offener Punkt.
                const scopeInput = {
                    markets: requestData.structured_answers?.markets,
                    country: requestData.country,
                    details: requestData.structured_answers?.details,
                };
                // Laender, Phasen und Zeilen rechnet riskRows.ts — dieselbe
                // Stelle, die auch die Liste der Risk Maps nutzt (dashboard.ts).
                const plan = riskRowPlan({ structured: requestData.structured_answers, country: requestData.country });
                const { engineCountries, seatCountries, marketPhase } = plan;
                // VAT-Regeln (Einfuhr und IOSS, deutscher Lieferort, Union OSS):
                // im Betrieb nur freigegebene. Entwuerfe wertet die API allein
                // in einem Test-Build aus (RULE_DRAFT_PREVIEW=1, gesetzt von den
                // Workflows fuer Staging und Beta), nur, wenn die Anfrage die
                // Testansicht ausdruecklich verlangt, und nur fuer ein
                // gekennzeichnetes Testkonto. Der Schalter im Browser allein
                // genuegt nicht: Er bliebe sonst in jedem Konto wirksam, das
                // denselben Browser nutzt, samt PDF (Befund 14.12.2026).
                const previewRules = process.env.RULE_DRAFT_PREVIEW === '1' && requestData.preview_rules === true && authIsTestAccount;
                // Dieselbe Bedingung gilt fuer die Entwuerfe der Lager- und
                // Zollregeln: ausgewertet nur in der Testansicht des Testkontos.
                const assessment = assessmentOf(scopeInput, undefined, { includeDrafts: previewRules });
                assessment.vat = { preview: previewRules, checks: vatChecksFor(scopeInput, { includeDrafts: previewRules }), route: vatRouteAsksFor(scopeInput, { includeDrafts: previewRules }) };
                // Je ausgewertetem Land: heute, geplant oder beides. Die Risk Map
                // zeigt damit, ob eine Pflicht eine heutige oder eine geplante
                // Taetigkeit betrifft.
                // Wizard domain slugs → engine domains (focus = user-selected;
                // always included and sorted first — interest, not proof).
                const requestedSlugs: string[] = requestData.structured_answers?.domains
                    || requestData.structured_answers?.categories
                    || requestData.domains || [];
                const focusDomains = focusDomainsFor(requestedSlugs);
                try {
                    // No known market at all → no laws rather than a silent DE
                    // fallback (foreign users must not see German statutes).
                    engineResults = riskRows(plan, { structured: requestData.structured_answers, country: requestData.country, focusDomains, includeDrafts: previewRules });
                } catch (engineErr) {
                    engineFailed = true;
                    // Unbekannte Laender sind oben schon herausgefiltert — wer
                    // hier landet, hat einen Engine-Fehler, und der Nutzer sieht
                    // eine Risk Map ohne Pflichten. Bis 2026-10-18 stand das nur
                    // als console.warn ohne Referenz-ID im Log.
                    structuredLog('error', 'Compliance engine failed', {
                        correlationId,
                        errorCode: 'ERR_SEARCH_ENGINE',
                        severity: 'error',
                        route: '/api/v1/search',
                        countries: engineCountries,
                        detail: String(engineErr).slice(0, 500),
                    });
                }

                // Kein Bereich gewaehlt ("I'm not sure what I need"): nur die
                // Zeilen, auf die eine Antwort deutet — nicht jede Zeile aller
                // Bereiche (Vorgabe der Fachpruefung, 12.12.2026). Was
                // weggelassen wird, wird gezaehlt: Die Risk Map sagt es und
                // bietet an, den Bereich aufzunehmen.
                const lawsBasis: 'areas' | 'answers' = focusDomains.length ? 'areas' : 'answers';
                let lawsHeldBack = 0;
                // Aus welchen Bereichen etwas weggelassen wurde: nur ID und
                // Bereich, damit die Risk Map genau diese Bereiche anbieten
                // kann — keine Titel, keine Stufe, keine Frist.
                let lawsHeldBackIn: { id: string; domain: string }[] = [];
                if (lawsBasis === 'answers') {
                    const basis = onAnswersBasis(engineResults, focusDomains);
                    lawsHeldBackIn = basis.heldBack.map((r) => ({ id: r.id, domain: String(r.domain) }));
                    lawsHeldBack = basis.heldBack.length;
                    engineResults = basis.rows;
                }

                // 2. Kein Korpus-Abruf. Bis 2026-10-18 stand hier eine "RAG"-Suche
                //    ueber match_knowledge_chunks mit einem konstanten Vektor
                //    (0.01 × 768): fuenf beliebige Abschnitte des EY Global VAT
                //    Guide, ohne Bezug zur Anfrage, woertlich als `tutorials` an
                //    jeden Gast — an RLS und an 20261011000100 vorbei. Keine
                //    Oberflaeche las das Feld; ein Fehler ging still in
                //    console.warn. Der Korpus ist interne Grundlage des
                //    Assistenten (assistant.ts) und verlaesst die API nie im
                //    Wortlaut. Wer hier wieder Wissen anbietet, braucht ein echtes
                //    Anfrage-Embedding (embed_model, ADR-0011), eine auditierte
                //    Grenze fuer die Wizard-Daten und liefert hoechstens Labels.

                // 3. Fetch, score and anonymize matched providers.
                //    Ranking = 0.6·Relevance + 0.3·Quality + 0.1·Priority (spec §6).
                //    Output is ANONYMOUS: no name/website/contact — only attributes,
                //    billing_model and a match score. Identity is revealed post-booking.
                // Der Markt der Anbietersuche ist der GEPRUEFTE Markt, nicht der
                // Firmensitz und nicht der bestehende Absatzmarkt. Bis 02.12.2026
                // stand hier `requestData.country` — das Heimatland des Profils.
                // Seit die Risk Map bei reiner Expansion nur die Zielmaerkte
                // prueft (#498), suchte sie fuer "DE (planned)" weiter Anbieter
                // fuer die USA, und die Karte sagte "Covers your market (US)"
                // (Befund der Mitgruenderin auf Beta-Build 11e8fbf1). Reihenfolge:
                // erster heutiger Markt der Pruefung, sonst erster geplanter,
                // sonst das Sitzland der Pruefung. Das Heimatland nur, wenn die
                // Pruefung gar kein bekanntes Land hat.
                const country = (engineCountries[0] ?? seatCountries[0] ?? requestData.country) as string | undefined;
                const rawCats: string[] = requestedSlugs;

                // Sichtbarkeit kommt aus `matchable_provider_services` (§3 × §4 × §19):
                // freigegebene Leistung × freigegebener Markt × gueltiger Kontostatus,
                // als UND-Kette in der View statt als gespeichertes Flag. Eine
                // abgelaufene Freigabe faellt damit von selbst heraus — niemand muss
                // einen Status nachziehen.
                //
                // Absichtlich NICHT gefiltert: `bookable_chargeable`. Das Gate aus
                // §21.1 sperrt die Buchung, nicht das Matching. Wer es hierher zieht,
                // laesst den Zahlungsstatus ueber Sichtbarkeit entscheiden — genau das,
                // was §14 verbietet.
                //
                // `partner_status` und `countries_supported` entscheiden ab hier
                // nichts mehr. Sie bleiben Anzeige- und Ranking-Merkmale (Verified-
                // Badge, Watchdog-Abzug), bis sie entfallen.
                //
                // Wizard Build 2 (10.12.2026): nicht mehr nur der erste Markt.
                // Die Passung wird je geprueftem Markt und je angefragter
                // Leistung gerechnet (serviceMatch.ts); deshalb liest die Suche
                // die Zeilen ALLER geprueften Maerkte. Ohne bekanntes Land in der
                // Pruefung bleibt es beim einen Land wie bisher.
                const fitMarkets: string[] = engineCountries.length ? engineCountries.map(String) : (country ? [country] : []);
                // Isolierter Testmodus (Vorgabe der Fachpruefung, 12.12.2026):
                // nur in einem Test-Build (MATCH_TEST_MODE=1, gesetzt von den
                // Workflows fuer Staging und Beta) UND nur fuer ein
                // gekennzeichnetes Testkonto. Dann liest die Suche
                // ausschliesslich fiktive Anbieter und wendet die vorbereiteten,
                // nicht freigegebenen Zuordnungen an. Jede andere Anfrage — Gast
                // wie angemeldet — sieht weder das eine noch das andere:
                // `matchable_provider_services` schliesst Testanbieter aus.
                const testMode = process.env.MATCH_TEST_MODE === '1' && authIsTestAccount;
                const matchView = testMode ? 'matchable_test_provider_services' : 'matchable_provider_services';
                const matchOpts = { prepared: testMode };
                // Was der Nutzer je Bereich als Leistung genannt hat. Antworten
                // ohne Leistungscode bleiben "nicht einzeln pruefbar".
                const serviceAsks = requestedServices(rawCats, requestData.structured_answers?.details?.domainAnswers, matchOpts);
                // Testmodus (Vorgabe der Fachpruefung, 12.12.2026): die Liste
                // wird nicht vorab auf den allgemeinen Markt oder Bereich
                // beschraenkt, wenn eine konkrete Leistung anders angegeben
                // ist. Wer eine angefragte Leistung in DEREN eigenem Land
                // freigegeben hat (Fulfilment in den USA bei Markt UK) oder
                // eine angefragte Streckenleistung fuehrt, steht in der Liste —
                // auch aus einem anderen Bereich. Ausserhalb des Testmodus
                // bleibt es bei den Maerkten der Anfrage.
                // Befund der Fachpruefung (18.12.2026, Tax & VAT): Das Land der
                // Unterstuetzung steht oft nicht an der Leistung, sondern an der
                // Laenderfrage des Bereichs (T02 & Co.). Auch dann zaehlt es —
                // sonst fiel TAX-D (UK) heraus, sobald UK kein aktueller Markt war.
                const askCountries = namedCountries(rawCats, requestData.structured_answers?.details?.domainAnswers);
                const countriesOfAsk = (a: (typeof serviceAsks)[number]) => a.countries?.length ? a.countries : (askCountries[a.area] ?? []);
                const listAsks = testMode ? serviceAsks.filter((a) => a.code && (a.route || countriesOfAsk(a).length)) : [];
                const askedCodeSet = new Set(testMode ? serviceAsks.map((a) => a.code).filter((c): c is string => !!c) : []);
                const listedByAsk = (r: any) => listAsks.some((a) => a.code === String(r.service_code) && (a.route || countriesOfAsk(a).includes(String(r.country_code))));
                const matchable = ((await supabaseApi.select(
                    matchView,
                    !testMode && fitMarkets.length === 1 ? { country_code: fitMarkets[0] } : {},
                )) as any[]).filter((r: any) => !fitMarkets.length || fitMarkets.includes(r.country_code) || listedByAsk(r));

                // Je Anbieter: die freigegebenen Bereiche und die freigegebenen
                // Leistungsnamen. `area_code` rollt eine Unterkategorie auf den
                // Bereich hoch, den der Wizard sendet — deshalb braucht die API keine
                // eigene Abbildung mehr. DOMAIN_TO_DB ist damit ersatzlos entfallen;
                // die Zuordnung lebt in `service_categories`, an einer Stelle.
                const approvedAreas = new Map<string, Set<string>>();
                const approvedNames = new Map<string, Set<string>>();
                const serviceLabels = matchable.length ? await serviceLabelMap() : new Map<string, string>();
                for (const row of matchable) {
                    const key = row.provider_key as string;
                    if (!approvedAreas.has(key)) {
                        approvedAreas.set(key, new Set<string>());
                        approvedNames.set(key, new Set<string>());
                    }
                    if (row.area_code) approvedAreas.get(key)!.add(row.area_code);
                    const visibleName = visibleServiceName(row, serviceLabels);
                    if (visibleName) approvedNames.get(key)!.add(visibleName);
                }

                // Bewertung, Reaktionszeit und Region haengen weiter am Anbieter,
                // nicht an der Leistung — die View traegt sie bewusst nicht.
                // Pausiert (availability = 'ooo', Canvas C2 10.10.2026): nicht in
                // neuen Ergebnissen. Kein Abzug am Rang — wer pausiert, faellt
                // heraus und kommt mit demselben Rang zurueck.
                const eligible = ((await supabaseApi.select('providers', {})) as any[])
                    .filter((p: any) => approvedAreas.has(p.provider_key) && !isPaused(p));

                // Phase 3 (ADR-0004): der Prioritaetsanteil haengt an der
                // Verifikationstiefe — Anteil unabhaengig geprueft er Pflichtnach-
                // weise —, nicht mehr an `partner_status`. Jeder neue Anbieter
                // kann ihn sofort erreichen; Groesse, Alter und Plan zaehlen nicht.
                // Der Watchdog-Abzug (downgraded ×0.4) entfaellt: Verstoesse
                // stecken als breach_count in der Qualitaet, und ein Konto, das
                // gesperrt gehoert, ist ueber den Lifecycle nicht in der View.
                const evidenceAll = eligible.length
                    ? ((await supabaseApi.select('provider_evidence', {}, { limit: 5000 })) as any[])
                    : [];
                const reviewsAll = eligible.length
                    ? ((await supabaseApi.select('reviews', { from_role: 'user' }, { limit: 5000 })) as any[])
                        .filter((r: any) => r.verified !== false && r.booking_id && r.rating != null)
                    : [];
                // Phase 6 (ADR-0009): Qualitaet aus Buchungen und Vorfaellen, neutral
                // ohne Daten. Die Spalten confirmation_rate, avg_response_hours und
                // breach_count der alten Pipeline liest das Ranking nicht mehr.
                const perfPolicy = await loadPerformancePolicy();
                const perfNow = new Date().toISOString();
                const perfFrom = Date.parse(perfNow) - perfPolicy.windowDays * 86_400_000;
                const bookingsAll = eligible.length ? ((await supabaseApi.select('scheduling', {}, { limit: 5000 })) as any[]) : [];
                const incidentsAll = eligible.length ? ((await supabaseApi.select('provider_performance_incidents', {}, { limit: 5000 })) as any[]) : [];
                const viewByKey = new Map<string, any[]>();
                for (const row of matchable) {
                    if (!viewByKey.has(row.provider_key)) viewByKey.set(row.provider_key, []);
                    viewByKey.get(row.provider_key)!.push(row);
                }
                // Land je Leistung (Beta-Feedback 11.12.2026): Nennt der Nutzer
                // fuer einen Bereich eigene Laender, wird dessen Leistung gegen
                // diese geprueft. Die Zeilen dafuer kommen dazu, ohne die
                // Trefferliste zu aendern: wer gelistet wird, entscheiden weiter
                // die Maerkte der Anfrage.
                const serviceCountries = namedCountries(rawCats, requestData.structured_answers?.details?.domainAnswers);
                const extraCountries = [...new Set([...Object.values(serviceCountries).flat(), ...(testMode ? serviceAsks.flatMap((a) => a.countries ?? []) : [])])].filter((c) => !fitMarkets.includes(c));
                const fitRowsByKey = new Map<string, any[]>([...viewByKey].map(([k, v]) => [k, [...v]]));
                if (extraCountries.length) {
                    const extra = ((await supabaseApi.select(matchView, extraCountries.length === 1 ? { country_code: extraCountries[0] } : {})) as any[])
                        .filter((r: any) => extraCountries.includes(r.country_code));
                    for (const row of extra) {
                        if (!fitRowsByKey.has(row.provider_key)) fitRowsByKey.set(row.provider_key, []);
                        fitRowsByKey.get(row.provider_key)!.push(row);
                    }
                }
                const reg = await visibilityRegister();
                const labels = await areaLabels([...new Set(matchable.map((r: any) => r.area_code as string).filter(Boolean))]);

                // Ein angefragtes, nicht pruefbares Detail verhindert den
                // vollstaendigen Treffer.
                const unchecked = uncheckedAttributes(rawCats, requestData.structured_answers?.details?.domainAnswers, matchOpts);
                // Strecken und Angaben je Leistung (Handlung, Dokumentart,
                // Personen- und Produktgruppe): nur im isolierten Testmodus
                // gelesen, also nur von fiktiven Profilen. Fuer echte Anbieter
                // bleibt beides "nicht geprueft".
                const extrasByKey = new Map<string, ProviderExtras>();
                const detailsByKey = new Map<string, Record<string, Record<string, string[]>>>();
                if (testMode && fitRowsByKey.size) {
                    const askedCodes = new Set(serviceAsks.map((a) => a.code).filter((c): c is string => !!c));
                    const services = ((await supabaseApi.select('provider_services', {}, { limit: 5000 })) as any[])
                        .filter((sv: any) => fitRowsByKey.has(sv.provider_key) && ['approved', 'limited'].includes(String(sv.status)));
                    const byId = new Map<string, any>(services.map((sv: any) => [String(sv.id), sv]));
                    const nowMs = Date.now();
                    const routeRows = ((await supabaseApi.select('provider_service_routes', {}, { limit: 5000 })) as any[])
                        .filter((r: any) => byId.has(String(r.service_id)) && ['approved', 'limited'].includes(String(r.status)) && (!r.expires_at || Date.parse(r.expires_at) > nowMs));
                    for (const r of routeRows) {
                        const sv = byId.get(String(r.service_id));
                        const ex = extrasByKey.get(sv.provider_key) ?? {};
                        ((ex.routes ??= {})[sv.service_code] ??= []).push({ from: String(r.origin_country), to: String(r.destination_country) });
                        extrasByKey.set(sv.provider_key, ex);
                    }
                    // Angaben zaehlen nur von Leistungen, die angefragt sind:
                    // was der Anbieter zu einer anderen Leistung hinterlegt
                    // hat, sagt nichts ueber diese.
                    for (const sv of services) {
                        if (!askedCodes.has(String(sv.service_code))) continue;
                        const area = String(sv.service_code).split('.')[0];
                        const perArea = detailsByKey.get(sv.provider_key) ?? {};
                        const fields = (perArea[area] ??= {});
                        const valsOf = (field: string) => Array.isArray(sv[field]) ? (sv[field] as unknown[]).filter((v): v is string => typeof v === 'string') : [];
                        for (const spec of detailSpecsFor(area).filter((sp) => !sp.codes)) {
                            const vals = valsOf(spec.field);
                            if (vals.length) fields[spec.field] = [...new Set([...(fields[spec.field] ?? []), ...vals])];
                        }
                        // Je Leistung (Fachpruefung 22.12.2026): was der Anbieter
                        // zu DIESER Leistung hinterlegt hat, getrennt gefuehrt.
                        const own = (perArea[String(sv.service_code)] ??= {});
                        for (const spec of detailSpecsFor(area, String(sv.service_code), true)) {
                            const vals = valsOf(spec.field);
                            if (vals.length) own[spec.field] = [...new Set([...(own[spec.field] ?? []), ...vals])];
                        }
                        detailsByKey.set(sv.provider_key, perArea);
                    }
                }
                const scoreOf = (p: any) => {
                    // Die View ist bereits nach `country` gefiltert: wer hier steht,
                    // hat eine gueltige Freigabe fuer diesen Markt. Ohne Land in der
                    // Anfrage gibt es nichts zu treffen.
                    const fit = providerFit(fitRowsByKey.get(p.provider_key) ?? [], fitMarkets, rawCats, serviceAsks, serviceCountries, extrasByKey.get(p.provider_key));
                    // Je Anbieter: was er zu den angefragten Details hinterlegt
                    // hat. Ohne Angabe bleibt alles "nicht geprueft".
                    const details = detailCheck(unchecked, DETAIL_SPECS, detailsByKey.get(p.provider_key));
                    const detailsOpen = details.unchecked.length > 0 || details.not_listed.length > 0;
                    // Deckt der Anbieter den einzigen angefragten Kanal nicht ab,
                    // erfuellt er die Anfrage nicht: Option, kein Treffer.
                    // Testmodus: passt ein entscheidendes Detail einer Leistung
                    // nachweislich nicht, zaehlt GENAU diese Leistung nicht.
                    const missed = missedDetailCodes(details, DETAIL_SPECS);
                    const codeOfItem = (i: { area: string; card?: string; option?: string }) => serviceAsks.find((a) => a.area === i.area && a.card === i.card && a.option === i.option)?.code ?? '';
                    const fitForMatch = missed.size ? { ...fit, items: fit.items.filter((i) => !(i.kind === 'service' && missed.has(codeOfItem(i)))) } : fit;
                    const confirmedMatch = isConfirmedMatch(fitForMatch) && !missesDecisiveDetail(details, DETAIL_SPECS);
                    const countryMatch = country && (!fitMarkets.length || fit.markets_covered.includes(country)) ? 1 : 0;
                    const areas = approvedAreas.get(p.provider_key) ?? new Set<string>();
                    // Welche der ANGEFRAGTEN Bereiche dieser Anbieter freigegeben hat —
                    // nicht, welche er von sich behauptet. Als Indizes auf rawCats,
                    // damit der Draht die Slugs des Aufrufers zurueckgibt.
                    // Testmodus: auch wer eine angefragte Leistung aus einem
                    // anderen Bereich freigegeben hat (WEEE-Registrierung in
                    // einer EPR-Anfrage), deckt den Bereich der Anfrage.
                    const ownCodes = new Set((fitRowsByKey.get(p.provider_key) ?? []).map((r: any) => String(r.service_code)));
                    const viaCode = new Set(serviceAsks.filter((a) => a.code && askedCodeSet.has(a.code) && ownCodes.has(a.code)).map((a) => a.area));
                    const coveredIdx = rawCats
                        .map((slug, i) => (areas.has(slug) || viaCode.has(slug) ? i : -1))
                        .filter((i) => i >= 0);
                    // 60 % Markt, 40 % Angefragtes — je Markt und je Leistung
                    // gezaehlt. Mit einem Markt und ohne genannte Leistung ist
                    // das die Rechnung von vorher.
                    const relevance = relevanceOf(fit, fitMarkets, areas.size > 0);

                    const ownReviews = reviewsAll.filter((r: any) => r.provider_key === p.provider_key);
                    const ratingFromBookings = ownReviews.length
                        ? ownReviews.reduce((sum: number, r: any) => sum + Number(r.rating), 0) / ownReviews.length : null;
                    const ownBookings = bookingsAll.filter((b: any) => b.provider_key === p.provider_key && Date.parse(b.slot_start) >= perfFrom && Date.parse(b.slot_start) <= Date.parse(perfNow));
                    const ownIncidents = incidentsInWindow(incidentsAll.filter((i: any) => i.provider_key === p.provider_key).map((i: any) => ({ id: String(i.id), kind: String(i.kind), recorded_at: String(i.recorded_at) })), perfPolicy, perfNow);
                    const completed = ownBookings.filter((b: any) => b.status === 'completed').length;
                    const q = qualityFactor({
                        rating: ratingFromBookings, reviews_count: ownReviews.length,
                        completed, bookings: ownBookings.length,
                        incidents: ownIncidents.length, incident_window_days: perfPolicy.incidentWindowDays, min_sample: perfPolicy.rateMinBookings,
                    });
                    // Plan-Effekt (Entscheidung 23.10.2026): "neutral" heisst "ohne
                    // Daten", nicht "nicht buchbar". Der Zahlungsstatus fliesst nicht
                    // ein (§14) — wer pausiert, behaelt seine Bilanz, gute wie schlechte.
                    const quality = q.value;

                    const rows = viewByKey.get(p.provider_key) ?? [];
                    const { required, usable, depth } = depthFor(rows, evidenceAll.filter((e: any) => e.provider_key === p.provider_key));
                    const priority = depth;
                    const total = 0.6 * relevance + 0.3 * quality + 0.1 * priority;
                    const basis = rankBasis({
                        required, evidence: usable,
                        rating: ratingFromBookings != null ? Math.round(ratingFromBookings * 10) / 10 : null, reviews_count: ownReviews.length,
                        completed, bookings: ownBookings.length, incidents: ownIncidents.length, window_days: perfPolicy.windowDays, neutral: q.neutral,
                    });
                    return { relevance, total, countryMatch, coveredIdx, basis, fit, details, detailsOpen, confirmedMatch };
                };
                const tierOf = (pct: number) => pct >= 90 ? 'high' : pct >= 75 ? 'strong' : 'moderate';

                // EN-Launch Schritt 2 (Canvas B3 · C2, 2026-10-09). Die Liste oben
                // kennt nur den ersten Markt. "Limited coverage" fragt aber: deckt
                // irgendein freigegebener Anbieter jeden gewaehlten Bereich in
                // jedem gewaehlten Markt ab? Das beantwortet dieselbe View, nur
                // ueber alle Maerkte, die die Engine kennt — Unbekannte (BR) haben
                // ihre eigene Flaeche (I1 · J1 · K3).
                const coverageMarkets = engineCountries.map(String);
                const allMatchable = matchable;
                // Nur die Kombinationen, die der Nutzer fuer einen Bereich genannt
                // hat, sind angefragt (Befund der Fachpruefung, 14.12.2026).
                const coverage = searchCoverage(allMatchable, coverageMarkets, rawCats, namedCountries(rawCats, requestData.structured_answers?.details?.domainAnswers));

                // Wizard-Audit F2 (23.10.2026): Wer keinen der angefragten Bereiche
                // freigegeben hat, bekommt keinen Prozentwert. Vorher stand so ein
                // Anbieter allein ueber den Markt bei 60 % ("moderate") — eine
                // Passung, die es nicht gibt. Er erscheint nur, wenn sonst niemand
                // passt, und dann getrennt in `providers_outside`, ohne match,
                // match_tier und Preisspanne. Die Luecke bleibt sichtbar
                // (coverage), sie wird nicht aufgefuellt.
                // Anbieterwechsel (18.12.2026): nur wenn der Nutzer ihn genannt
                // hat, und nur als Anzeige. Relevanz und Reihenfolge lesen das
                // Feld nicht.
                const takeoverByKey = new Map<string, TakeoverState>();
                if (requestData.structured_answers?.takeover_requested === true && fitRowsByKey.size) {
                    const coverageRows = (await supabaseApi.select('provider_service_coverage', {}, { limit: 5000 })) as any[];
                    const byCoverage = new Map<string, boolean | null>(coverageRows.map((c: any) => [String(c.id), typeof c.takes_over_engagements === 'boolean' ? c.takes_over_engagements : null]));
                    const askedCodes = new Set(serviceAsks.map((a) => a.code).filter((c): c is string => !!c));
                    for (const [key, rows] of fitRowsByKey) takeoverByKey.set(key, takeoverState(rows, byCoverage, rawCats, askedCodes));
                }
                const scored = eligible.map((p: any) => ({ p, s: scoreOf(p) }));
                const outsideFit = (s: { coveredIdx: number[] }) => rawCats.length > 0 && s.coveredIdx.length === 0;
                const fitting = scored.filter(({ s }) => !outsideFit(s));
                const outside = fitting.length ? [] : scored.filter(({ s }) => outsideFit(s));

                const anonymize = ({ p, s }: { p: any; s: ReturnType<typeof scoreOf> }) => {
                        const { relevance, total, countryMatch, coveredIdx, basis, fit, details, detailsOpen, confirmedMatch } = s;
                        const match = Math.round(relevance * 100);
                        return {
                            // Nur Felder der Klasse anonymous (Register §13) plus
                            // public_ref. provider_key und pseudonym_label sind ab
                            // hier nie mehr auf dem Draht.
                            ...serializeProvider(p, reg, 'anonymous'),
                            region: typeof p.region === 'string' ? maskIdentity(p.region, identityCtx(p)) : null,
                            active_since: p.active_since ?? null,
                            // Testmodus: der fiktive Profilname, damit sich die Karte der
                            // Liste der Testprofile zuordnen laesst. Fiktiv, keine Identitaet.
                            ...(testMode ? { test_label: String(p.name ?? p.provider_key) } : {}),
                            // Freigegebene Leistungsnamen aus der Taxonomie, nicht die
                            // Selbstauskunft aus `categories`.
                            specializations: Array.from(approvedNames.get(p.provider_key) ?? []).sort(),
                            languages: p.languages || [],
                            rating: basis.rating ?? (p.rating != null ? Number(p.rating) : null),
                            completed_count: p.completed_count ?? null,
                            avg_response_hours: p.avg_response_hours != null ? Number(p.avg_response_hours) : null,
                            billing_model: p.billing_model || 'project',
                            // Wer in der View steht, ist verifiziert — sonst stuende
                            // er nicht drin. partner_status entscheidet nichts mehr.
                            is_verified: true,
                            match,                       // percentage, relevance-normalised
                            match_tier: tierOf(match),
                            // The percentage decomposed, so the UI can show WHY it is
                            // what it is instead of asserting a bare number:
                            //   match = 60 * country_covered + 40 * (matched / requested)
                            match_basis: {
                                country: country ?? null,
                                country_covered: countryMatch === 1,
                                domains_requested: rawCats,
                                domains_matched: coveredIdx.map((i: number) => rawCats[i]),
                                // Build 2: dieselbe Zahl, aufgeschluesselt je
                                // Markt und je angefragter Leistung. `items`
                                // traegt je Leistung (oder je Bereich, wenn dort
                                // keine pruefbare Leistung genannt ist) die
                                // Maerkte mit Freigabe; `unverified` die
                                // genannten Leistungen ohne Code — weder
                                // abgedeckt noch Luecke.
                                markets_requested: fitMarkets,
                                markets_covered: fit.markets_covered,
                                // Treffer nur, wer mindestens eine konkret
                                // angefragte Leistung bestaetigt hat. Alle
                                // anderen sind Optionen im Bereich.
                                confirmed: confirmedMatch,
                                // Vollstaendig: jede angefragte Leistung in
                                // jedem dafuer genannten Land. Sonst Teiltreffer.
                                full: isFullMatch(fit, fitMarkets) && !detailsOpen,
                                items: fit.items,
                                unverified: fit.unverified,
                                // Angaben, die Anbieter nicht hinterlegen
                                // (Personengruppe, Dokumentart, Produktgruppe):
                                // nicht pruefbar, getrennt gezeigt.
                                unchecked: details.unchecked,
                                // Nur wenn der Anbieter dazu etwas hinterlegt hat.
                                ...(details.listed.length ? { details_listed: details.listed } : {}),
                                ...(details.not_listed.length ? { details_not_listed: details.not_listed } : {}),
                                // Selbstauskunft zum Anbieterwechsel, nur wenn
                                // danach gefragt wurde. Ohne Einfluss auf den Rang.
                                ...(takeoverByKey.size ? { takeover: takeoverByKey.get(p.provider_key) ?? 'not_stated' } : {}),
                            },
                            // Die Fakten hinter der REIHENFOLGE — Verifikationstiefe,
                            // Antwortzeit, Bestaetigungsrate, Bewertungen aus Buchungen.
                            // Fakten, keine Gewichte (Canvas Sektion 2).
                            rank_basis: basis,
                            // Spec A §27: Preisangaben sind Klasse anonymous. Die
                            // Spanne ueber die Leistungen in den angefragten
                            // Bereichen, nur bei einer Waehrung — sonst keine.
                            price_range: priceRangeOf(viewByKey.get(p.provider_key) ?? [], rawCats),
                            // Handover 1.0 §5: geschaetzte Leistungsdauer, Klasse
                            // anonymous, ueber dieselben Leistungen wie die Spanne.
                            timeline_days: timelineRangeOf(viewByKey.get(p.provider_key) ?? [], rawCats),
                            markets_covered: coverage.marketsOf(p.provider_key),
                            _rank: total,
                            _confirmed: !confirmedMatch ? 0 : isFullMatch(fit, fitMarkets) && !detailsOpen ? 2 : 1,
                            _areas: Array.from(approvedAreas.get(p.provider_key) ?? []),
                            _region: p.region ?? null,
                        };
                };
                const listOf = (rows: typeof scored) => rows
                    .map(anonymize)
                    // Vollstaendige Treffer vor Teiltreffern vor den Optionen im
                    // Bereich; innerhalb der Gruppen entscheidet der Rang.
                    .sort((a: any, b: any) => (Number(b._confirmed) - Number(a._confirmed)) || (b._rank - a._rank))
                    // Der Buchstabe ist die Position in DIESER Liste (A, B, C …);
                    // die Beschreibung kommt aus freigegebenen Bereichen und Region.
                    .map(({ _rank, _confirmed, _areas, _region, ...pub }: any, i: number) => {
                        const title = publicTitle(i, _areas.map((a: string) => labels.get(a) ?? a), pub.region ?? _region);
                        return { ...pub, title: title.label, letter: title.letter, descriptor: title.descriptor, area_codes: [..._areas].sort(), descriptor_region: pub.region ?? _region };
                    });
                const anonProviders = listOf(fitting);
                // Ohne Passung kein Prozentwert, keine Stufe und keine Spanne fuer
                // Leistungen, die er in den angefragten Bereichen gar nicht hat.
                const outsideProviders = listOf(outside)
                    .map(({ match: _m, match_tier: _t, price_range: _pr, timeline_days: _td, ...rest }: any) => rest);

                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    // Says what the payload IS. There is no corpus lookup on this
                    // route and the assistant that would ground a real summary is
                    // feature-flagged off, so the string must not claim a
                    // synthesis that does not happen: everything below `laws`
                    // comes out of the deterministic engine.
                    overview_summary: engineFailed
                        ? "The compliance engine could not assess the requested markets. Obligations are missing, not absent."
                        : "Obligations identified by the compliance engine for the requested markets and domains.",
                    // 'failed': die Engine hat nicht gerechnet, `laws` ist leer,
                    // weil nichts geprueft wurde. Die Risk Map zeigt dann
                    // riskMapFailed mit dieser Referenz-ID, nicht "keine
                    // Pflichten". Die Anbieter bleiben drin (die Bereichsseite
                    // braucht nur sie); ob sie erscheinen, entscheidet die Flaeche.
                    laws_status: engineFailed ? 'failed' : 'ok',
                    ...(engineFailed ? { correlationId } : {}),
                    // Nur im isolierten Testmodus gesetzt: fiktive Anbieter und nicht
                    // freigegebene Zuordnungen. Die Oberflaeche sagt das dazu.
                    ...(testMode ? { test_mode: true } : {}),
                    providers: anonProviders,
                    // F2: nur gefuellt, wenn `providers` leer ist, weil niemand einen
                    // angefragten Bereich abdeckt. Ohne match — die UI zeigt sie
                    // getrennt und sagt, dass sie das Angefragte nicht abdecken.
                    providers_outside: outsideProviders,
                    // Bereich × Markt: deckt ein freigegebener Anbieter das ab?
                    // Nur Booleans je Zelle — kein Anbieter, keine Anzahl.
                    coverage: coverage.public,
                    // Land → 'current' | 'planned' | 'both' (Handover v1.1).
                    market_phase: marketPhase,
                    // Was geprueft wurde und was offen bleibt (CW-F01/F02):
                    // Pruefumfang, Laender ausserhalb davon, Lager mit eigenem
                    // Status. Nur Laendercodes und Statuswerte.
                    assessment,
                    // Woraus die Zeilen folgen: aus den gewaehlten Bereichen,
                    // oder — ohne Auswahl — aus den Antworten. Dann zaehlt
                    // `laws_held_back`, wie viele Zeilen ohne passende Antwort
                    // nicht gezeigt werden.
                    laws_basis: lawsBasis,
                    laws_held_back: lawsHeldBack,
                    laws_held_back_in: lawsHeldBackIn,
                    // Enriched obligations payload: severity + statute + penalty +
                    // cadence from the engine's editorial map. `state` mirrors the
                    // wizard: explicitly selected domains are 'confirmed', the
                    // score-ranked top-up domains are 'likely'.
                    laws: engineResults.map((r) => ({
                        id: r.id,
                        // Eindeutig je Zeile; `id` ist die Vorlage und kommt
                        // seit CW-F04 je Rechtsgrundlage und Phase einmal vor.
                        key: r.key ?? r.id,
                        phase: r.phase ?? null,
                        // 'establishment' = die Zeile steht da, weil das
                        // Unternehmen dort seinen Sitz hat, nicht weil es dort
                        // verkauft. Die Risk Map sagt das dazu.
                        basis: r.basis ?? null,
                        // `<id>.<Land>`, wo die Pflicht in dem Land anders heisst.
                        title_key: r.labelKey ?? null,
                        title: r.label,
                        description: r.description,
                        domain: r.domain,
                        severity: r.severity,
                        markets: r.markets,          // [] = EU-wide
                        source: r.source ?? null,
                        // 'placeholder' = die Engine fuehrt hier KEINE Norm;
                        // `source` ist dann null, und die Karte sagt das, statt
                        // einen zitatfoermigen Platzhalter als Rechtsgrundlage
                        // zu drucken.
                        source_scope: r.scope ?? null,
                        // Verified EU legal basis — lets the risk map link the
                        // authoritative, always-current text instead of a plain
                        // paragraph string (EUR-Lex, work package B).
                        celex: r.celex ?? null,
                        source_url: r.sourceUrl ?? null,
                        // Was der Link oeffnet, wenn es nicht `source` ist: der
                        // EU-Rechtsakt hinter einer nationalen Fundstelle.
                        source_url_label: r.sourceUrlLabel ?? null,
                        // Amtliche Seiten zu einer Hinweiszeile (z. B. die
                        // Behoerden einzelner US-Gliedstaaten). `hint`: die
                        // Zeile behauptet keine Pflicht.
                        source_links: r.sourceLinks ?? null,
                        hint: r.hint ?? null,
                        // Entwurf (nur Testansicht eines Testkontos): fachlich
                        // noch nicht freigegeben.
                        draft: r.draft ?? false,
                        penalty: r.penalty ?? null,
                        // Der Schluessel, unter dem die UI `penalty` in der
                        // Sprache des Lesers zeigt (compliance.penaltyText.*).
                        // `penalty` selbst ist nur noch die englische Fassung.
                        penalty_key: r.penaltyKey ?? null,
                        penalty_max_eur: r.penaltyMaxEur ?? null,
                        // Die belegte Obergrenze mit Fundstelle und Stand.
                        // `penalty` bleibt daneben stehen, solange Flaechen
                        // davon leben — aber die Risikokarte liest ab jetzt
                        // diese hier, damit Karte und Bereichsseite nicht zwei
                        // verschiedene Zahlen zur selben Pflicht zeigen.
                        penalty_ceiling: r.penaltyCeiling ?? null,
                        due: r.due ?? null,
                        due_days: r.dueDays ?? null,
                        // ISO date an obligation starts to apply. Null for the
                        // vast majority (already in force); set where an act is
                        // adopted but not yet applicable, so the map can show a
                        // countdown instead of claiming the duty is live.
                        applies_from: r.appliesFrom ?? null,
                        // Der Beginn haengt an einem spaeteren Rechtsakt:
                        // applies_from ist dann der frueheste Tag.
                        applies_from_conditional: r.appliesFromConditional ?? false,
                        // Bis 23.10.2026: r.focus ? 'confirmed' : 'likely' —
                        // ein angeklickter Bereich galt als bestaetigt. Jetzt
                        // traegt nur eine Angabe "confirmed"; ohne Beleg "open".
                        // Die allgemeine VAT-Zeile ist nicht allein wegen des
                        // Ziellands "likely": Bei reinem Direktversand aus einem
                        // Drittland, den die Einfuhrregel bewertet, bleibt sie
                        // offen und nennt genau das. Wirkt nur, wo die
                        // Einfuhrregel wirkt (freigegeben oder Testansicht).
                        ...(genericVatRowOpenByDirectImport(scopeInput, { id: r.id, basis: r.basis, markets: r.markets, state: r.evidence.state }, { includeDrafts: previewRules })
                            ? { state: 'open' as const, evidence: { supports: r.evidence.supports, decides: [...r.evidence.decides.filter((d) => d !== 'establishment' && d !== 'establishment_assessment'), VAT_BASIS_BEYOND_DESTINATION] } }
                            : { state: r.evidence.state, evidence: { supports: r.evidence.supports, decides: r.evidence.decides, ...(r.evidence.ask?.length ? { ask: r.evidence.ask } : {}), ...(r.evidence.answered?.length ? { answered: r.evidence.answered } : {}) } }),
                        // Ob die Pflicht aus einem gewaehlten Bereich stammt oder
                        // aus dem Auffuellen der Engine (mind. vier Bereiche).
                        // Die Risk Map sagt das dazu (Variante 1, 25.10.2026),
                        // statt fremde Bereiche still unter "deine" zu mischen.
                        // Hat der Nutzer gar keinen Bereich gewaehlt ("I'm not
                        // sure what I need"), gibt es kein "nicht gewaehlt":
                        // keine Zeile traegt dann den Hinweis darauf.
                        focus: focusDomains.length ? r.focus : true,
                    })),
                }));
            } catch (err) {
                // Bis 2026-09-22: `400 { error: String(err) }` fuer JEDEN Fehler —
                // ein Datenbankausfall hiess "deine Anfrage ist falsch", die
                // interne Meldung ging roh an den Browser, und im Log stand
                // nichts. Der Nutzer sah "Risk Map failed" ohne Spur, der
                // Support hatte keine. Jetzt: Log mit Referenz-ID, 500, und
                // nach aussen nur die ID.
                structuredLog('error', 'Search failed', {
                    correlationId,
                    errorCode: 'ERR_SEARCH',
                    severity: 'error',
                    route: '/api/v1/search',
                    // Die Ursache gehoert ins Log, nicht in die Antwort. Gekappt,
                    // weil ein PostgREST-Fehlertext beliebig lang sein kann.
                    detail: String(err).slice(0, 500),
                });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Search failed', correlationId }));
            }
        });
    } else if (req.method === 'POST' && req.url === '/api/v1/assistant/chat') {
        // Chatbot plan phase ②: RAG assistant over knowledge_chunks +
        // jurisdiction_facts (assistant.ts). 503 until LLM_API_KEY (Scaleway) is set.
        handleAssistantChat(req, res, correlationId, ip, { userId: authUserId, email: authEmail });
    } else if (req.method === 'POST' && req.url === '/api/v1/assistant/checkout') {
        // Phase ③: Stripe Checkout for Assistant Pro (12 $/month).
        handleAssistantCheckout(req, res, correlationId, { userId: authUserId, email: authEmail }, ip);
    } else if (req.method === 'GET' && /^\/api\/v1\/provider\/[a-z0-9-]+\/subscription$/.test(req.url || '')) {
        // Das eigene Abo: Tarif, Zyklus, Periode und die waehlbaren Tarife.
        // Nur fuer den Anbieter selbst (Ownership-Guard oben) — Spec B haelt
        // Abo-Daten aus allem Nutzerseitigen heraus.
        await handleSubscriptionGet(res, correlationId, (req.url || '').split('/')[4]);
    } else if (req.method === 'POST' && /^\/api\/v1\/provider\/[a-z0-9-]+\/subscription$/.test(req.url || '')) {
        // Tarifwahl. Legt das Abo an; die Abo-RECHNUNG stellt weiter der
        // Monatslauf (/admin/billing/run) — es gibt kein Stripe-Abo, sonst
        // wuerde zweimal abgerechnet.
        await handleSubscriptionSelect(req, res, correlationId, caller, (req.url || '').split('/')[4]);
    } else if (req.method === 'POST' && /^\/api\/v1\/provider\/[a-z0-9-]+\/subscription\/schedule$/.test(req.url || '')) {
        // Wechsel und Kuendigung zum Verlaengerungstermin (ADR-0006 B2/C2):
        // vormerken oder zuruecknehmen. Derselbe Ownership-Guard wie oben.
        await handleSubscriptionSchedule(req, res, correlationId, caller, (req.url || '').split('/')[4]);
    } else if (req.method === 'PATCH' && /^\/api\/v1\/admin\/bookings\/[0-9a-f-]+\/dispute$/.test(req.url || '')) {
        // Phase 5: der Admin entscheidet einen Widerspruch (upheld | dismissed). Server-Key only.
        res.setHeader('x-correlation-id', correlationId);
        if (!authViaApiKey) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Dispute decisions are admin-only', correlationId }));
        } else {
            await handleAdminDispute(req, res, correlationId, (req.url || '').split('/')[5]);
        }
    } else if (req.method === 'POST' && req.url === '/api/v1/admin/provider-subscriptions') {
        // Admin-Zuweisung: {provider_key, action: 'start'|'end', ...}.
        await handleAdminSubscription(req, res, correlationId, caller);
    } else if (req.method === 'GET' && /^\/api\/v1\/provider\/[a-z0-9-]+\/billing\/preview$/.test(req.url || '')) {
        // Current-period charge preview for the provider billing page (pricing
        // decision 2026-08-09) — behind the normal auth gate, no Stripe needed.
        await handleBillingPreview(res, correlationId, (req.url || '').split('/')[4]);
    } else if (req.method === 'POST' && req.url === '/api/v1/admin/billing/run') {
        // Monthly platform-fee run (billing.ts) — server-to-server key only.
        handleBillingRun(req, res, correlationId, authViaApiKey);
    } else if (req.url?.startsWith('/api/v1/admin/areas/') || req.url?.startsWith('/api/v1/admin/audit') || req.url?.startsWith('/api/v1/admin/operating-costs')) {
        // Admin-Cockpit (Ueberarbeitung 06.12.2026): ein Lesemodell je Bereich,
        // das Audit-Protokoll mit Suche und die von Hand erfassten Ausgaben.
        // Alles adminAreas.ts — Admin-JWT oder Server-Key.
        res.setHeader('x-correlation-id', correlationId);
        const send = (status: number, body: unknown) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
        const u = new URL(req.url, 'http://localhost');
        if (!authViaApiKey && !authIsAdmin) {
            send(403, { errorCode: 'FORBIDDEN', message: 'Admin cockpit is admin-only', correlationId });
        } else if (req.method === 'GET' && u.pathname.startsWith('/api/v1/admin/areas/')) {
            const area = u.pathname.slice('/api/v1/admin/areas/'.length) as AreaName;
            if (!AREAS.includes(area)) {
                send(404, { errorCode: 'NOT_FOUND', message: `Unknown area: ${area.slice(0, 40)}`, correlationId });
            } else {
                try {
                    const { meta, data } = await buildArea(area, { correlationId, readiness: () => dependencyReport(connectedCalendarGrants) });
                    send(200, { ok: true, area, ...meta, data, correlationId });
                } catch (err) {
                    structuredLog('error', 'Admin area build failed', { correlationId, errorCode: 'ERR_ADMIN_AREA', severity: 'error', route: u.pathname, detail: String(err).slice(0, 200) });
                    send(500, { errorCode: 'INTERNAL', message: 'Admin area build failed', correlationId });
                }
            }
        } else if (req.method === 'GET' && u.pathname === '/api/v1/admin/audit') {
            try {
                const limit = Number(u.searchParams.get('limit') ?? 50);
                const result = await loadAudit({
                    q: u.searchParams.get('q') ?? undefined, from: u.searchParams.get('from') ?? undefined,
                    to: u.searchParams.get('to') ?? undefined, before: u.searchParams.get('before') ?? undefined,
                    limit: Number.isFinite(limit) ? limit : 50,
                });
                send(200, { ok: true, ...result, correlationId });
            } catch (err) {
                structuredLog('error', 'Admin audit failed', { correlationId, errorCode: 'ERR_ADMIN_AUDIT', severity: 'error', route: u.pathname, detail: String(err).slice(0, 200) });
                send(500, { errorCode: 'INTERNAL', message: 'Failed to load audit log', correlationId });
            }
        } else if (req.method === 'POST' && u.pathname === '/api/v1/admin/operating-costs') {
            let raw = '';
            req.on('data', (chunk: any) => { raw += chunk.toString(); if (raw.length > 10_000) req.destroy(); });
            req.on('end', async () => {
                let body: unknown;
                try { body = raw ? JSON.parse(raw) : {}; } catch { send(400, { errorCode: 'INVALID_JSON', message: 'Body is not JSON', correlationId }); return; }
                const v = validateCost(body);
                if (!v.ok) { send(400, { errorCode: 'VALIDATION_ERROR', field: v.field, message: `Invalid field: ${v.field}`, correlationId }); return; }
                try {
                    const rows = (await supabaseApi.insert('operating_costs', { ...v.row, created_by: authUserId })) as unknown[];
                    await supabaseApi.insert('event_log', { type: 'operating_cost_added', payload: { category: v.row.category, recurrence: v.row.recurrence, correlationId } }).catch(() => { /* Audit-Spur best effort */ });
                    send(201, { ok: true, cost: rows[0] ?? null, correlationId });
                } catch (err) {
                    structuredLog('error', 'Operating cost insert failed', { correlationId, errorCode: 'ERR_OPERATING_COST', severity: 'error', route: u.pathname, detail: String(err).slice(0, 200) });
                    send(500, { errorCode: 'INTERNAL', message: 'Failed to save expense', correlationId });
                }
            });
        } else if (req.method === 'DELETE' && /^\/api\/v1\/admin\/operating-costs\/[0-9a-f-]{36}$/i.test(u.pathname)) {
            const id = u.pathname.split('/').pop()!;
            try {
                const removed = (await supabaseApi.remove('operating_costs', { id })) as unknown[];
                if (!removed.length) { send(404, { errorCode: 'NOT_FOUND', message: 'Expense not found', correlationId }); return; }
                await supabaseApi.insert('event_log', { type: 'operating_cost_removed', payload: { correlationId } }).catch(() => { /* Audit-Spur best effort */ });
                send(200, { ok: true, correlationId });
            } catch (err) {
                structuredLog('error', 'Operating cost delete failed', { correlationId, errorCode: 'ERR_OPERATING_COST', severity: 'error', route: u.pathname, detail: String(err).slice(0, 200) });
                send(500, { errorCode: 'INTERNAL', message: 'Failed to delete expense', correlationId });
            }
        } else {
            send(405, { errorCode: 'METHOD_NOT_ALLOWED', message: 'Method not allowed', correlationId });
        }
    } else if (req.method === 'GET' && req.url?.startsWith('/api/v1/admin/cockpit')) {
        // Founder cockpit read-model: five lenses aggregated across the live
        // systems (cockpit.ts) — Admin-JWT oder Server-Key.
        res.setHeader('x-correlation-id', correlationId);
        if (!authViaApiKey && !authIsAdmin) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Cockpit is admin-only', correlationId }));
        } else {
            try {
                const cockpit = await buildCockpit(correlationId);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, cockpit, correlationId }));
            } catch (err) {
                structuredLog('error', 'Cockpit build failed', { correlationId, errorCode: 'ERR_COCKPIT', severity: 'error', route: req.url, detail: String(err).slice(0, 200) });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Cockpit build failed', correlationId }));
            }
        }
    } else if (req.method === 'GET' && (req.url === '/api/v1/admin/readiness' || req.url === '/api/v1/admin/readiness?fresh=1')) {
        // Anbindungen mit ihren Schluesseln lesend pruefen (dependencyCheck.ts).
        // Nur Server-Key oder Admin: die Antwort nennt, was konfiguriert ist.
        res.setHeader('x-correlation-id', correlationId);
        if (!authViaApiKey && !authIsAdmin) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'The readiness report is admin-only', correlationId }));
        } else {
            try {
                const report = await dependencyReport(connectedCalendarGrants, { fresh: req.url.endsWith('?fresh=1') });
                // 503 statt 200, damit ein Lauf von aussen ohne JSON-Kenntnis rot wird.
                res.writeHead(report.ok ? 200 : 503, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ...report, correlationId }));
            } catch (err) {
                structuredLog('error', 'Readiness report failed', { correlationId, errorCode: 'ERR_DEPENDENCY_CHECK', severity: 'error', route: req.url, detail: String(err).slice(0, 200) });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Readiness report failed', correlationId }));
            }
        }
    } else if (req.method === 'POST' && req.url === '/api/v1/admin/watchers/tick') {
        // Force one SLA-watcher tick now (Beta verification) — server-to-server
        // key only. Runs the same pass the scheduler runs every WATCHERS_TICK_MS.
        res.setHeader('x-correlation-id', correlationId);
        if (!authViaApiKey) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'Watcher ticks are admin-only', correlationId }));
        } else {
            try {
                const summary = await runWatcherTick();
                // Ein uebersprungener Lauf hat nichts getan — kein 200 mit
                // lauter Nullen, das sah fuer den Workflow wie ein Lauf aus.
                if (summary.skipped) {
                    res.writeHead(202, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: false, skipped: true, message: 'A watcher tick is still running — this one did nothing', correlationId }));
                    return;
                }
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true, summary, correlationId }));
            } catch {
                structuredLog('error', 'Watcher tick failed', { correlationId, errorCode: 'ERR_WATCHER_TICK', severity: 'error', route: req.url });
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'Watcher tick failed', correlationId }));
            }
        }
    } else if (req.method === 'POST' && req.url === '/api/v1/assistant/verify') {
        // Phase ③: verify-on-return — confirms the subscription after checkout.
        handleAssistantVerify(req, res, correlationId, { userId: authUserId, email: authEmail });
    } else if (req.method === 'GET' && req.url === '/api/v1/dashboard') {
        // Kennzahlen des Arbeitsbereichs aus echten Zeilen (dashboard.ts).
        await handleDashboard(res, correlationId, authUserId);
    } else if (req.method === 'GET' && /^\/api\/v1\/domain\/[a-z-]+$/.test(req.url || '')) {
        // Bereichs-Querschnitt: die Pflichten EINES Bereichs ueber alle
        // Sitzungen des Nutzers (domain.ts, Canvas "Bereichsseite" 2026-09-13).
        await handleDomain(res, correlationId, authUserId, (req.url || '').split('/').pop() as string);
    } else if (req.method === 'POST' && req.url === '/api/v1/auth/adopt') {
        // Signup adoption: the signed-in account claims its guest sessions (adoption.ts).
        handleAuthAdopt(req, res, correlationId, { userId: authUserId, email: authEmail });
    } else {
        res.setHeader('x-correlation-id', correlationId);
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ errorCode: 'NOT_FOUND', message: 'Not Found', correlationId }));
    }
});

/** Die Kalenderfreigaben, an denen Buchungen haengen (eine je verbundenem Anbieter). */
async function connectedCalendarGrants(): Promise<string[]> {
    const rows = (await supabaseApi.selectWhere('providers', { select: 'nylas_grant_id', nylas_grant_id: 'not.is.null' }, { order: 'provider_key.asc', limit: 1000 })) as Array<{ nylas_grant_id?: unknown }>;
    return rows.map((r) => r.nylas_grant_id).filter((g): g is string => typeof g === 'string' && g.length > 0);
}

const PORT = process.env.PORT || 3005;
server.listen(PORT, () => {
    console.log(`Compliance API running on port ${PORT}`);
    // Start the autonomous SLA watchers (reminder / breach / expiry). Shadow-first
    // by default (WATCHERS_SHADOW=true): computes and logs intended actions without
    // sending mail or mutating state until explicitly switched live.
    startSlaWatchers();
    startSchemaCheck();
    // Stuendlich: antworten Stripe, Resend, Nylas, das LLM und Supabase noch?
    startDependencyMonitor(connectedCalendarGrants, (r) => { void recordDependencyCheck(r); });
});
