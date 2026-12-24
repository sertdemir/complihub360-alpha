import { ApiError, apiFetch } from './client';

// ─── Admin-Cockpit API (Überarbeitung 06.12.2026) ─────────────────────────────
// GET  /api/v1/admin/areas/:area      → Lesemodell je Bereich (services/compliance-api/src/adminAreas.ts)
// GET  /api/v1/admin/audit            → Betriebsprotokoll mit Suche und Seiten
// POST /api/v1/admin/operating-costs  → Ausgabe von Hand erfassen
// DELETE /api/v1/admin/operating-costs/:id
//
// Die Typen spiegeln den Server. Wie im Founder Cockpit: null heißt "nicht
// gemessen oder Quelle nicht lesbar", nie 0. Geld bleibt je Währung (Amounts);
// die Umrechnung nach EUR macht toEur() mit den Kursen aus `fx`.

/** Beträge je Währung, in Cent. */
export type Amounts = Record<string, number>;

export type AreaName = 'today' | 'finance' | 'leads' | 'demand' | 'supply' | 'quality' | 'system' | 'privacy';

export interface AreaResponse<T> {
  area: AreaName;
  generatedAt: string;
  unavailable: string[];
  truncated: string[];
  data: T;
}

export interface Missing<K extends string = string> { key: K; reason: string }

export type CostCategory = 'infrastructure' | 'ai' | 'software' | 'payments' | 'marketing' | 'legal' | 'other';
export const COST_CATEGORIES: CostCategory[] = ['infrastructure', 'ai', 'software', 'payments', 'marketing', 'legal', 'other'];
export type Recurrence = 'once' | 'monthly' | 'yearly';

export interface CostRow {
  id: string; booked_on: string; category: CostCategory; vendor: string; note?: string | null;
  amount_cents: number; currency: string; recurrence: Recurrence; created_at?: string;
}

export interface FinanceArea {
  fx: Record<string, number>;
  months: string[];
  revenue: { leadFees: Amounts[] | null; partnerSubscriptions: Amounts[] | null; monitoring: null; affiliate: null };
  /** Gebucht (Ist). */
  expenses: Amounts[] | null;
  /** Prognose aus wiederkehrenden Posten, im Monat noch nicht gebucht. */
  expensesPlanned?: Amounts[] | null;
  mrr: Amounts | null;
  subscriptions: { partnerActive: number; partnerPastDue: number | null; monitoringActive: number | null } | null;
  openInvoices: Array<{ invoice_number: string; provider_key: string; amount_cents: number; currency: string; due_at: string | null; overdue: boolean }> | null;
  costs: CostRow[] | null;
  missing: Missing<'monitoring_revenue' | 'affiliate'>[];
}

export interface LeadsArea {
  leads30: number | null;
  leadsPrev30: number | null;
  proposalRate: number | null;
  refundRate: number | null;
  heldRate: number | null;
  matrix: { areas: Array<{ code: string; label: string }>; countries: string[]; cells: number[][] } | null;
  topProviders: Array<{ provider_key: string; leads: number }> | null;
  missing: Missing<'leakage'>[];
}

export interface DemandArea {
  sessions7: number | null;
  sessionsPrev7: number | null;
  funnel: Array<{ key: 'saved' | 'scoped' | 'booked'; count: number }> | null;
  topMarkets: Array<{ market: string; sessions: number }> | null;
  marketRequests: Array<{ market: string; requests: number; notify: number; open: number; domains: string[]; oldest: string }> | null;
  series: { dates: string[]; sessions: number[] } | null;
  missing: Missing<'wizard_steps'>[];
}

export interface SupplyArea {
  pipeline: Array<{ key: 'applied' | 'invited' | 'onboarding' | 'verifying' | 'live'; count: number }> | null;
  applicationsWaiting: number | null;
  providers: { live: number; onboarding: number; paused: number; suspended: number; ended: number } | null;
  coverage: { areas: string[]; countries: string[]; supply: number[][]; demand: number[][] } | null;
  expiringEvidence: Array<{ provider_key: string; evidence_type: string; expires_at: string; days: number }> | null;
  /** Eingereichte Nachweise ohne Entscheidung; null, wenn eine Quelle fehlt. */
  evidenceToReview: Array<{ id: string; provider_key: string; evidence_type: string; since: string | null; reason: 'resubmitted' | 'answers_request' | 'new' }> | null;
}

export interface QualityArea {
  cases: Array<{ kind: 'dispute' | 'enforcement' | 'incident'; provider_key: string; since: string; stage: string; ref: string | null }> | null;
  providers: Array<{ provider_key: string; rating: number | null; reviews: number; incidents30: number; enforcementOpen: number }> | null;
  reviews: { count: number; avgRating: number | null; last30: number } | null;
}

export type DependencyState = 'ok' | 'not_configured' | 'rejected' | 'unreachable' | 'error' | string;
export interface DependencyCheck { name: string; state: DependencyState; ms: number; status?: number; note?: string }

export interface SystemArea {
  current: { ok: boolean; checkedAt: string; cached: boolean; required: string[]; unknownRequired: string[]; checks: DependencyCheck[] } | null;
  history: Array<{ checked_at: string; ok: boolean; checks: Array<{ name: string; state: string; ms: number }> }> | null;
  watchers: { runs24: number; failed24: number; lastRanAt: string | null; shadow: boolean; expectedEveryMs: number; enabled: boolean } | null;
  errors7: Array<{ type: string; count: number; last: string | null }> | null;
  schema: { state: string; missing: number } | null;
  build: { env: string | null; commit: string | null };
  missing: Missing<'uptime' | 'ci'>[];
}

