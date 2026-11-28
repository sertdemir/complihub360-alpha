import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import type { Application, ServiceCatalog } from '../../api/application';
import { ApiError } from '../../api/client';

// ─── Bewerbung · Leistung aus dem Katalog waehlen (Befund P01, 28.11.2026) ───
// "Add service" verlangte den internen Code als Freitext. Jetzt sucht man
// nach dem Namen (auch ueber gelaeufige Begriffe) und waehlt; gespeichert
// wird der Katalogcode.

const api = vi.hoisted(() => ({ fetchApplication: vi.fn(), fetchServiceCatalog: vi.fn(), createService: vi.fn() }));
vi.mock('../../components/provider/ProviderShell', () => ({ ProviderShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../api/application', async (orig) => ({
  ...(await orig<typeof import('../../api/application')>()),
  fetchApplication: () => api.fetchApplication(),
  fetchServiceCatalog: () => api.fetchServiceCatalog(),
  createService: (...a: unknown[]) => api.createService(...a),
  fetchChanges: () => Promise.resolve([]),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { resolvedLanguage: 'en' } }) }));

import { ApplicationPage } from './ApplicationPage';

const chapter = (complete: boolean) => ({ complete, missing: [] as string[] });
const app = (): Application => ({
  provider: {
    provider_key: 'k', name: 'Alder Quay VAT Services LLC', website_url: null, contact_email: 'elise@alderquay.example', languages: [], region: null, active_since: null,
    vat_id: null, vat_id_status: null, vat_id_checked_at: null, lifecycle_status: 'draft', lifecycle_status_since: null, lifecycle_status_reason: null,
    billing_ready: false, billing_block_reasons: [],
  },
  confidential: null,
  chapters: { account: chapter(true), legal: chapter(false), services: chapter(false), evidence: chapter(false), agreements: chapter(false), submit: { ready: false, missing: [] } },
  services: [], checklist: [], evidence: [], agreements: [], open_requests: [],
});
const CATALOG: ServiceCatalog = {
  areas: [{ code: 'tax-vat', label: 'Tax and VAT' }, { code: 'product-packaging', label: 'EPR and Packaging' }],
  services: [
    { code: 'tax-vat.registrations', area_code: 'tax-vat', area_label: 'Tax and VAT', label: 'VAT registrations', keywords: ['vat number', 'umsatzsteuer'] },
    { code: 'tax-vat.returns', area_code: 'tax-vat', area_label: 'Tax and VAT', label: 'VAT returns', keywords: ['vat filing', 'voranmeldung'] },
    { code: 'product-packaging.packaging', area_code: 'product-packaging', area_label: 'EPR and Packaging', label: 'Packaging registration', keywords: ['lucid', 'verpackg'] },
  ],
};
const open = async () => {
  render(<ApplicationPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'application.services.add' }));
  const box = await screen.findByRole('combobox');
  await waitFor(() => expect(box).not.toBeDisabled());
  return box;
};
const names = () => screen.getAllByRole('option').map((o) => o.textContent);

describe('ApplicationPage · Leistung waehlen', () => {
  beforeEach(() => { for (const f of Object.values(api)) f.mockReset(); api.fetchApplication.mockResolvedValue(app()); api.fetchServiceCatalog.mockResolvedValue(CATALOG); });

  it('findet Leistungen ueber "tax", den Namen und gelaeufige Begriffe', async () => {
    const box = await open();
    fireEvent.change(box, { target: { value: 'tax' } });
    expect(names().join('|')).toContain('VAT registrations');
    expect(names().join('|')).toContain('VAT returns');
    expect(names().join('|')).not.toContain('Packaging registration');
    fireEvent.change(box, { target: { value: 'voranmeldung' } });
    expect(names()).toHaveLength(1);
    expect(names()[0]).toContain('VAT returns');
    fireEvent.change(box, { target: { value: 'lucid' } });
    expect(names()[0]).toContain('Packaging registration');
    // Auch der interne Code fuehrt hin, er muss aber nicht mehr bekannt sein.
    fireEvent.change(box, { target: { value: 'tax-vat.returns' } });
    expect(names()[0]).toContain('VAT returns');
  });

  it('speichert beim Hinzufuegen den Katalogcode der gewaehlten Leistung', async () => {
    api.createService.mockResolvedValue({ id: 's1' });
    const box = await open();
    fireEvent.change(box, { target: { value: 'returns' } });
    fireEvent.click(screen.getByRole('option', { name: /VAT returns/ }));
    const addButtons = screen.getAllByRole('button', { name: 'application.services.add' });
    fireEvent.click(addButtons[addButtons.length - 1]);
    await waitFor(() => expect(api.createService).toHaveBeenCalledWith({ service_code: 'tax-vat.returns', service_name: undefined }));
  });

  it('ohne Auswahl geht nichts ab, und der Satz steht am Feld', async () => {
    const box = await open();
    const addButtons = screen.getAllByRole('button', { name: 'application.services.add' });
    fireEvent.click(addButtons[addButtons.length - 1]);
    expect(await screen.findByText('application.errors.serviceCode')).toBeInTheDocument();
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(api.createService).not.toHaveBeenCalled();
  });

  it('sagt es, wenn kein Eintrag passt', async () => {
    const box = await open();
    fireEvent.change(box, { target: { value: 'zzzz' } });
    expect(screen.getByText('application.services.searchEmpty')).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  it('laedt die Liste nicht: Meldung mit erneutem Versuch statt eines leeren Felds', async () => {
    api.fetchServiceCatalog.mockRejectedValueOnce(new ApiError('x', 500, 'c')).mockResolvedValue(CATALOG);
    render(<ApplicationPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'application.services.add' }));
    const failed = await waitFor(() => { const f = document.querySelector('[data-catalog-failed]'); if (!f) throw new Error('none'); return f as HTMLElement; });
    expect(failed).toHaveTextContent('application.services.catalogFailed');
    expect(screen.getByRole('combobox')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'application.submit.retry' }));
    await waitFor(() => expect(screen.getByRole('combobox')).not.toBeDisabled());
    expect(document.querySelector('[data-catalog-failed]')).toBeNull();
  });
});
