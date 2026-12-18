import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import type { Application, Service } from '../../api/application';

// ─── Anbieterwechsel (Fachpruefung, 18.12.2026) ─────────────────────────────
// Freiwillige Angabe je Land: "uebernimmt laufende Mandate". Haken setzen
// schickt true fuer genau dieses Land, Haken entfernen schickt null (keine
// Angabe), die anderen Laender gehen als blosse Codes mit.

const api = vi.hoisted(() => ({ fetchApplication: vi.fn(), putCoverage: vi.fn() }));
vi.mock('../../components/provider/ProviderShell', () => ({ ProviderShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../components/provider/TaxIdForm', () => ({ TaxIdForm: () => null }));
vi.mock('./ServiceDetails', () => ({ ServiceDetails: () => null }));
vi.mock('../../api/application', async (orig) => ({
  ...(await orig<typeof import('../../api/application')>()),
  fetchApplication: () => api.fetchApplication(),
  fetchServiceCatalog: () => Promise.resolve({ areas: [], services: [] }),
  fetchChanges: () => Promise.resolve([]),
  putCoverage: (...a: unknown[]) => api.putCoverage(...a),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { resolvedLanguage: 'en' } }) }));

import { ApplicationPage } from './ApplicationPage';

const cov = (id: string, country_code: string, takes_over_engagements: boolean | null) => ({
  id, service_id: 's1', country_code, jurisdiction_code: null, status: 'approved' as const, limitations: null, approved_at: null, expires_at: null, takes_over_engagements,
});
const service = (): Service => ({
  id: 's1', service_code: 'tax-vat.returns', service_name: 'VAT returns', description: null, pricing_model: null, price_min: null, price_max: null,
  currency: null, pricing_basis: null, response_time_hours: null, completion_days_estimate: null, capacity_status: 'open', status: 'approved',
  coverage: [cov('c1', 'DE', null), cov('c2', 'AT', true)],
});
const chapter = (complete: boolean) => ({ complete, missing: [] as string[] });
const app = (): Application => ({
  provider: {
    provider_key: 'k', name: 'Test', website_url: null, contact_email: null, languages: [], region: null, active_since: null,
    vat_id: null, vat_id_status: null, vat_id_checked_at: null, lifecycle_status: 'draft', lifecycle_status_since: null, lifecycle_status_reason: null,
    billing_ready: false, billing_block_reasons: [],
  },
  confidential: null,
  chapters: { account: chapter(true), legal: chapter(false), services: chapter(false), evidence: chapter(false), agreements: chapter(false), submit: { ready: false, missing: [] } },
  services: [service()], checklist: [], evidence: [], agreements: [], open_requests: [],
} as unknown as Application);

describe('ApplicationPage · laufende Mandate je Land', () => {
  beforeEach(() => { api.fetchApplication.mockReset().mockResolvedValue(app()); api.putCoverage.mockReset().mockResolvedValue([]); });

  it('setzt und entfernt die Angabe fuer genau ein Land', async () => {
    render(<ApplicationPage />);
    // Die erste Leistung ist aufgeklappt.
    const boxes = await screen.findAllByRole('checkbox', { name: 'application.services.takeoverYes' });
    expect(boxes).toHaveLength(2);
    expect((boxes[0] as HTMLInputElement).checked).toBe(false);
    expect((boxes[1] as HTMLInputElement).checked).toBe(true);
    fireEvent.click(boxes[0]);
    await waitFor(() => expect(api.putCoverage).toHaveBeenCalledWith('s1', [{ country_code: 'DE', jurisdiction_code: null, takes_over_engagements: true }, 'AT']));
    fireEvent.click(boxes[1]);
    await waitFor(() => expect(api.putCoverage).toHaveBeenLastCalledWith('s1', ['DE', { country_code: 'AT', jurisdiction_code: null, takes_over_engagements: null }]));
  });
});
