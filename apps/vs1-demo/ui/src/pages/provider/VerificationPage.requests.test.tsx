import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { Verification } from '../../api/application';

// ─── Verification Center · Nachreichung an der Nachfrage (P01, 02.12.2026) ────
// Sechs Nachfragen standen als Zahl da, nur die erste mit ihrem Text, und
// hochladen konnte man nirgends. Jetzt: jede Nachfrage mit Land, Leistung,
// Nachweis und Hinweis — und der Upload direkt an ihr. Er beantwortet genau
// diese Nachfrage; die uebrigen bleiben offen.

const api = vi.hoisted(() => ({ fetchVerification: vi.fn(), uploadEvidence: vi.fn() }));
vi.mock('../../components/provider/ProviderShell', () => ({ ProviderShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../components/provider/MaterialEventCard', () => ({ MaterialEventCard: () => null }));
vi.mock('../../api/application', async (orig) => ({
  ...(await orig<typeof import('../../api/application')>()),
  fetchVerification: () => api.fetchVerification(),
  uploadEvidence: (...a: unknown[]) => api.uploadEvidence(...a),
}));
// Ein stabiles `t`: die Seite laedt neu, sobald sich `t` aendert.
vi.mock('react-i18next', () => {
  const tr = {
    t: (k: string, o?: Record<string, unknown>) => (o && 'count' in o ? `${k}#${o.count}` : o?.service ? `${k}:${o.service}` : k),
    i18n: { resolvedLanguage: 'en', exists: () => false },
  };
  return { useTranslation: () => tr };
});

import { VerificationPage } from './VerificationPage';

const request = (country: string, over: Record<string, unknown> = {}) => ({
  id: `req-${country}`, evidence_type: 'professional_licence', service_id: 's1', service_code: 'tax-vat', service_name: 'VAT registration',
  country_code: country, message: `Please send the licence for ${country}.`, status: 'open' as const, requested_at: '2026-12-01T10:00:00Z', ...over,
});
const verification = (over: Partial<Verification> = {}): Verification => ({
  lifecycle: { status: 'more_info_required', since: null, reason: null, reverification_due_at: null, grace_until: null },
  matrix: [], checklist: [], history: [],
  open_requests: ['DE', 'ES', 'FR'].map((c) => request(c)),
  answered_requests: [],
  ...over,
});
const show = () => render(<MemoryRouter><VerificationPage /></MemoryRouter>);

beforeEach(() => { api.fetchVerification.mockReset(); api.uploadEvidence.mockReset(); });

describe('Verification Center · offene Nachfragen', () => {
  it('zeigt jede Nachfrage mit Land, Leistung, Nachweis und Hinweis — nicht nur die erste', async () => {
    api.fetchVerification.mockResolvedValue(verification());
    show();
    const rows = await screen.findAllByTestId('open-request');
    expect(rows).toHaveLength(3);
    for (const [i, c] of ['DE', 'ES', 'FR'].entries()) {
      expect(within(rows[i]).getByText(c)).toBeInTheDocument();
      expect(within(rows[i]).getByText('application.evidence.type.professional_licence')).toBeInTheDocument();
      expect(within(rows[i]).getByText(/verification\.requests\.forService:VAT registration/)).toBeInTheDocument();
      expect(within(rows[i]).getByText(`Please send the licence for ${c}.`)).toBeInTheDocument();
      expect(within(rows[i]).getByRole('button', { name: 'verification.requests.upload' })).toBeInTheDocument();
    }
    // Der Link aus der Mail findet seine Nachfrage.
    expect(document.getElementById('request-req-ES')).toBe(rows[1]);
  });

  it('der Upload an einer Nachfrage traegt ihr Land, ihre Leistung und ihre ID — und laedt danach neu', async () => {
    api.fetchVerification.mockResolvedValueOnce(verification()).mockResolvedValue(verification({
      open_requests: ['DE', 'FR'].map((c) => request(c)),
      answered_requests: [{ ...request('ES', { status: 'fulfilled' }), evidence: { id: 'e1', original_name: 'licencia.pdf', result: 'received', uploaded_at: '2026-12-02T09:00:00Z' } }],
    }));
    api.uploadEvidence.mockResolvedValue({});
    show();
    const rows = await screen.findAllByTestId('open-request');
    const file = new File(['x'], 'licencia.pdf', { type: 'application/pdf' });
    fireEvent.change(rows[1].querySelector('input[type="file"]')!, { target: { files: [file] } });
    await waitFor(() => expect(api.uploadEvidence).toHaveBeenCalledTimes(1));
    expect(api.uploadEvidence.mock.calls[0][0]).toBe(file);
    expect(api.uploadEvidence.mock.calls[0][1]).toEqual({ evidence_type: 'professional_licence', supports_countries: ['ES'], supports_service_codes: ['tax-vat'], request_id: 'req-ES' });
    // Danach: zwei offen, eine beantwortet — mit Datei, wartet auf Pruefung.
    await waitFor(() => expect(screen.getAllByTestId('open-request')).toHaveLength(2));
    const answered = screen.getByTestId('answered-requests');
    expect(within(answered).getByText('ES')).toBeInTheDocument();
    expect(within(answered).getByText(/licencia\.pdf/)).toBeInTheDocument();
    expect(within(answered).getByText('verification.requests.waiting')).toBeInTheDocument();
  });

  it('ein gescheiterter Upload sagt es an der Nachfrage und laesst sie offen', async () => {
    api.fetchVerification.mockResolvedValue(verification());
    api.uploadEvidence.mockRejectedValue(new Error('boom'));
    show();
    const rows = await screen.findAllByTestId('open-request');
    fireEvent.change(rows[0].querySelector('input[type="file"]')!, { target: { files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] } });
    expect(await within(rows[0]).findByRole('alert')).toHaveTextContent('verification.requests.uploadError');
    expect(screen.getAllByTestId('open-request')).toHaveLength(3);
  });

  it('eine Nachfrage nach einer Registerpruefung bietet keinen Datei-Upload an', async () => {
    api.fetchVerification.mockResolvedValue(verification({ open_requests: [request('IT', { evidence_type: 'vat_id' })] }));
    show();
    const [row] = await screen.findAllByTestId('open-request');
    expect(within(row).queryByRole('button', { name: 'verification.requests.upload' })).toBeNull();
  });
});
