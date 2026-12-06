import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import type { AreaResponse, TodayArea } from '../../../api/adminCockpit';
import { toEur, sumAmounts } from '../../../api/adminCockpit';

// ─── Admin-Cockpit (06.12.2026) ──────────────────────────────────────────────
// Die Regeln aus cockpit.ts gelten auch in der Oberfläche: ein fehlender Kurs
// wird genannt statt still weggelassen, eine nicht lesbare Quelle steht als
// Hinweis da, ein Ladefehler zeigt keine Beispielzahlen.

const api = vi.hoisted(() => ({ fetchArea: vi.fn() }));
vi.mock('../../../components/admin/AdminShell', () => ({ AdminShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../../api/adminCockpit', async (orig) => ({ ...(await orig<typeof import('../../../api/adminCockpit')>()), fetchArea: (a: string) => api.fetchArea(a) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { resolvedLanguage: 'en' } }) }));

import { TodayPage } from './TodayPage';
import { areaOf, toCsv } from './AuditPage';

const today = (over: Partial<TodayArea['pulse']> = {}, unavailable: string[] = []): AreaResponse<TodayArea> => ({
  ok: true, area: 'today', generatedAt: new Date().toISOString(), unavailable, truncated: [], correlationId: 'c-1',
  data: {
    inbox: [{ kind: 'applications', count: 2, detail: null, to: 'applications' }],
    incomplete: false,
    pulse: { revenueMonth: { EUR: 10000, USD: 5000 }, fx: {}, leads7: 4, sessions7: null, system: { ok: null, failing: [], checked: 0, checkedAt: null }, ...over },
  },
} as AreaResponse<TodayArea>);

const renderToday = () => render(<MemoryRouter><TodayPage /></MemoryRouter>);

describe('Heute', () => {
  beforeEach(() => { api.fetchArea.mockReset(); });

  it('fehlender Kurs: Summe ohne USD, und das steht dabei', async () => {
    api.fetchArea.mockResolvedValue(today({ fx: { EUR: 1 } }));
    renderToday();
    expect(await screen.findByText(/Not included without a rate: USD/)).toBeInTheDocument();
    expect(screen.getByText('€100.00')).toBeInTheDocument();
    // Nicht gemessen ist „—", nicht 0.
    expect(screen.getByText('System: not checked')).toBeInTheDocument();
  });

  it('mit Kurs: eine Summe in EUR', async () => {
    api.fetchArea.mockResolvedValue(today({ fx: { EUR: 1, USD: 0.9 } }));
    renderToday();
    expect(await screen.findByText('€145.00')).toBeInTheDocument();
  });

  it('nicht lesbare Quelle wird genannt', async () => {
    api.fetchArea.mockResolvedValue(today({}, ['provider_lead_ledger']));
    renderToday();
    expect(await screen.findByText(/Not readable: provider_lead_ledger/)).toBeInTheDocument();
  });

  it('Ladefehler: keine Zahlen, kein Ersatz', async () => {
    api.fetchArea.mockRejectedValue(new Error('boom'));
    renderToday();
    expect(await screen.findByText('Could not be loaded')).toBeInTheDocument();
    expect(screen.queryByText('Inbox')).not.toBeInTheDocument();
  });
});

describe('Rechenhilfen', () => {
  it('toEur rechnet nur mit bekanntem Kurs', () => {
    expect(toEur({ EUR: 100, CHF: 50 }, { EUR: 1 })).toEqual({ cents: 100, missing: ['CHF'] });
    expect(toEur(null, { EUR: 1 })).toBeNull();
  });
  it('sumAmounts: eine fehlende Quelle macht die Summe unbekannt', () => {
    expect(sumAmounts({ EUR: 1 }, { EUR: 2, USD: 3 })).toEqual({ EUR: 3, USD: 3 });
    expect(sumAmounts({ EUR: 1 }, null)).toBeNull();
  });
});

describe('Audit', () => {
  it('ordnet Ereignistypen Bereichen zu', () => {
    expect(areaOf('invoice_paid')).toBe('a_money');
    expect(areaOf('lead_fee_charged')).toBe('a_money');
    expect(areaOf('lead_created')).toBe('a_leads');
    expect(areaOf('provider_verified')).toBe('a_provider');
    expect(areaOf('payment_failed')).toBe('a_system');
    expect(areaOf('something_else')).toBe('a_other');
  });
  it('CSV: Formel-Anfänge werden entschärft, Trennzeichen gequotet', () => {
    const csv = toCsv([{ id: '1', type: 'lead_created', payload: { providerKey: '=HYPERLINK("x")' }, created_at: '2026-12-06T10:00:00Z', correlation_id: 'a,b' }], (k) => k);
    const line = csv.split('\n')[1];
    expect(line).toContain(`"'=HYPERLINK(""x"")"`);
    expect(line).toContain('"a,b"');
  });
});