export interface PrivacyArea {
  ai30: { requests: number; redacted: number } | null;
  reveals30: number | null;
  retentionDeleted30: number | null;
  agreements30?: number | null;
  series: { dates: string[]; requests: number[]; redacted: number[] } | null;
  usage: {
    calls30: number; failed30: number; promptTokens30: number; completionTokens30: number; unmetered30: number;
    byModel: Array<{ model: string; operation: string; calls: number; promptTokens: number; completionTokens: number; costCents: number | null }>;
    monthCostCents: number | null; budgetCents: number | null; priced: boolean;
  } | null;
  missing: Missing<'upload_gate'>[];
}

export type InboxKind = 'applications' | 'disputes' | 'invoices_overdue' | 'provider_attention' | 'evidence_submitted' | 'evidence_expiring' | 'market_requests' | 'system_failing' | 'watchers_silent';

export interface TodayArea {
  inbox: Array<{ kind: InboxKind; count: number; detail: string | null; to: string }>;
  incomplete: boolean;
  pulse: {
    revenueMonth: Amounts | null;
    fx: Record<string, number>;
    leads7: number | null;
    sessions7: number | null;
    system: { ok: boolean | null; failing: string[]; checked: number; checkedAt: string | null };
  };
}

export interface AreaMap {
  today: TodayArea; finance: FinanceArea; leads: LeadsArea; demand: DemandArea;
  supply: SupplyArea; quality: QualityArea; system: SystemArea; privacy: PrivacyArea;
}

export async function fetchArea<A extends AreaName>(area: A): Promise<AreaResponse<AreaMap[A]>> {
  const r = await apiFetch<AreaResponse<AreaMap[A]> & { ok?: boolean }>(`/api/v1/admin/areas/${area}`);
  // Eine generische 200 ohne Daten ist kein Ergebnis (useApiData-Befund 2026-09-20).
  if (!r || typeof r !== 'object' || !r.data || typeof r.data !== 'object') throw new Error('Admin area: unexpected response shape');
  return { area: r.area ?? area, generatedAt: r.generatedAt, unavailable: r.unavailable ?? [], truncated: r.truncated ?? [], data: r.data };
}

/**
 * Anbindungen sofort prüfen statt den Zwischenstand zu lesen. Der Server
 * antwortet mit 503, wenn ein Pflichtdienst ausgefallen ist — das ist ein
 * Prüfergebnis, kein Abbruch. Danach liefert der Bereich `system` diesen Stand.
 */
export async function runReadinessCheck(): Promise<void> {
  try {
    const r = await apiFetch<{ checks?: unknown }>('/api/v1/admin/readiness?fresh=1');
    if (!Array.isArray(r?.checks)) throw new Error('Readiness: unexpected response shape');
  } catch (e) {
    if (e instanceof ApiError && e.status === 503 && Array.isArray(e.body.checks)) return;
    throw e;
  }
}

export interface AuditEvent { id: string | null; type: string; payload: Record<string, unknown>; created_at: string | null; correlation_id: string | null }

export async function fetchAudit(q: { q?: string; from?: string; to?: string; before?: string; limit?: number } = {}): Promise<{ events: AuditEvent[]; nextBefore: string | null }> {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '') p.set(k, String(v));
  const qs = p.toString();
  const r = await apiFetch<{ events?: AuditEvent[]; nextBefore?: string | null }>(`/api/v1/admin/audit${qs ? `?${qs}` : ''}`);
  if (!Array.isArray(r?.events)) throw new Error('Audit: unexpected response shape');
  return { events: r.events, nextBefore: r.nextBefore ?? null };
}

export async function addCost(row: Omit<CostRow, 'id' | 'created_at'>): Promise<CostRow | null> {
  const r = await apiFetch<{ cost?: CostRow | null }>('/api/v1/admin/operating-costs', { method: 'POST', body: JSON.stringify(row) });
  return r?.cost ?? null;
}

export async function deleteCost(id: string): Promise<void> {
  await apiFetch(`/api/v1/admin/operating-costs/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/**
 * Beträge nach EUR. Fehlt für eine Währung der Kurs, bleibt sie in `missing`
 * und zählt NICHT mit — die Oberfläche sagt dann, dass die Summe unvollständig ist.
 */
export function toEur(a: Amounts | null | undefined, fx: Record<string, number>): { cents: number; missing: string[] } | null {
  if (!a) return null;
  let cents = 0;
  const missing: string[] = [];
  for (const [cur, v] of Object.entries(a)) {
    const rate = fx[cur.toUpperCase()];
    if (rate === undefined) { if (v) missing.push(cur.toUpperCase()); continue; }
    cents += Math.round(v * rate);
  }
  return { cents, missing };
}

export function sumAmounts(...list: Array<Amounts | null | undefined>): Amounts | null {
  if (list.some((a) => !a)) return null;
  const out: Amounts = {};
  for (const a of list) for (const [c, v] of Object.entries(a!)) out[c] = (out[c] ?? 0) + v;
  return out;
}
