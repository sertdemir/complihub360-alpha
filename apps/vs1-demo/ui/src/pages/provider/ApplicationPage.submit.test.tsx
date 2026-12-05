import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import type { Application } from '../../api/application';
import { ApiError } from '../../api/client';

// ─── Bewerbung · Einreichen bestaetigen (Befund P01, 28.11.2026) ─────────────
// Nach dem Einreichen wurde nur der Knopf blass, das Schild blieb "Ready":
// es sah aus, als haenge die Seite. Jetzt steht der Stand als Banner da,
// auch nach dem Neuladen; ein Fehler ist ein Banner mit "Try again". Das
// Steuerfeld im Abschnitt Rechtsform nimmt nichts an und sagt, wo es steht.

const api = vi.hoisted(() => ({ fetchApplication: vi.fn(), submitApplication: vi.fn() }));
vi.mock('../../components/provider/ProviderShell', () => ({ ProviderShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../api/application', async (orig) => ({
  ...(await orig<typeof import('../../api/application')>()),
  fetchApplication: () => api.fetchApplication(),
  submitApplication: () => api.submitApplication(),
  fetchChanges: () => Promise.resolve([]),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'email' in o ? `${k}|${o.email}` : o && 'date' in o ? `${k}|${o.date}` : k), i18n: { resolvedLanguage: 'en' } }),
}));

import { ApplicationPage } from './ApplicationPage';

const chapter = (complete: boolean) => ({ complete, missing: [] as string[] });
const app = (status: Application['provider']['lifecycle_status'], since: string | null = null, vat: string | null = null): Application => ({
  provider: {
    provider_key: 'k', name: 'Alder Quay VAT Services LLC', website_url: null, contact_email: 'elise@alderquay.example', languages: [], region: null, active_since: null,
    vat_id: vat, vat_id_status: null, vat_id_checked_at: null, lifecycle_status: status, lifecycle_status_since: since, lifecycle_status_reason: null,
    billing_ready: false, billing_block_reasons: [],
  },
  confidential: null,
  chapters: { account: chapter(true), legal: chapter(true), services: chapter(true), evidence: chapter(true), agreements: chapter(true), submit: { ready: true, missing: [] } },
  services: [], checklist: [], evidence: [], agreements: [], open_requests: [],
});

describe('ApplicationPage · Einreichen', () => {
  beforeEach(() => { api.fetchApplication.mockReset(); api.submitApplication.mockReset(); });

  it('zeigt nach dem Einreichen den Stand als Banner, das Schild wechselt, und sagt, wohin die Bestaetigung geht', async () => {
    // Der Stand haengt am Einreichen, nicht an der Zahl der Ladevorgaenge.
    let submitted = false;
    api.fetchApplication.mockImplementation(async () => (submitted ? app('submitted', '2026-11-28T10:00:00Z') : app('draft')));
    api.submitApplication.mockImplementation(async () => { submitted = true; return { ok: true, lifecycle_status: 'submitted', confirmation_sent: true, confirmation_to: 'elise@alderquay.example' }; });
    render(<ApplicationPage />);
    expect(await screen.findByText('application.state.ready')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'application.submit.cta' }));
    const banner = await waitFor(() => { const b = document.querySelector('[data-submitted]'); if (!b) throw new Error('no banner'); return b as HTMLElement; });
    expect(banner).toHaveAttribute('role', 'status');
    expect(banner).toHaveTextContent('application.submit.inReviewTitle');
    expect(banner).toHaveTextContent(/application\.submit\.inReviewBody\|\d/);
    expect(banner).toHaveTextContent('application.submit.receiptSent|elise@alderquay.example');
    expect(screen.getByText('application.state.inReview')).toBeInTheDocument();
    expect(screen.queryByText('application.state.ready')).toBeNull();
    // Kein blasser Knopf mehr: der Banner ist der Stand.
    expect(screen.queryByRole('button', { name: 'application.submit.cta' })).toBeNull();
  });

  it('behaelt den Stand nach dem Neuladen, ohne eine Mail zu behaupten', async () => {
    api.fetchApplication.mockResolvedValue(app('under_verification', '2026-11-28T10:00:00Z'));
    render(<ApplicationPage />);
    expect(await screen.findByText('application.state.inReview')).toBeInTheDocument();
    const banner = document.querySelector('[data-submitted]') as HTMLElement;
    expect(banner).toHaveTextContent('application.submit.inReviewTitle');
    expect(banner).not.toHaveTextContent('receiptSent');
    expect(banner).not.toHaveTextContent('receiptNotSent');
  });

  it('sagt es, wenn die Bestaetigungsmail nicht hinausging: eingereicht ist trotzdem', async () => {
    let submitted = false;
    api.fetchApplication.mockImplementation(async () => (submitted ? app('submitted') : app('draft')));
    api.submitApplication.mockImplementation(async () => { submitted = true; return { ok: true, lifecycle_status: 'submitted', confirmation_sent: false, confirmation_to: null }; });
    render(<ApplicationPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'application.submit.cta' }));
    const banner = await waitFor(() => { const b = document.querySelector('[data-submitted]'); if (!b) throw new Error('no banner'); return b as HTMLElement; });
    expect(banner).toHaveTextContent('application.submit.receiptNotSent');
    expect(banner).toHaveTextContent('application.submit.inReviewBodyNoDate');
  });

  it('ein Fehler ist ein Banner mit erneutem Versuch, und nichts sieht eingereicht aus', async () => {
    api.fetchApplication.mockResolvedValue(app('draft'));
    api.submitApplication.mockRejectedValueOnce(new ApiError('boom', 500, 'c')).mockResolvedValue({ ok: true, confirmation_sent: true, confirmation_to: 'elise@alderquay.example' });
    render(<ApplicationPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'application.submit.cta' }));
    const failed = await waitFor(() => { const b = document.querySelector('[data-submit-failed]'); if (!b) throw new Error('no banner'); return b as HTMLElement; });
    expect(failed).toHaveAttribute('role', 'alert');
    expect(failed).toHaveTextContent('application.submit.failedTitle');
    expect(document.querySelector('[data-submitted]')).toBeNull();
    expect(screen.getByText('application.state.ready')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'application.submit.retry' }));
    await waitFor(() => expect(api.submitApplication).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(document.querySelector('[data-submit-failed]')).toBeNull());
  });
});

describe('ApplicationPage · Steuerfeld im Abschnitt Rechtsform', () => {
  beforeEach(() => { api.fetchApplication.mockReset(); });

  it('ist kein Eingabefeld, zeigt die Kennung und fuehrt zu den Nachweisen', async () => {
    api.fetchApplication.mockResolvedValue(app('draft', null, 'IT12345678901'));
    render(<ApplicationPage />);
    const readout = await waitFor(() => { const r = document.querySelector('[data-tax-id-readout]'); if (!r) throw new Error('no readout'); return r as HTMLElement; });
    expect(readout.querySelector('input')).toBeNull();
    expect(readout).toHaveTextContent('IT12345678901');
    expect(readout).toHaveTextContent('application.legal.taxIdHint');
    expect(readout.querySelector('button')).toHaveTextContent('application.legal.taxIdGo');
  });

  it('sagt ohne Kennung, dass noch nichts eingegeben ist', async () => {
    api.fetchApplication.mockResolvedValue(app('draft'));
    render(<ApplicationPage />);
    const readout = await waitFor(() => { const r = document.querySelector('[data-tax-id-readout]'); if (!r) throw new Error('no readout'); return r as HTMLElement; });
    expect(readout).toHaveTextContent('application.legal.taxIdEmpty');
  });
});
