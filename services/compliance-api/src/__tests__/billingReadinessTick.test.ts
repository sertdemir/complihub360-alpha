import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ─── Takt des Billing-Abgleichs (28.11.2026) ─────────────────────────────────
// Befund auf der Beta: 87.500 Datenbankaufrufe am Tag bei 25 Test-Anbietern.
// 275 von rund 300 je Tick kamen aus diesem Pass — jeder Anbieter alle fuenf
// Minuten komplett neu, die Preistabellen (fuenf Abfragen) je Anbieter.
// Hier steht fest:
//   1. Die Preistabellen laedt der Tick einmal.
//   2. Ein Anbieter kommt erst wieder dran, wenn seine Pruefung alt genug ist.
//   3. Wie viele Aufrufe ein Abgleich kostet — als Zahl, damit ein spaeterer
//      Umbau, der sie hochtreibt, hier auffaellt und nicht erst in der
//      Datenbankstatistik.

type Call = { op: 'select' | 'insert' | 'update'; table: string; match?: any };

const db = vi.hoisted(() => ({
    providers: [] as any[],
    calls: [] as Array<{ op: string; table: string; match?: any }>,
    failPricing: false,
}));

vi.mock('../supabase.js', () => ({
    supabaseApi: {
        async select(table: string, match: any = {}) {
            db.calls.push({ op: 'select', table, match });
            if (table === 'providers') {
                return match.provider_key ? db.providers.filter((p) => p.provider_key === match.provider_key) : db.providers;
            }
            if (table === 'plan_catalog' && db.failPricing) throw new Error('Supabase select failed: 503');
            if (table === 'provider_subscriptions') return [{ id: 'sub', plan_code: 'core', cadence: 'monthly', status: 'active', started_at: '2026-10-01', current_period_start: '2026-11-01', current_period_end: '2026-12-01' }];
            if (table === 'provider_agreement_acceptance') return [{ agreement_type: 'billing_authorization', superseded_at: null }];
            return [];
        },
        async insert(table: string, data: any) { db.calls.push({ op: 'insert', table, match: data }); return [data]; },
        async update(table: string, match: any, data: any) {
            db.calls.push({ op: 'update', table, match });
            if (table === 'providers') Object.assign(db.providers.find((p) => p.provider_key === match.provider_key) ?? {}, data);
            return [];
        },
    },
}));

const stripe = vi.hoisted(() => ({ configured: true, customerCalls: 0 }));
vi.mock('../stripe.js', () => ({
    isStripeConfigured: () => stripe.configured,
    getCustomerBilling: vi.fn(async () => {
        stripe.customerCalls++;
        return { defaultPaymentMethodId: 'pm_1', paymentMethodLabel: 'visa ····4242', email: null, billingInfoComplete: true, delinquent: false, promotedDefault: false };
    }),
    StripeError: class StripeError extends Error { status = 0; code = ''; },
    createPaymentIntent: vi.fn(), findPaymentIntentForLedger: vi.fn(), refundPaymentIntent: vi.fn(), verifyPaymentMethod: vi.fn(),
    ensureStripeCustomer: vi.fn(), stripeRequest: vi.fn(),
}));
vi.mock('../notifications.js', () => ({ notify: vi.fn() }));
vi.mock('../mailer.js', () => ({ sendPaymentFailedMail: vi.fn() }));

import { runBillingReadinessTick, syncBillingReadiness, billingSyncDue, billingSyncMinAgeMs } from '../leadCharge.js';

const MIN = 60_000;
const NOW = Date.parse('2026-11-28T12:00:00Z');
const ago = (minutes: number) => new Date(NOW - minutes * MIN).toISOString();

const provider = (key: string, syncedAt: string | null, over: Record<string, unknown> = {}) => ({
    provider_key: key, stripe_customer_id: `cus_${key}`, lifecycle_status: 'active',
    billing_ready: true, billing_block_reasons: [], billing_synced_at: syncedAt, last_payment_failure: null, ...over,
});

const PRICING = ['plan_catalog', 'lead_band_config', 'lead_band_rules', 'lead_fee_eligibility', 'billing_policy'];
const count = (pred: (c: Call) => boolean) => (db.calls as Call[]).filter(pred).length;
const synced = () => (db.calls as Call[]).filter((c) => c.op === 'update' && c.table === 'providers').map((c) => c.match.provider_key);

beforeEach(() => {
    db.providers = []; db.calls = []; db.failPricing = false;
    stripe.configured = true; stripe.customerCalls = 0;
    delete process.env.BILLING_SYNC_MIN_AGE_MIN;
});
afterEach(() => { delete process.env.BILLING_SYNC_MIN_AGE_MIN; });

