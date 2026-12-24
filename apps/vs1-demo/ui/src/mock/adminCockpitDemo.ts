// ─── Demo-Daten fürs Admin-Cockpit (nur Mock-Modus) ───────────────────────────
// Antworten in der Form von services/compliance-api/src/adminAreas.ts, damit
// `npm run dev:ui` mit VITE_MOCK_API=1 die Seiten ohne Backend zeigt. Die
// Zahlen entsprechen den abgenommenen Figma-Screens (06.12.2026).
//
// Diese Datei wird NUR von mock/demoApi.ts geladen. Das Cockpit selbst fällt
// nie auf Demo-Daten zurück: scheitert die echte API, zeigt es den Fehler.

const DAY = 86_400_000;
const now = () => Date.now();
const ago = (h: number) => new Date(now() - h * 3_600_000).toISOString();
const dayIso = (d: number) => new Date(now() - d * DAY).toISOString().slice(0, 10);

function months(n = 6): string[] {
  const d = new Date();
  return Array.from({ length: n }, (_, i) => {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (n - 1 - i), 1));
    return x.toISOString().slice(0, 7);
  });
}
const days = (n: number) => Array.from({ length: n }, (_, i) => dayIso(n - 1 - i));

let COSTS = [
  { id: '7c1d0e52-1b7a-4a6e-9a4a-1f0c3b2a9d01', booked_on: dayIso(5), category: 'infrastructure', vendor: 'Supabase', note: 'Pro-Plan', amount_cents: 2500, currency: 'EUR', recurrence: 'monthly' },
  { id: '7c1d0e52-1b7a-4a6e-9a4a-1f0c3b2a9d02', booked_on: dayIso(5), category: 'ai', vendor: 'Scaleway', note: 'Generative APIs', amount_cents: 29600, currency: 'EUR', recurrence: 'once' },
  { id: '7c1d0e52-1b7a-4a6e-9a4a-1f0c3b2a9d03', booked_on: dayIso(40), category: 'software', vendor: 'Figma', note: null, amount_cents: 1500, currency: 'EUR', recurrence: 'monthly' },
  { id: '7c1d0e52-1b7a-4a6e-9a4a-1f0c3b2a9d04', booked_on: dayIso(60), category: 'legal', vendor: 'Kanzlei Vertragsprüfung', note: 'AGB Anbieter', amount_cents: 120000, currency: 'EUR', recurrence: 'once' },
];

function finance() {
  const m = months();
  const lead = [62000, 81000, 99000, 128000, 152000, 171000];
  const partner = [98000, 106000, 118000, 131000, 139000, 147000];
  // Ist = nur gebucht; Wiederkehrendes ohne Buchung im Monat ist Prognose (wie adminAreas.ts).
  const sumOf = (hit: (c: (typeof COSTS)[number], start: string) => boolean) => COSTS.reduce((n, c) => n + (hit(c, c.booked_on.slice(0, 7)) ? c.amount_cents : 0), 0);
  const costsBy = m.map((key, i) => ({ EUR: sumOf((_, start) => start === key) + [120000, 125000, 131000, 138000, 142000, 0][i] }));
  const plannedBy = m.map((key) => ({ EUR: sumOf((c, start) => start < key && (c.recurrence === 'monthly' || (c.recurrence === 'yearly' && start.slice(5) === key.slice(5)))) }));
  return {
    fx: { EUR: 1, USD: 0.92 },
    months: m,
    revenue: {
      leadFees: lead.map((v) => ({ USD: Math.round(v / 0.92) })),
      partnerSubscriptions: partner.map((v) => ({ EUR: v })),
      monitoring: null,
      affiliate: null,
    },
    expenses: costsBy,
    expensesPlanned: plannedBy,
    mrr: { USD: 159800 },
    subscriptions: { partnerActive: 14, partnerPastDue: 1, monitoringActive: 6 },
    openInvoices: [
      { invoice_number: 'C360-2026-11-014', provider_key: 'meridian-legal', amount_cents: 9900, currency: 'USD', due_at: ago(24 * 9), overdue: true },
      { invoice_number: 'C360-2026-11-021', provider_key: 'baltika-tax', amount_cents: 4900, currency: 'USD', due_at: ago(24 * 2), overdue: true },
      { invoice_number: 'C360-2026-12-003', provider_key: 'dahlmann-cpa', amount_cents: 9900, currency: 'USD', due_at: ago(-24 * 12), overdue: false },
    ],
    costs: [...COSTS].sort((a, b) => b.booked_on.localeCompare(a.booked_on)),
    missing: [
      { key: 'monitoring_revenue', reason: 'Monitoring-Abos rechnet Stripe direkt ab; im Bestand steht nur der Status, kein Betrag.' },
      { key: 'affiliate', reason: 'Es gibt noch keine Affiliate-Quelle.' },
    ],
  };
}

