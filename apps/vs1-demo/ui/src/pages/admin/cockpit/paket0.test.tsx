import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';

// ─── Korrekturen am Cockpit (24.12.2026) ─────────────────────────────────────
// Je Fehler ein Test: falsch gelesene Beträge, Absturz bei echten
// Störungszuständen, Prognose als Ist-Ausgabe, Tagesgrenze, fehlendes Deutsch.

const api = vi.hoisted(() => ({ fetchArea: vi.fn(), fetchAudit: vi.fn() }));
const lang = vi.hoisted(() => ({ now: 'en' }));
vi.mock('../../../components/admin/AdminShell', () => ({ AdminShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../../api/adminCockpit', async (orig) => ({ ...(await orig<typeof import('../../../api/adminCockpit')>()), fetchArea: (a: string) => api.fetchArea(a), fetchAudit: (q: unknown) => api.fetchAudit(q) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { resolvedLanguage: lang.now } }) }));

import { parseAmount } from './amount';
import { AuditPage } from './AuditPage';
import { DemandPage } from './DemandPage';
import { FinancePage } from './FinancePage';
import { SystemPage } from './SystemPage';
import { adminText } from '../adminText';
import { adminCockpitRoute } from '../../../mock/adminCockpitDemo';

const demo = (area: string) => adminCockpitRoute('GET', ['admin', 'areas', area], {}, new URLSearchParams()) as { data: Record<string, unknown> };

beforeEach(() => { lang.now = 'en'; api.fetchArea.mockReset(); api.fetchAudit.mockReset(); });

describe('parseAmount', () => {
  it.each([['12,50', 1250], ['12.50', 1250], ['12,5', 1250], ['1250', 125000], ['1.250,00', 125000], ['1,250.00', 125000], ['1.250.000', 125000000], ['€ 9,99', 999], ['0,29', 29]])('%s', (raw, cents) => {
    expect(parseAmount(raw)).toEqual({ ok: true, cents });
  });
  it('fragt bei 1.250 nach, statt zu raten', () => {
    expect(parseAmount('1.250')).toEqual({ ok: false, reason: 'ambiguous' });
    expect(parseAmount('1,250')).toEqual({ ok: false, reason: 'ambiguous' });
  });
  it.each(['0', '-5', 'abc', '1.2.3', '12,345,6'])('lehnt %s ab', (raw) => { expect(parseAmount(raw).ok).toBe(false); });
});

describe('Finanzen', () => {
  it('zeigt vor dem Speichern, welcher Betrag gelesen wurde', async () => {
    api.fetchArea.mockResolvedValue(demo('finance'));
    const { container } = render(<MemoryRouter><FinancePage /></MemoryRouter>);
    await screen.findByText(/Recurring items are a forecast/);
    fireEvent.click(screen.getByRole('button', { name: /Add expense/ }));
    const input = container.querySelector('input[placeholder="0.00"]') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '12.50' } });
    expect(screen.getByText('Will be saved as €12.50.')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '1.250' } });
    expect(screen.getByText(/Not clear/)).toBeInTheDocument();
  });
});

describe('System', () => {
  it.each(['rejected', 'unreachable', 'error', 'ganz_neu'])('Zustand %s stürzt nicht ab', async (state) => {
    const res = structuredClone(demo('system'));
    const seen = JSON.stringify(res.data).replace(/"ok"/g, `"${state}"`).replace(/"degraded"/g, `"${state}"`);
    api.fetchArea.mockResolvedValue({ ...res, data: JSON.parse(seen) });
    render(<MemoryRouter><SystemPage /></MemoryRouter>);
    expect((await screen.findAllByText(state === 'rejected' ? 'access rejected' : state)).length).toBeGreaterThan(0);
  });
});

describe('Nachfrage', () => {
  it('Funnel nennt nur gemessene Stufen', async () => {
    api.fetchArea.mockResolvedValue(demo('demand'));
    render(<MemoryRouter><DemandPage /></MemoryRouter>);
    expect((await screen.findAllByText('Risk map reached')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Result seen')).toBeNull();
  });
});

describe('Audit', () => {
  it('filtert ganze Tage in UTC', async () => {
    api.fetchAudit.mockResolvedValue(adminCockpitRoute('GET', ['admin', 'audit'], {}, new URLSearchParams()));
    const { container } = render(<MemoryRouter><AuditPage /></MemoryRouter>);
    const [from, to] = Array.from(container.querySelectorAll('input[type="date"]'));
    fireEvent.change(from, { target: { value: '2026-12-01' } });
    fireEvent.change(to, { target: { value: '2026-12-01' } });
    await waitFor(() => expect(api.fetchAudit).toHaveBeenLastCalledWith(expect.objectContaining({ from: '2026-12-01T00:00:00.000Z', to: '2026-12-02T00:00:00.000Z' })));
  });
});

describe('Verwaltungstexte', () => {
  it('Zusätze hinter | werden nie angezeigt', () => {
    expect(adminText('en')('Open|state')).toBe('Open');
    expect(adminText('de')('Open|state')).toBe('Offen');
  });
  it('setzt Werte in beiden Sprachen ein', () => {
    expect(adminText('de')('{a} of {n} approved', { a: 1, n: 3 })).toBe('1 von 3 freigegeben');
    expect(adminText('en')('{a} of {n} approved', { a: 1, n: 3 })).toBe('1 of 3 approved');
  });
});