describe('billingSyncDue — wann ein Anbieter wieder dran ist', () => {
    it('nie geprueft oder unlesbarer Zeitstempel: faellig', () => {
        expect(billingSyncDue(null, NOW, 15 * MIN)).toBe(true);
        expect(billingSyncDue(undefined, NOW, 15 * MIN)).toBe(true);
        expect(billingSyncDue('kein Datum', NOW, 15 * MIN)).toBe(true);
    });

    it('juenger als die Mindestzeit: nicht faellig; aelter: faellig', () => {
        expect(billingSyncDue(ago(5), NOW, 15 * MIN)).toBe(false);
        expect(billingSyncDue(ago(13), NOW, 15 * MIN)).toBe(false);
        expect(billingSyncDue(ago(16), NOW, 15 * MIN)).toBe(true);
    });

    it('eine Minute Spielraum: die Pruefung von 12:00:08 ist um 12:15:00 faellig, nicht erst um 12:20', () => {
        const geprueft = new Date(NOW - 15 * MIN + 8_000).toISOString();
        expect(billingSyncDue(geprueft, NOW, 15 * MIN)).toBe(true);
    });

    it('Mindestzeit 0 heisst: jeder Tick, wie vor der Aenderung', () => {
        expect(billingSyncDue(new Date(NOW).toISOString(), NOW, 0)).toBe(true);
    });
});

describe('billingSyncMinAgeMs — BILLING_SYNC_MIN_AGE_MIN', () => {
    it('Standard 15 Minuten; ein gesetzter Wert gilt; Unsinn faellt auf den Standard', () => {
        expect(billingSyncMinAgeMs()).toBe(15 * MIN);
        process.env.BILLING_SYNC_MIN_AGE_MIN = '60';
        expect(billingSyncMinAgeMs()).toBe(60 * MIN);
        process.env.BILLING_SYNC_MIN_AGE_MIN = '0';
        expect(billingSyncMinAgeMs()).toBe(0);
        for (const unsinn of ['', '  ', 'bald', '-5']) {
            process.env.BILLING_SYNC_MIN_AGE_MIN = unsinn;
            expect(billingSyncMinAgeMs()).toBe(15 * MIN);
        }
    });
});

describe('runBillingReadinessTick — wer drankommt', () => {
    it('prueft nur Anbieter, deren letzte Pruefung alt genug ist — die aeltesten zuerst', async () => {
        db.providers = [
            provider('frisch', ago(3)),
            provider('alt', ago(40)),
            provider('nie', null),
            provider('faellig', ago(20)),
        ];
        const r = await runBillingReadinessTick(false, 25, NOW);
        expect(r).toEqual({ synced: 3, changed: 0, errors: 0 });
        expect(synced()).toEqual(['nie', 'alt', 'faellig']);
        expect(stripe.customerCalls).toBe(3);
    });

    it('ist niemand faellig, bleibt es bei der einen Abfrage der Anbieterliste', async () => {
        db.providers = [provider('a', ago(2)), provider('b', ago(9))];
        const r = await runBillingReadinessTick(false, 25, NOW);
        expect(r).toEqual({ synced: 0, changed: 0, errors: 0 });
        expect(db.calls).toHaveLength(1);
        expect(stripe.customerCalls).toBe(0);
    });

    it('wer nicht im Abgleich ist, bleibt draussen: ohne Stripe-Kunde, pausiert, gesperrt', async () => {
        db.providers = [
            provider('ohne-kunde', null, { stripe_customer_id: null }),
            provider('pausiert', null, { lifecycle_status: 'paused' }),
            provider('gesperrt', null, { lifecycle_status: 'suspended' }),
            provider('vor-aktivierung', null, { lifecycle_status: 'approved_pending_activation' }),
        ];
        await runBillingReadinessTick(false, 25, NOW);
        expect(synced()).toEqual(['vor-aktivierung']);
    });

    it('die Obergrenze je Tick gilt weiter', async () => {
        db.providers = Array.from({ length: 40 }, (_, i) => provider(`p${String(i).padStart(2, '0')}`, ago(100 - i)));
        const r = await runBillingReadinessTick(false, 25, NOW);
        expect(r.synced).toBe(25);
        expect(synced()[0]).toBe('p00');      // die aelteste Pruefung zuerst
        expect(synced()).not.toContain('p25');
    });

    it('ohne Stripe-Schluessel ein No-op, ohne eine einzige Abfrage', async () => {
        stripe.configured = false;
        db.providers = [provider('a', null)];
        expect(await runBillingReadinessTick(false, 25, NOW)).toEqual({ synced: 0, changed: 0, errors: 0 });
        expect(db.calls).toHaveLength(0);
    });
});

