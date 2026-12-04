import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AdminProviderReviewPage, cellActions, LicenceLine } from './AdminProviderReviewPage';
import { fetchReviewDossier } from '../../api/review';

vi.mock('../../store/useAuthStore', () => ({ useAuthStore: () => ({ user: null }) }));
vi.mock('../../components/admin/AdminShell', () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('../../api/review', async (orig) => ({ ...(await orig<typeof import('../../api/review')>()), fetchReviewDossier: vi.fn() }));

// R1 (Entscheidung b, Figma 3705:4311): in Steuer und Recht ist eine Zelle
// nur mit gepruefter Zulassung fuer genau dieses Land freigebbar.
const labels = (xs: ReturnType<typeof cellActions>) => xs.map(([l]) => l);

describe('cellActions', () => {
  it('a licence that is uploaded and waits for review is reviewed, not requested again', () => {
    const got = cellActions('pending', { required: true, state: 'received', expires_at: null });
    // Keine Freigabe ohne gepruefte Zulassung — und "Request license" ist nicht die Hauptaktion.
    expect(labels(got)).not.toContain('Approve');
    expect(labels(got)).not.toContain('Request license');
    expect(got.find(([l]) => l === 'Request another')).toEqual(['Request another', 'request_info', 'ghost']);
    expect(got.some(([, , tone]) => tone === 'success')).toBe(false);
  });
  it('offers Approve where no licence is needed', () => {
    expect(labels(cellActions('pending', { required: false, state: 'not_required', expires_at: null }))).toContain('Approve');
  });
  it('offers Approve with a reviewed licence', () => {
    expect(labels(cellActions('pending', { required: true, state: 'reviewed', expires_at: '2027-03-31' }))).toEqual(['Approve', 'Limit', 'Reject', 'Request']);
  });
  it('replaces Approve and Limit with "Request license" when the licence is missing or expired', () => {
    for (const state of ['missing', 'expired'] as const) {
      const xs = labels(cellActions('pending', { required: true, state, expires_at: null }));
      expect(xs[0]).toBe('Request license');
      expect(xs).not.toContain('Approve');
      expect(xs).not.toContain('Limit');
      expect(xs).toContain('Reject');
    }
  });
  it('keeps Pause on an approved cell whose licence has lapsed', () => {
    expect(labels(cellActions('approved', { required: true, state: 'expired', expires_at: '2026-01-31' }))).toEqual(['Request license', 'Pause']);
  });
});

describe('LicenceLine', () => {
  it('names the country when the licence is missing', () => {
    render(<LicenceLine licence={{ required: true, state: 'missing', expires_at: null }} country="AT" locale="en" />);
    expect(screen.getByText('No reviewed license for AT')).toBeInTheDocument();
  });
  it('says when no licence is needed', () => {
    render(<LicenceLine licence={{ required: false, state: 'not_required', expires_at: null }} country="DE" locale="en" />);
    expect(screen.getByText('No license needed')).toBeInTheDocument();
  });
});

// P01-Nachtest 04.12.2026: "License uploaded · review it under Evidence" sah
// wie ein Link aus, oeffnete nichts, und ein Bereich "Evidence" war nicht zu
// finden. Die Zelle fuehrt jetzt zu ihren Dokumenten.
describe('LicenceLine · uploaded licence', () => {
  it('opens the documents behind the cell', () => {
    const onOpen = vi.fn();
    render(<LicenceLine licence={{ required: true, state: 'received', expires_at: null, evidence_ids: ['e-de'] }} country="DE" locale="en" onOpen={onOpen} />);
    expect(screen.getByText(/License uploaded · not reviewed yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open document' }));
    expect(onOpen).toHaveBeenCalledWith(['e-de']);
  });
  it('says how many when several documents wait for the same cell', () => {
    render(<LicenceLine licence={{ required: true, state: 'received', expires_at: null, evidence_ids: ['a', 'b'] }} country="DE" locale="en" onOpen={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Open 2 documents' })).toBeInTheDocument();
  });
  it('offers nothing to click when it has no document to lead to', () => {
    render(<LicenceLine licence={{ required: true, state: 'received', expires_at: null }} country="DE" locale="en" onOpen={() => undefined} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('admin dossier · documents', () => {
  const doc = (id: string, country: string, name: string, over: Record<string, unknown> = {}) => ({
    id, evidence_type: 'professional_licence', source: 'document', result: 'received', original_name: name, size_bytes: 120000, upload_confirmed: true,
    uploaded_at: '2026-12-04T18:18:00Z', identifier: null, expires_at: null, supports_countries: [country], supports_service_codes: ['tax-vat.returns'],
    reviewer_notes: null, reviewed_at: null, download_url: `about:blank#${id}`, download_expires_in_sec: 600, issuing_authority: null, covered_entity: null, registry_reference: null, ...over,
  });
  const cell = (country: string, ids: string[]) => ({ coverage_id: `c-${country}`, country_code: country, jurisdiction_code: null, status: 'pending', limitations: null, approved_at: null, expires_at: null, licence: { required: true, state: 'received', expires_at: null, evidence_ids: ids } });
  const dossier = {
    provider: { provider_key: 'p01', name: 'Test Provider', lifecycle_status: 'under_review' },
    confidential: null, has_dashboard_user: true, services: [],
    matrix: [{ service_id: 's1', service_code: 'tax-vat.returns', service_name: 'VAT returns', status: 'pending', regulated: true, cells: [cell('DE', ['e-de']), cell('ES', ['e-es'])] }],
    checklist: [{ type: 'incorporation', state: 'received' }],
    evidence: [doc('e-inc', 'DE', 'register.pdf', { evidence_type: 'incorporation', supports_countries: [], supports_service_codes: [] }), doc('e-de', 'DE', 'licence-de.pdf'), doc('e-es', 'ES', 'licence-es.pdf')],
    registry: { vat: { vat_id: null, status: null, checked_at: null } },
    agreements: [], required_agreements: [], open_requests: [], answered_requests: [],
    gate: { ok: false, missing: [], target: 'active', approved_cells: 0, total_cells: 2, allowance: null, billing: { ready: true, blocks_chargeable_booking: [] } }, history: [],
  };
  const open = async () => {
    vi.mocked(fetchReviewDossier).mockResolvedValue(dossier as never);
    render(<MemoryRouter initialEntries={['/en/admin/providers/p01']}><Routes><Route path="/:locale/admin/providers/:key" element={<AdminProviderReviewPage />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('documents')).toBeInTheDocument());
  };

  it('lists every document with country, service, file and review status', async () => {
    await open();
    const rows = screen.getAllByTestId('document-row');
    expect(rows).toHaveLength(3);
    const es = rows[2];
    expect(within(es).getByText('ES')).toBeInTheDocument();
    expect(within(es).getByText('VAT returns')).toBeInTheDocument();
    expect(within(es).getByText('licence-es.pdf')).toBeInTheDocument();
    expect(within(es).getByText('Uploaded · not reviewed')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Documents / Evidence' })).toBeInTheDocument();
  });

  it('the hint in a country cell leads to that country\'s document, which can be opened', async () => {
    await open();
    const buttons = screen.getAllByTestId('licence-open');
    fireEvent.click(buttons[1]); // ES
    expect(screen.getByTestId('documents-focus')).toHaveTextContent('VAT returns · ES');
    const rows = screen.getAllByTestId('document-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute('aria-selected', 'true');
    expect(within(rows[0]).getByText('licence-es.pdf')).toBeInTheDocument();
    expect(screen.getByTestId('document-open')).toHaveAttribute('href', 'about:blank#e-es');
    // Hochgeladen ist nicht freigegeben: die Tabelle zaehlt weiter 0 von 2.
    expect(screen.getByText('0 of 2 approved')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
    expect(screen.getAllByTestId('document-row')).toHaveLength(3);
  });
});
