import { describe, it, expect, vi } from 'vitest';
vi.mock('../supabase.js', () => ({ supabaseApi: {} }));

import {
    auditFilters, buildArea, computeDemand, computeSystem, computeFinance, computeLeads, computePrivacy, computeSupply, computeToday, costsByMonth,
    lastMonths, leadFeesByMonth, loadAudit, makeReader, parseFx, plannedCostsByMonth, tokenCostCents, validateCost, type CostRow,
} from '../adminAreas.js';

// ─── Admin-Cockpit (06.12.2026) ──────────────────────────────────────────────
// Was jede Zahl zaehlt, und dass eine fehlende Quelle null bleibt — nie 0.

const NOW = new Date('2026-12-06T12:00:00Z');
const d = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe('Grundlagen', () => {
    it('lastMonths: sechs Kalendermonate, aeltester zuerst, ueber den Jahreswechsel', () => {
        expect(lastMonths(NOW)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
        expect(lastMonths(new Date('2027-02-10T00:00:00Z'), 3)).toEqual(['2026-12', '2027-01', '2027-02']);
    });
    it('parseFx: EUR ist 1, Unsinn faellt weg', () => {
        expect(parseFx('USD=0.92, gbp = 1.17, XX=1, CHF=-2, JPY=abc')).toEqual({ EUR: 1, USD: 0.92, GBP: 1.17 });
        expect(parseFx(undefined)).toEqual({ EUR: 1 });
    });
    it('makeReader: Fehler → null und unavailable, volle Seite → truncated', async () => {
        const r = makeReader('t', async (t) => { if (t === 'kaputt') throw new Error('x'); return [1, 2]; }, NOW);
        expect(await r.rows('a', 'kaputt', {})).toBeNull();
        expect(await r.rows('b', 'ok', {}, { limit: 2 })).toEqual([1, 2]);
        expect(r.meta()).toMatchObject({ unavailable: ['a'], truncated: ['b'] });
    });
});

describe('Finanzen', () => {
    const cost = (o: Partial<CostRow>): CostRow => ({ id: 'c', booked_on: '2026-09-15', category: 'software', vendor: 'X', amount_cents: 1000, currency: 'EUR', recurrence: 'once', ...o });
    it('Ausgaben: Ist nur im gebuchten Monat, Wiederkehr als Prognose bis sie gebucht ist', () => {
        const months = lastMonths(NOW);
        const rows = [cost({ vendor: 'Einmal' }), cost({ vendor: 'Host', recurrence: 'monthly', amount_cents: 500, booked_on: '2026-10-01' }), cost({ vendor: 'Domain', recurrence: 'yearly', booked_on: '2025-08-20', amount_cents: 9900 })];
        const eur = (xs: Array<Record<string, number>>) => xs.map((a) => a.EUR ?? 0);
        expect(eur(costsByMonth(rows, months))).toEqual([0, 0, 1000, 500, 0, 0]);
        expect(eur(plannedCostsByMonth(rows, months))).toEqual([0, 9900, 0, 0, 500, 500]);
        // Im November gebucht, mit neuem Preis: Ist statt Prognose, und der neue Betrag gilt weiter.
        const booked = [...rows, cost({ vendor: 'host ', recurrence: 'monthly', amount_cents: 700, booked_on: '2026-11-03' })];
        expect(eur(costsByMonth(booked, months))).toEqual([0, 0, 1000, 500, 700, 0]);
        expect(eur(plannedCostsByMonth(booked, months))).toEqual([0, 9900, 0, 0, 0, 700]);
    });
    it('Lead-Gebuehren: nur captured und n/a, der juengste Zahlungsstatus zaehlt', () => {
        const months = lastMonths(NOW);
        const ledger = [
            { id: 'a', kind: 'charge', payment_status: 'pending', final_fee_cents: 4000, currency: 'USD', created_at: d(2) },
            { id: 'b', kind: 'charge', payment_status: 'captured', final_fee_cents: 3000, currency: 'USD', created_at: d(2) },
            { id: 'c', kind: 'credit', payment_status: 'captured', final_fee_cents: 3000, currency: 'USD', created_at: d(2) },
        ];
        const events = [{ ledger_id: 'a', status: 'captured', created_at: d(1) }, { ledger_id: 'b', status: 'refunded', created_at: d(1) }];
        expect(leadFeesByMonth(ledger, events, months)[5]).toEqual({ USD: 4000 });
    });
    it('fehlende Quellen bleiben null, offene Rechnungen sortiert ueberfaellig zuerst', () => {
        const f = computeFinance({
            now: NOW, fx: { EUR: 1 }, ledger: null, payEvents: [], costs: null, cockpit: null,
            invoices: [
                { invoice_number: 'A', provider_key: 'p', status: 'open', amount_cents: 100, currency: 'eur', due_at: d(-3) },
                { invoice_number: 'B', provider_key: 'p', status: 'open', amount_cents: 200, currency: 'EUR', due_at: d(3) },
                { invoice_number: 'C', provider_key: 'p', status: 'paid', amount_cents: 300, currency: 'EUR', paid_at: d(1) },
            ],
        });
        expect(f.revenue.leadFees).toBeNull();
        expect(f.expenses).toBeNull();
        expect(f.mrr).toBeNull();
        expect(f.revenue.partnerSubscriptions![5]).toEqual({ EUR: 300 });
        expect(f.openInvoices!.map((i) => [i.invoice_number, i.overdue])).toEqual([['B', true], ['A', false]]);
        // Am Faelligkeitstag selbst ist niemand im Verzug.
        const heute = computeFinance({ now: NOW, fx: {}, ledger: null, payEvents: null, costs: null, cockpit: null, invoices: [{ status: 'open', amount_cents: 1, due_at: '2026-12-06T00:00:00Z' }] });
        expect(heute.openInvoices![0].overdue).toBe(false);
        expect(f.missing.map((m) => m.key)).toEqual(['monitoring_revenue', 'affiliate']);
    });
});

describe('Leads, Nachfrage, Angebot', () => {
    it('Leads: Matrix Rechtsgebiet × Land, Abwanderung ist nicht gemessen', () => {
        const l = computeLeads({
            now: NOW, heldRate: 0.8, categories: [{ code: 'vat', label_en: 'VAT' }],
            ledger60: [
                { id: '1', kind: 'charge', final_fee_cents: 1, created_at: d(3), area_code: 'vat', countries: ['DE'], provider_key: 'p', booking_id: 'b1' },
                { id: '2', kind: 'charge', final_fee_cents: 1, created_at: d(5), area_code: 'vat', countries: ['AT', 'DE'], provider_key: 'p', booking_id: 'b2' },
                { id: '3', kind: 'charge', final_fee_cents: 1, created_at: d(45), area_code: 'vat', countries: ['DE'], provider_key: 'q', booking_id: null },
            ],
            payEvents: [{ ledger_id: '2', status: 'refunded' }],
            proposals: [{ type: 'lead_proposal_reported', payload: { bookingId: 'b1', proposalIssued: true } }],
        });
        expect(l).toMatchObject({ leads30: 2, leadsPrev30: 1, proposalRate: 0.5, refundRate: 0.5, heldRate: 0.8 });
        expect(l.matrix).toEqual({ areas: [{ code: 'vat', label: 'VAT' }], countries: ['DE', 'AT'], cells: [[2, 1]] });
        expect(l.missing[0].key).toBe('leakage');
    });
    it('Nachfrage: Trichter nur aus Belegtem, Marktanfragen je Markt', () => {
        const n = computeDemand({
            now: NOW,
            sessions30: [
                { created_at: d(1), country: 'DE', categories: ['vat'] },
                { created_at: d(2), markets: ['FR', 'DE'], categories: [] },
                { created_at: d(10), country: 'DE' },
            ],
            bookings30: [{ created_at: d(1) }],
            marketRequests: [
                { market: 'BR', domains: ['vat'], notify: true, notified_at: null, created_at: d(4) },
                { market: 'BR', domains: ['customs'], notify: false, notified_at: d(1), created_at: d(9) },
            ],
        });
        expect(n).toMatchObject({ sessions7: 2, sessionsPrev7: 1 });
        expect(n.funnel!.map((s) => s.count)).toEqual([3, 1, 1]);
        expect(n.funnel!.map((s) => s.key)).toEqual(['saved', 'scoped', 'booked']);
        expect(n.marketRequests![0]).toMatchObject({ market: 'BR', requests: 2, notify: 1, open: 1, oldest: d(9) });
        expect(computeDemand({ now: NOW, sessions30: null, bookings30: [], marketRequests: null }).funnel).toBeNull();
    });
    it('Angebot: Luecke = Nachfrage ohne freigegebene Abdeckung, Nachweise mit Resttagen', () => {
        const s = computeSupply({
            now: NOW,
            applications: [{ status: 'received', created_at: d(1) }, { status: 'invited', created_at: d(1) }],
            providers: [{ provider_key: 'a', lifecycle_status: 'active' }, { provider_key: 'b', lifecycle_status: 'under_verification' }],
            services: [{ id: 's1', service_code: 'vat', status: 'approved' }, { id: 's2', service_code: 'vat', status: 'draft' }],
            coverage: [{ service_id: 's1', country_code: 'DE', status: 'approved' }, { service_id: 's2', country_code: 'FR', status: 'approved' }],
            sessions90: [{ created_at: d(1), country: 'FR', categories: ['vat'] }],
            evidence: [{ provider_key: 'a', evidence_type: 'insurance', expires_at: '2026-12-16', result: 'reviewed' }, { provider_key: 'a', evidence_type: 'x', expires_at: '2026-12-10', result: 'expired' }],
        });
        expect(s.pipeline!.map((p) => p.count)).toEqual([1, 1, 0, 1, 1]);
        const fr = s.coverage!.countries.indexOf('FR');
        expect(s.coverage!.supply[0][fr]).toBe(0);
        expect(s.coverage!.demand[0][fr]).toBe(1);
        expect(s.expiringEvidence).toEqual([{ provider_key: 'a', evidence_type: 'insurance', expires_at: '2026-12-16', days: 10 }]);
    });
});

describe('Privacy & AI', () => {
    it('Kosten nur mit beiden Preisen, Schaetzung in EUR-Cent', () => {
        expect(tokenCostCents(1_000_000, 500_000, { inEur: 0.15, outEur: 0.35 })).toBe(33);
        expect(tokenCostCents(1, 1, { inEur: 0.15, outEur: null })).toBeNull();
        const p = computePrivacy({
            now: NOW, env: { LLM_MONTHLY_BUDGET_EUR: '400' },
            events30: [{ type: 'assistant_chat', timestamp: d(0), payload: { redacted: true } }, { type: 'assistant_chat', timestamp: d(1), payload: {} }, { type: 'lead.revealed', timestamp: d(1) }],
            usage30: [{ created_at: d(0), operation: 'chat', model: 'm', prompt_tokens: 100, completion_tokens: 50, ok: true }, { created_at: d(0), operation: 'embed', model: 'e', prompt_tokens: null, completion_tokens: null, ok: false }],
        });
        expect(p.ai30).toEqual({ requests: 2, redacted: 1 });
        expect(p.series!.requests.at(-1)).toBe(1);
        expect(p.usage).toMatchObject({ calls30: 2, failed30: 1, unmetered30: 1, priced: false, monthCostCents: null, budgetCents: 40000 });
        expect(p.missing[0].key).toBe('upload_gate');
    });
    it('Embeddings mit eigenem Preis, sonst zum Chat-Eingangspreis', () => {
        const usage30 = [
            { created_at: d(0), operation: 'chat', model: 'm', prompt_tokens: 1_000_000, completion_tokens: 1_000_000, ok: true },
            { created_at: d(0), operation: 'embed', model: 'e', prompt_tokens: 10_000_000, completion_tokens: null, ok: true },
        ];
        const base = { LLM_PRICE_EUR_PER_MTOK_IN: '0.15', LLM_PRICE_EUR_PER_MTOK_OUT: '0.35' };
        // Chat 0,15 + 0,35 = 50 ct; Embed 10 M × 0,01 = 10 ct
        expect(computePrivacy({ now: NOW, env: { ...base, LLM_PRICE_EUR_PER_MTOK_EMBED: '0.01' }, events30: [], usage30 }).usage!.monthCostCents).toBe(60);
        // ohne Embed-Preis: 10 M × 0,15 = 150 ct
        expect(computePrivacy({ now: NOW, env: base, events30: [], usage30 }).usage!.monthCostCents).toBe(200);
    });
});

describe('System: Build-Anzeige', () => {
    const sys = (env: Record<string, string>, buildInfo?: { sha?: string; channel?: string } | null) =>
        computeSystem({ now: NOW, current: null, history: null, runs: null, events7: null, schema: null, env, buildInfo }).build;
    it('nimmt die Datei des Deploys, wenn nichts gesetzt ist', () => {
        expect(sys({ NODE_ENV: 'production' }, { sha: '85c0f27343bc9d4daca8', channel: 'staging' })).toEqual({ env: 'staging', commit: '85c0f27343bc' });
    });
    it('ausdrücklich gesetzt geht vor', () => {
        expect(sys({ APP_ENV: 'live', GIT_COMMIT_SHA: 'abc' }, { sha: 'def', channel: 'staging' })).toEqual({ env: 'live', commit: 'abc' });
    });
    it('ohne alles: unbekannt statt geraten', () => {
        expect(sys({}, null)).toEqual({ env: null, commit: null });
    });
});

describe('Testprofile (providers.is_test)', () => {
    const tables: Record<string, unknown[]> = {
        providers: [{ provider_key: 'test', is_test: true, lifecycle_status: 'active' }, { provider_key: 'echt', is_test: false, lifecycle_status: 'active' }],
        provider_lead_ledger: [
            { id: '1', kind: 'charge', payment_status: 'captured', final_fee_cents: 100, currency: 'EUR', created_at: d(1), provider_key: 'test' },
            { id: '2', kind: 'charge', payment_status: 'captured', final_fee_cents: 200, currency: 'EUR', created_at: d(1), provider_key: 'echt' },
        ],
        scheduling: [{ created_at: d(1), provider_key: 'test' }, { created_at: d(1), provider_key: 'echt' }],
        invoices: [{ invoice_number: 'T', provider_key: 'test', status: 'open', amount_cents: 1 }, { invoice_number: 'E', provider_key: 'echt', status: 'open', amount_cents: 1 }],
    };
    const select = (fail?: string) => async (t: string, f: Record<string, string>) => {
        if (t === fail) throw new Error('x');
        const rows = tables[t] ?? [];
        return f.is_test ? rows.filter((r) => (r as { is_test?: boolean }).is_test) : rows;
    };
    const deps = (fail?: string) => ({ correlationId: 't', now: NOW, env: {}, readiness: async () => { throw new Error('x'); }, cockpit: async () => { throw new Error('x'); }, reader: makeReader('t', select(fail), NOW) });
    it('zaehlen in keinem Bereich mit', async () => {
        expect((await buildArea('leads', deps())).data).toMatchObject({ leads30: 1, topProviders: [{ provider_key: 'echt', leads: 1 }] });
        expect(((await buildArea('demand', deps())).data as { funnel: Array<{ count: number }> }).funnel.at(-1)!.count).toBe(1);
        expect((await buildArea('supply', deps())).data).toMatchObject({ providers: { live: 1 } });
        expect((await buildArea('finance', deps())).data).toMatchObject({ openInvoices: [expect.objectContaining({ invoice_number: 'E' })] });
    });
    it('ohne lesbare Anbieterliste: null und als fehlend genannt, keine Zahl mit Testdaten', async () => {
        const r = await buildArea('leads', deps('providers'));
        expect(r.data).toMatchObject({ leads30: null });
        expect(r.meta.unavailable).toContain('providers');
    });
});

describe('Heute', () => {
    it('Eingang nur mit Vorgaengen > 0; ohne Pruefung ist der Systemstatus null', () => {
        const finance = computeFinance({ now: NOW, fx: { EUR: 1 }, invoices: [{ invoice_number: 'R-1', provider_key: 'p', status: 'open', amount_cents: 1, due_at: d(2) }], ledger: [], payEvents: [], costs: [], cockpit: null });
        const supply = computeSupply({ now: NOW, applications: [{ status: 'received', created_at: d(0) }], providers: [], services: [], coverage: [], sessions90: [], evidence: [] });
        const demand = computeDemand({ now: NOW, sessions30: [], bookings30: [], marketRequests: [] });
        const t = computeToday({
            now: NOW, cockpit: null, finance, supply, demand, leads7: 3,
            system: { current: null, history: null, watchers: null, errors7: null, schema: null, build: { env: null, commit: null }, missing: [] },
        });
        expect(t.inbox.map((i) => i.kind)).toEqual(['applications', 'invoices_overdue']);
        expect(t.incomplete).toBe(true);
        // P01: eingereichte Nachweise ohne Entscheidung stehen im Eingang und fuehren zur Pruef-Queue.
        const withEvidence = computeSupply({
            now: NOW, applications: [], providers: [{ provider_key: 'p', lifecycle_status: 'active', lifecycle_status_since: d(30) }], services: [], coverage: [], sessions90: [], evidence: [],
            submittedEvidence: [
                { id: 'alt', provider_key: 'p', evidence_type: 'tax_id', source: 'document', result: 'rejected', upload_confirmed: true, uploaded_at: d(20), received_at: d(20) },
                { id: 'neu', provider_key: 'p', evidence_type: 'tax_id', source: 'document', result: 'received', upload_confirmed: true, uploaded_at: d(1), received_at: d(1) },
            ],
            fulfilledRequests: [],
        });
        expect(withEvidence.evidenceToReview).toEqual([expect.objectContaining({ id: 'neu', reason: 'resubmitted' })]);
        const t2 = computeToday({
            now: NOW, cockpit: null, finance, supply: withEvidence, demand, leads7: 0,
            system: { current: null, history: null, watchers: null, errors7: null, schema: null, build: { env: null, commit: null }, missing: [] },
        });
        expect(t2.inbox.find((i) => i.kind === 'evidence_submitted')).toEqual({ kind: 'evidence_submitted', count: 1, detail: 'p', to: 'providers' });
        // Ohne die Quelle ist die Liste unbekannt, nicht leer.
        expect(supply.evidenceToReview).toBeNull();
        expect(t.pulse).toMatchObject({ leads7: 3, sessions7: 0, system: { ok: null } });
    });
});

describe('Audit', () => {
    it('Filter: ohne Shadow, Suchbegriff bereinigt, Zeitstempel in Anfuehrungszeichen', () => {
        const f = auditFilters({ q: "lead');drop", before: '2026-12-01T00:00:00Z' });
        expect(f.and).toBe('(type.not.like.*_shadow,type.ilike.*leaddrop*,timestamp.lt."2026-12-01T00:00:00.000Z")');
    });
    it('Seite: nur freigegebene Payload-Schluessel, naechste Seite ab dem letzten Zeitstempel', async () => {
        const rows = [
            { id: '1', type: 'lead.revealed', timestamp: d(0), payload: { providerKey: 'p', userId: 'geheim', to: 'a@b.c', correlationId: 'cid-1' } },
            { id: '2', type: 'x', timestamp: d(1), payload: {} },
        ];
        const r = await loadAudit({ limit: 1 }, async () => rows);
        expect(r.events).toEqual([{ id: '1', type: 'lead.revealed', payload: { providerKey: 'p' }, created_at: d(0), correlation_id: 'cid-1' }]);
        expect(r.nextBefore).toBe(d(0));
    });
});

describe('Ausgabe erfassen', () => {
    it('nimmt nur Gueltiges, EUR und einmalig als Vorgabe', () => {
        expect(validateCost({ booked_on: '2026-12-01', category: 'ai', vendor: ' Scaleway ', amount_cents: 4200 }))
            .toEqual({ ok: true, row: { booked_on: '2026-12-01', category: 'ai', vendor: 'Scaleway', note: null, amount_cents: 4200, currency: 'EUR', recurrence: 'once' } });
        expect(validateCost({ booked_on: '01.12.2026', category: 'ai', vendor: 'X', amount_cents: 1 })).toEqual({ ok: false, field: 'booked_on' });
        expect(validateCost({ booked_on: '2026-12-01', category: 'party', vendor: 'X', amount_cents: 1 })).toEqual({ ok: false, field: 'category' });
        expect(validateCost({ booked_on: '2026-12-01', category: 'ai', vendor: 'X', amount_cents: 1.5 })).toEqual({ ok: false, field: 'amount_cents' });
        expect(validateCost({ booked_on: '2026-12-01', category: 'ai', vendor: 'X', amount_cents: 1, recurrence: 'weekly' })).toEqual({ ok: false, field: 'recurrence' });
    });
});
