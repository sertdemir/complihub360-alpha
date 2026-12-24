import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ select: vi.fn(), sync: vi.fn(), ready: vi.fn(), configured: vi.fn(() => true) }));
vi.mock('../supabase.js', () => ({ supabaseApi: { select: m.select } }));
vi.mock('../billing.js', () => ({ loadPricingConfig: vi.fn(), syncOpenInvoices: m.sync }));
vi.mock('../leadCharge.js', () => ({ syncBillingReadiness: m.ready }));
vi.mock('../stripe.js', () => ({ isStripeConfigured: m.configured, stripeRequest: vi.fn(), getCustomerBilling: vi.fn(), StripeError: class extends Error {} }));
vi.mock('../notifications.js', () => ({ notify: vi.fn() }));
vi.mock('../mailer.js', () => ({ sendInvoiceRetryNoticeMail: vi.fn() }));

import { INVOICE_SYNC_EVERY_MS, resetInvoiceSync, runInvoiceSyncTick } from '../invoiceRetry.js';

// ─── Zahlungsstatus nachziehen, ohne dass der Anbieter seine Liste oeffnet ───
describe('Rechnungsabgleich im Waechter', () => {
    const now = new Date('2026-12-24T10:00:00Z');
    beforeEach(() => {
        vi.clearAllMocks();
        resetInvoiceSync();
        m.configured.mockReturnValue(true);
        m.select.mockResolvedValue([
            { id: '1', provider_key: 'a', stripe_invoice_id: 'in_1' }, { id: '2', provider_key: 'a', stripe_invoice_id: 'in_2' },
            { id: '3', provider_key: 'b', stripe_invoice_id: 'in_3' }, { id: '4', provider_key: 'c', stripe_invoice_id: null },
        ]);
        m.sync.mockImplementation(async (k: string) => (k === 'a' ? 2 : 0));
    });

    it('fragt je Anbieter einmal und gleicht die Zahlungsbereitschaft nur nach einer Aenderung ab', async () => {
        expect(await runInvoiceSyncTick(false, now)).toEqual({ changed: 2, errors: 0 });
        expect(m.sync.mock.calls.map((c) => c[0])).toEqual(['a', 'b']);
        expect(m.ready.mock.calls).toEqual([['a']]);
    });

    it('laeuft hoechstens stuendlich', async () => {
        await runInvoiceSyncTick(false, now);
        await runInvoiceSyncTick(false, new Date(now.getTime() + INVOICE_SYNC_EVERY_MS - 1));
        expect(m.select).toHaveBeenCalledTimes(1);
        await runInvoiceSyncTick(false, new Date(now.getTime() + INVOICE_SYNC_EVERY_MS));
        expect(m.select).toHaveBeenCalledTimes(2);
    });

    it('im Schattenbetrieb: Status ja, Zahlungsbereitschaft nein', async () => {
        expect((await runInvoiceSyncTick(true, now)).changed).toBe(2);
        expect(m.ready).not.toHaveBeenCalled();
    });

    it('ein Fehler bei einem Anbieter haelt die anderen nicht auf; ohne Stripe passiert nichts', async () => {
        m.sync.mockImplementation(async (k: string) => { if (k === 'a') throw new Error('x'); return 1; });
        expect(await runInvoiceSyncTick(false, now)).toEqual({ changed: 1, errors: 1 });
        resetInvoiceSync(); m.select.mockClear(); m.configured.mockReturnValue(false);
        expect(await runInvoiceSyncTick(false, now)).toEqual({ changed: 0, errors: 0 });
        expect(m.select).not.toHaveBeenCalled();
    });
});
