import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { ProviderDetailPage } from './ProviderDetailPage';

const fetchProviderDetail = vi.fn();
vi.mock('../api/bookings', () => ({
  fetchProviderDetail: (...a: unknown[]) => fetchProviderDetail(...a),
  fetchProviderReviews: async () => ({ reviews: [], count: 0, average: null }),
  fetchSlots: async () => [],
  fetchUserBookings: async () => [{ id: 'b1', publicRef: '695edcfec0d4', providerName: 'TEST · PRD-E', providerDescriptor: '', providerAreaCodes: [], providerRegion: 'Testregion', providerWebsite: null, identityRevealed: true, slotStart: '2026-12-24T14:00:00Z', slotEnd: null, status: 'confirmed', message: null, providerPaused: false }],
}));
vi.mock('../lib/providerContext', () => ({ loadProviderContext: async () => null }));
vi.mock('../components/user/UserShell', () => ({ UserShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'en' } }),
}));

describe('ProviderDetailPage · offengelegtes Profil mit leeren Feldern (Fachpruefung 23.12.2026)', () => {
  it('stuerzt nicht ab, wenn Sprachen und Dossier fehlen', async () => {
    fetchProviderDetail.mockResolvedValue({
      provider_key: undefined, name: 'TEST · PRD-E · Testanbieter 07E', website_url: null, contact_email: null,
      countries_supported: null, languages: null, categories: null, services: null, credentials: null, excluded_services: null,
      work_mode: null, region: 'Testregion', pricing_table: null, public_ref: '695edcfec0d4', revealed: true,
      descriptor: 'Product Compliance · Testregion', area_codes: ['product-compliance'], descriptor_region: 'Testregion',
      specializations: ['Labelling review'], markets: ['US'], rating: 0, completed_count: 0, avg_response_hours: null,
      billing_model: 'project', is_verified: true, availability: 'available', bookable_chargeable: true,
      rank_basis: null, planned_prices: [], active_since: null, timezone: 'Europe/Berlin', is_test: true,
    });
    render(<MemoryRouter initialEntries={['/de/p/695edcfec0d4']}><Routes><Route path="/de/p/:ref" element={<ProviderDetailPage />} /></Routes></MemoryRouter>);
    expect((await screen.findAllByText(/TEST · PRD-E/)).length).toBeGreaterThan(0);
    expect(screen.getByText('detail.dossierTitle')).toBeInTheDocument();
  });
});
