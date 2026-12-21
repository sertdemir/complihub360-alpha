import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import type { AreaResponse, TodayArea } from '../../../api/adminCockpit';
import { toEur, sumAmounts } from '../../../api/adminCockpit';

// ─── Admin-Cockpit (06.12.2026) ──────────────────────────────────────────────
// Die Regeln aus cockpit.ts gelten auch in der Oberfläche: ein fehlender Kurs
// wird genannt statt still weggelassen, eine nicht lesbare Quelle steht als
// Hinweis da, ein Ladefehler zeigt keine Beispielzahlen.

const api = vi.hoisted(() => ({ fetchArea: vi.fn(), fetchAudit: vi.fn(), runReadinessCheck: vi.fn() }));
vi.mock('../../../components/admin/AdminShell', () => ({ AdminShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../../api/adminCockpit', async (orig) => ({ ...(await orig<typeof import('../../../api/adminCockpit')>()), fetchArea: (a: string) => api.fetchArea(a), fetchAudit: (q: unknown) => api.fetchAudit(q), runReadinessCheck: () => api.runReadinessCheck() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { resolvedLanguage: 'en' } }) }));

import { TodayPage } from './TodayPage';
import { AuditPage, areaOf, toCsv } from './AuditPage';
import { FinancePage } from './FinancePage';
import { PrivacyPage } from './PrivacyPage';
import { SystemPage } from './SystemPage';
import { adminCockpitRoute } from '../../../mock/adminCockpitDemo';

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

// ─── Abgleich mit dem Desktop-Cockpit (21.12.2026) ───────────────────────────

const demoArea = (area: string) => adminCockpitRoute('GET', ['admin', 'areas', area], {}, new URLSearchParams()) as AreaResponse<never>;
const wrap = (el: ReactNode) => render(<MemoryRouter>{el}</MemoryRouter>);

describe('Audit: Bereichsfilter und Details', () => {
  const events = [
    { id: '1', type: 'invoice_issued', payload: { providerKey: 'baltika-tax', status: 'open' }, created_at: '2026-12-21T10:00:00Z', correlation_id: 'c-money' },
    { id: '2', type: 'lead_created', payload: {}, created_at: '2026-12-21T09:00:00Z', correlation_id: null },
  ];
  beforeEach(() => { api.fetchAudit.mockReset().mockResolvedValue({ events, nextBefore: '2026-12-21T09:00:00Z' }); });

  it('filtert die geladenen Zeilen und sagt, dass es nur die geladenen sind', async () => {
    wrap(<AuditPage />);
    await screen.findByText('lead_created');
    fireEvent.click(screen.getByRole('button', { name: 'Money' }));
    expect(screen.queryByText('lead_created')).not.toBeInTheDocument();
    expect(screen.getByText('invoice_issued')).toBeInTheDocument();
    expect(screen.getByText(/applies to the 2 loaded rows/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Appointments' }));
    expect(screen.getByText(/no events from this area/)).toBeInTheDocument();
  });

  it('zeigt Details und kopiert die Correlation-ID', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    wrap(<AuditPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'invoice_issued' }));
    expect(screen.getByText('c-money')).toBeInTheDocument();
    expect(screen.getByText('open')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy: Correlation ID' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('c-money'));
    // Ausgefiltert heißt auch: nicht mehr im Detail.
    fireEvent.click(screen.getByRole('button', { name: 'Leads' }));
    expect(screen.queryByText('c-money')).not.toBeInTheDocument();
  });
});

describe('System: Jetzt prüfen', () => {
  beforeEach(() => { api.fetchArea.mockReset().mockImplementation(async (a: string) => demoArea(a)); api.runReadinessCheck.mockReset(); });

  it('prüft und lädt danach neu', async () => {
    api.runReadinessCheck.mockResolvedValue(undefined);
    wrap(<SystemPage />);
    await screen.findByText('Watchers');
    fireEvent.click(screen.getByRole('button', { name: 'Check now' }));
    expect(await screen.findByText('Check finished.')).toBeInTheDocument();
    await waitFor(() => expect(api.fetchArea).toHaveBeenCalledTimes(2));
  });

  it('eine gescheiterte Prüfung wird genannt, der alte Stand bleibt', async () => {
    api.runReadinessCheck.mockRejectedValue(new Error('boom'));
    wrap(<SystemPage />);
    await screen.findByText('Watchers');
    fireEvent.click(screen.getByRole('button', { name: 'Check now' }));
    expect(await screen.findByText(/did not complete/)).toBeInTheDocument();
    expect(screen.getByText('Watchers')).toBeInTheDocument();
    expect(api.fetchArea).toHaveBeenCalledTimes(1);
  });
});

describe('Finanzen: LLM-Budget', () => {
  const withUsage = (usage: Record<string, unknown> | null) => {
    api.fetchArea.mockReset().mockImplementation(async (a: string) => {
      const r = structuredClone(demoArea(a)) as unknown as { data: { usage?: Record<string, unknown> | null } };
      if (a === 'privacy') r.data.usage = usage && { ...r.data.usage, ...usage };
      return r;
    });
    wrap(<FinancePage />);
  };
  const panel = async () => within((await screen.findByRole('heading', { name: 'LLM budget' })).closest('section')!);

  it('zeigt Anteil und Rest', async () => {
    withUsage({});
    const p = await panel();
    expect(await p.findByText('74 %')).toBeInTheDocument();
    expect(p.getByText('€104.00 left until the end of the month')).toBeInTheDocument();
  });
  it('über Budget: der echte Anteil, nicht 100 %', async () => {
    withUsage({ monthCostCents: 50000 });
    const p = await panel();
    expect(await p.findByText('125 %')).toBeInTheDocument();
    expect(p.getByText('€100.00 over budget')).toBeInTheDocument();
  });
  it('ohne Budget: Grund statt Ring', async () => {
    withUsage({ budgetCents: null });
    expect(await (await panel()).findByText(/No monthly budget set/)).toBeInTheDocument();
  });
  it('Quelle nicht lesbar: —, keine 0', async () => {
    withUsage(null);
    const p = await panel();
    expect(await p.findByText('Usage cannot be read right now.')).toBeInTheDocument();
    expect(p.getByText('—')).toBeInTheDocument();
  });
});

describe('Privacy: Weg der Daten', () => {
  it('Schwärzung steht vor der AI', async () => {
    api.fetchArea.mockReset().mockImplementation(async (a: string) => demoArea(a));
    wrap(<PrivacyPage />);
    const list = within((await screen.findByRole('heading', { name: 'Path of the data' })).closest('section')!).getAllByRole('listitem').map((li) => li.textContent);
    expect(list).toHaveLength(4);
    expect(list[1]).toContain('Redaction');
    expect(list[3]).toContain('Never receives raw data');
  });
});