function leads() {
  const countries = ['DE', 'AT', 'FR', 'NL', 'PL', 'IT'];
  return {
    leads30: 36, leadsPrev30: 29, proposalRate: 0.71, refundRate: 0.11, heldRate: 0.89,
    matrix: {
      areas: [
        { code: 'vat', label: 'VAT & indirect tax' }, { code: 'customs', label: 'Customs & trade' },
        { code: 'data_protection', label: 'Data protection' }, { code: 'epr', label: 'Packaging & EPR' },
        { code: 'product_safety', label: 'Product safety' },
      ],
      countries,
      cells: [[9, 3, 4, 2, 1, 1], [3, 1, 2, 2, 0, 1], [2, 1, 1, 0, 0, 0], [1, 0, 1, 0, 0, 0], [0, 0, 1, 0, 0, 0]],
    },
    topProviders: [
      { provider_key: 'dahlmann-cpa', leads: 9 }, { provider_key: 'baltika-tax', leads: 7 }, { provider_key: 'lex-partners', leads: 6 },
      { provider_key: 'nova-compliance', leads: 5 }, { provider_key: 'meridian-legal', leads: 4 },
    ],
    missing: [{ key: 'leakage', reason: 'Kontakte außerhalb der Plattform werden nicht gemessen — es gibt noch keine Grundlage, um Abwanderung zu zählen.' }],
  };
}

function demand() {
  const d = days(14);
  return {
    sessions7: 312, sessionsPrev7: 268,
    funnel: [{ key: 'saved', count: 641 }, { key: 'scoped', count: 602 }, { key: 'booked', count: 44 }],
    topMarkets: [{ market: 'DE', sessions: 401 }, { market: 'FR', sessions: 188 }, { market: 'NL', sessions: 121 }, { market: 'AT', sessions: 96 }, { market: 'PL', sessions: 71 }, { market: 'IT', sessions: 64 }],
    marketRequests: [
      { market: 'BR', requests: 11, notify: 7, open: 11, domains: ['vat', 'customs'], oldest: ago(24 * 41) },
      { market: 'MX', requests: 6, notify: 4, open: 6, domains: ['vat'], oldest: ago(24 * 22) },
      { market: 'JP', requests: 4, notify: 1, open: 4, domains: ['product_safety'], oldest: ago(24 * 15) },
      { market: 'CH', requests: 3, notify: 3, open: 0, domains: ['vat'], oldest: ago(24 * 60) },
    ],
    series: { dates: d, sessions: [31, 38, 35, 42, 40, 39, 43, 41, 47, 44, 46, 45, 43, 46] },
    missing: [{ key: 'wizard_steps', reason: 'Einzelne Wizard-Schritte werden nicht protokolliert; der Trichter zeigt, was der Bestand belegt.' }],
  };
}

function supply() {
  const areas = ['vat', 'customs', 'data_protection', 'epr', 'product_safety'];
  const countries = ['DE', 'FR', 'NL', 'AT', 'PL', 'BR'];
  return {
    pipeline: [{ key: 'applied', count: 3 }, { key: 'invited', count: 4 }, { key: 'onboarding', count: 5 }, { key: 'verifying', count: 2 }, { key: 'live', count: 16 }],
    applicationsWaiting: 3,
    providers: { live: 16, onboarding: 7, paused: 1, suspended: 0, ended: 1 },
    coverage: {
      areas, countries,
      supply: [[6, 3, 2, 2, 1, 0], [3, 1, 1, 1, 0, 0], [2, 1, 0, 1, 0, 0], [1, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0]],
      demand: [[140, 61, 40, 30, 22, 11], [62, 30, 22, 12, 9, 6], [41, 12, 9, 6, 4, 0], [20, 11, 4, 2, 1, 0], [9, 6, 2, 1, 1, 0]],
    },
    expiringEvidence: [
      { provider_key: 'lex-partners', evidence_type: 'insurance', expires_at: dayIso(-6), days: 6 },
      { provider_key: 'baltika-tax', evidence_type: 'professional_licence', expires_at: dayIso(-19), days: 19 },
      { provider_key: 'nova-compliance', evidence_type: 'incorporation', expires_at: dayIso(-44), days: 44 },
    ],
    evidenceToReview: [{ id: 'ev-packwise-taxid-2', provider_key: 'packwise', evidence_type: 'tax_id', since: dayIso(0), reason: 'resubmitted' }],
  };
}