describe('runBillingReadinessTick — was ein Lauf kostet', () => {
    it('laedt die Preistabellen einmal je Tick, nicht einmal je Anbieter', async () => {
        db.providers = Array.from({ length: 25 }, (_, i) => provider(`p${i}`, null));
        await runBillingReadinessTick(false, 25, NOW);
        for (const table of PRICING) expect(count((c) => c.table === table)).toBe(1);
    });

    it('Lastgrenze: 25 faellige Anbieter kosten 1 + 5 + 25 × 6 Aufrufe (vorher 1 + 25 × 11)', async () => {
        db.providers = Array.from({ length: 25 }, (_, i) => provider(`p${i}`, null));
        await runBillingReadinessTick(false, 25, NOW);
        // Je Anbieter: Zeile, Abo, Zustimmung, offene Rechnungen, offene
        // Belastungen — und ein Schreibzugriff.
        expect(count((c) => c.op === 'select' && !PRICING.includes(c.table) && !(c.table === 'providers' && !c.match.provider_key))).toBe(25 * 5);
        expect(count((c) => c.op === 'update')).toBe(25);
        expect(count((c) => c.op === 'insert')).toBe(0);
        expect(db.calls).toHaveLength(1 + 5 + 25 * 6);
        expect(stripe.customerCalls).toBe(25);
    });

    it('der naechste Tick fuenf Minuten spaeter prueft niemanden, der nach der Mindestzeit wieder alle', async () => {
        db.providers = Array.from({ length: 25 }, (_, i) => provider(`p${i}`, null));
        const start = Date.now();
        await runBillingReadinessTick(false, 25, start);     // schreibt billing_synced_at = jetzt
        db.calls = []; stripe.customerCalls = 0;

        expect((await runBillingReadinessTick(false, 25, start + 5 * MIN)).synced).toBe(0);
        expect((await runBillingReadinessTick(false, 25, start + 10 * MIN)).synced).toBe(0);
        expect(db.calls).toHaveLength(2);
        expect(stripe.customerCalls).toBe(0);

        expect((await runBillingReadinessTick(false, 25, start + 15 * MIN)).synced).toBe(25);
    });

    it('BILLING_SYNC_MIN_AGE_MIN=0 stellt den alten Takt her: jeder Tick, jeder Anbieter', async () => {
        process.env.BILLING_SYNC_MIN_AGE_MIN = '0';
        db.providers = [provider('a', new Date(NOW).toISOString()), provider('b', ago(1))];
        expect((await runBillingReadinessTick(false, 25, NOW)).synced).toBe(2);
    });
});

describe('runBillingReadinessTick — Fehler und Shadow', () => {
    it('scheitern die Preistabellen, zaehlt jeder Anbieter als Fehler und der Lauf endet sauber', async () => {
        db.failPricing = true;
        db.providers = [provider('a', null), provider('b', null)];
        const r = await runBillingReadinessTick(false, 25, NOW);
        expect(r).toEqual({ synced: 0, changed: 0, errors: 2 });
        expect(synced()).toEqual([]);      // nichts geschrieben, was auf halber Rechnung beruht
    });

    it('Shadow schreibt je faelligem Anbieter einen Marker und laedt weder Preise noch Stripe', async () => {
        db.providers = [provider('a', null), provider('frisch', ago(2))];
        const r = await runBillingReadinessTick(true, 25, NOW);
        expect(r.synced).toBe(1);
        expect(count((c) => c.op === 'insert' && c.table === 'event_log')).toBe(1);
        expect(count((c) => PRICING.includes(c.table))).toBe(0);
        expect(stripe.customerCalls).toBe(0);
        expect(synced()).toEqual([]);
    });
});

describe('syncBillingReadiness — der direkte Aufruf bleibt, wie er war', () => {
    it('ohne hereingereichte Kulanzfrist laedt er die Preistabellen selbst (Portal-Rueckweg, „Jetzt pruefen")', async () => {
        db.providers = [provider('a', ago(1))];
        const r = await syncBillingReadiness('a');
        expect(r?.ready).toBe(true);
        for (const table of PRICING) expect(count((c) => c.table === table)).toBe(1);
        expect(synced()).toEqual(['a']);
    });

    it('prueft auch einen eben erst geprueften Anbieter — die Mindestzeit gilt nur fuer den Watcher', async () => {
        db.providers = [provider('a', new Date().toISOString())];
        expect(await syncBillingReadiness('a')).not.toBeNull();
        expect(stripe.customerCalls).toBe(1);
    });

    it('rechnet mit der hereingereichten Kulanzfrist genauso wie mit der selbst geladenen', async () => {
        db.providers = [provider('a', null), provider('b', null)];
        const selbst = await syncBillingReadiness('a');
        const gereicht = await syncBillingReadiness('b', { curePeriodDays: 7 });
        expect(gereicht?.ready).toBe(selbst?.ready);
        expect(gereicht?.reasons).toEqual(selbst?.reasons);
    });
});