function quality() {
  return {
    cases: [
      { kind: 'dispute', provider_key: 'meridian-legal', since: ago(30), stage: 'open', ref: 'b-1041' },
      { kind: 'incident', provider_key: 'baltika-tax', since: ago(52), stage: 'no_show', ref: null },
      { kind: 'enforcement', provider_key: 'nova-compliance', since: ago(24 * 6), stage: 'appeal', ref: null },
    ],
    providers: [
      { provider_key: 'baltika-tax', rating: 4.1, reviews: 12, incidents30: 1, enforcementOpen: 0 },
      { provider_key: 'nova-compliance', rating: 4.3, reviews: 7, incidents30: 0, enforcementOpen: 1 },
      { provider_key: 'meridian-legal', rating: 4.5, reviews: 9, incidents30: 0, enforcementOpen: 0 },
      { provider_key: 'dahlmann-cpa', rating: 4.9, reviews: 21, incidents30: 0, enforcementOpen: 0 },
      { provider_key: 'lex-partners', rating: 4.7, reviews: 14, incidents30: 0, enforcementOpen: 0 },
      { provider_key: 'atlas-steuer', rating: null, reviews: 0, incidents30: 0, enforcementOpen: 0 },
    ],
    reviews: { count: 63, avgRating: 4.6, last30: 18 },
  };
}

/** Zeitpunkt der letzten „Jetzt prüfen“-Anfrage im Mock. */
let lastCheck: number | null = null;

function system() {
  const names = ['database', 'stripe', 'mail', 'calendar', 'calendar_grants', 'llm'];
  const history = Array.from({ length: 24 }, (_, i) => {
    const h = 23 - i;
    return {
      checked_at: ago(h),
      ok: !(h === 9),
      checks: names.map((name) => ({ name, state: name === 'calendar_grants' && h === 9 ? 'degraded' : 'ok', ms: name === 'llm' ? 420 : 120 })),
    };
  });
  return {
    current: {
      ok: true, checkedAt: lastCheck ? new Date(lastCheck).toISOString() : ago(0.2), cached: true, required: ['database', 'stripe', 'mail'], unknownRequired: [],
      checks: names.map((name) => ({ name, state: 'ok', ms: name === 'llm' ? 412 : 96 })),
    },
    history,
    watchers: { runs24: 288, failed24: 0, lastRanAt: ago(0.05), shadow: true, expectedEveryMs: 300000, enabled: true },
    errors7: [
      { type: 'email_failed', count: 2, last: ago(30) },
      { type: 'calendar_event_failed', count: 1, last: ago(70) },
    ],
    schema: { state: 'current', missing: 0 },
    build: { env: 'staging', commit: '67108b7f' },
    missing: [
      { key: 'uptime', reason: 'Kein externer Uptime-Monitor angebunden — die Prüfung hier läuft im selben Prozess wie die API.' },
      { key: 'ci', reason: 'CI-Läufe liegen bei GitHub und sind nicht angebunden.' },
    ],
  };
}

function privacy() {
  const d = days(14);
  return {
    ai30: { requests: 412, redacted: 38 },
    reveals30: 36, retentionDeleted30: 12, agreements30: 54,
    series: { dates: d, requests: [22, 31, 28, 30, 26, 34, 29, 33, 27, 30, 35, 31, 28, 30], redacted: [2, 3, 2, 4, 1, 3, 2, 3, 2, 3, 4, 3, 2, 4] },
    usage: {
      calls30: 824, failed30: 3, promptTokens30: 1_840_000, completionTokens30: 412_000, unmetered30: 0,
      byModel: [
        { model: 'mistral-small-3.2-24b-instruct-2506', operation: 'chat', calls: 412, promptTokens: 1_310_000, completionTokens: 412_000, costCents: 34 },
        { model: 'qwen3-embedding-8b', operation: 'embed', calls: 412, promptTokens: 530_000, completionTokens: 0, costCents: 1 },
      ],
      monthCostCents: 29600, budgetCents: 40000, priced: true,
    },
    missing: [{ key: 'upload_gate', reason: 'Das Upload-Gate protokolliert Grenzübertritte bisher nur ins Server-Log, nicht in eine Tabelle — Uploads und Sperren lassen sich hier noch nicht zählen.' }],
  };
}

function today() {
  return {
    inbox: [
      { kind: 'applications', count: 3, detail: null, to: 'applications' },
      { kind: 'disputes', count: 1, detail: null, to: 'quality' },
      { kind: 'invoices_overdue', count: 2, detail: 'C360-2026-11-014, C360-2026-11-021', to: 'finance' },
      { kind: 'evidence_submitted', count: 1, detail: 'packwise', to: 'providers' },
      { kind: 'provider_attention', count: 3, detail: 'meridian-legal, baltika-tax, nova-compliance', to: 'providers' },
      { kind: 'evidence_expiring', count: 1, detail: 'lex-partners', to: 'supply' },
      { kind: 'market_requests', count: 21, detail: 'BR, MX, JP', to: 'demand' },
    ],
    incomplete: false,
    pulse: {
      revenueMonth: { USD: Math.round(171000 / 0.92), EUR: 147000 },
      fx: { EUR: 1, USD: 0.92 },
      leads7: 14,
      sessions7: 312,
      system: { ok: true, failing: [], checked: 6, checkedAt: ago(0.2) },
    },
  };
}

const AUDIT_TYPES: Array<[string, Record<string, unknown>]> = [
  ['lead.revealed', { providerKey: 'dahlmann-cpa' }],
  ['scheduling_confirmed', { providerKey: 'dahlmann-cpa' }],
  ['invoice_issued', { providerKey: 'baltika-tax', status: 'open' }],
  ['assistant_chat', { redacted: true }],
  ['verification_decided', { providerKey: 'lex-partners', status: 'approved' }],
  ['email_failed', { reason: 'bounce' }],
  ['operating_cost_added', { kind: 'ai' }],
  ['dispute_opened', { providerKey: 'meridian-legal' }],
  ['retention_deleted', {}],
  ['enforcement_decided', { providerKey: 'nova-compliance', stage: 'warning' }],
];
const AUDIT = Array.from({ length: 120 }, (_, i) => {
  const [type, payload] = AUDIT_TYPES[i % AUDIT_TYPES.length];
  return { id: `evt-${i}`, type, payload, created_at: ago(i * 1.7 + 0.1), correlation_id: `c-${(4096 + i * 37).toString(16)}-${(i * 7919).toString(16).padStart(4, '0')}` };
});

export function adminCockpitRoute(method: string, p: string[], body: Record<string, unknown>, query: URLSearchParams): unknown {
  if (p[1] === 'areas' && method === 'GET') {
    const area = p[2];
    const data = ({ today, finance, leads, demand, supply, quality, system, privacy } as Record<string, () => unknown>)[area ?? ''];
    if (!data) return { __status: 404, errorCode: 'NOT_FOUND', message: `Unknown area: ${area}` };
    return { ok: true, area, generatedAt: new Date().toISOString(), unavailable: [], truncated: [], data: data() };
  }
  if (p[1] === 'readiness' && method === 'GET') {
    if (query.get('fresh') === '1') lastCheck = Date.now();
    return { ...system().current, cached: query.get('fresh') !== '1' };
  }
  if (p[1] === 'audit' && method === 'GET') {
    const q = (query.get('q') ?? '').toLowerCase();
    const before = query.get('before');
    const limit = Math.min(Number(query.get('limit') ?? 50) || 50, 200);
    const rows = AUDIT.filter((e) => (!q || e.type.toLowerCase().includes(q)) && (!before || e.created_at < before));
    const page = rows.slice(0, limit);
    return { ok: true, events: page, nextBefore: rows.length > limit ? page[page.length - 1].created_at : null };
  }
  if (p[1] === 'operating-costs' && !p[2] && method === 'POST') {
    const cost = { id: crypto.randomUUID(), currency: 'EUR', recurrence: 'once', note: null, ...body } as (typeof COSTS)[number];
    COSTS = [cost, ...COSTS];
    return { __status: 201, ok: true, cost };
  }
  if (p[1] === 'operating-costs' && p[2] && method === 'DELETE') {
    const before = COSTS.length;
    COSTS = COSTS.filter((c) => c.id !== p[2]);
    return COSTS.length < before ? { ok: true } : { __status: 404, errorCode: 'NOT_FOUND', message: 'Expense not found' };
  }
  return undefined;
}
