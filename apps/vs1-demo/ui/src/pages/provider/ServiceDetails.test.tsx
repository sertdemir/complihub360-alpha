import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Service, ServiceCatalog } from '../../api/application';

// ─── Angaben je Leistung im Anbieter-Dossier (Beta-Feedback 12.12.2026) ─────

const api = vi.hoisted(() => ({ fetchServiceCatalog: vi.fn(), saveService: vi.fn() }));
vi.mock('../../api/application', async (orig) => ({
  ...(await orig<typeof import('../../api/application')>()),
  fetchServiceCatalog: () => api.fetchServiceCatalog(),
  saveService: (...a: unknown[]) => api.saveService(...a),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { resolvedLanguage: 'en' } }) }));

import { ServiceDetails, resetServiceDetailSpecs } from './ServiceDetails';

const CATALOG: ServiceCatalog = {
  areas: [], services: [],
  detail_fields: {
    'data-privacy': [
      { field: 'people_groups', card: 'D02', options: ['website_or_app_users', 'employees_or_job_applicants'] },
      { field: 'document_types', card: 'D07', options: ['website_or_app_privacy_notice'] },
    ],
  },
};
const service = (over: Partial<Service> = {}): Service => ({
  id: 's1', service_code: 'data-privacy.notices', service_name: 'Privacy notices', description: null, pricing_model: null, price_min: null, price_max: null,
  currency: null, pricing_basis: null, response_time_hours: null, completion_days_estimate: null, capacity_status: 'open', status: 'approved', coverage: [], ...over,
});
const box = (key: string) => screen.getByText(key).closest('label')!.querySelector('input') as HTMLInputElement;

beforeEach(() => { vi.clearAllMocks(); resetServiceDetailSpecs(); api.fetchServiceCatalog.mockResolvedValue(CATALOG); });

describe('ServiceDetails', () => {
  it('zeigt je Feld, was hinterlegt ist — und sonst, dass nichts hinterlegt ist', async () => {
    render(<ServiceDetails service={service({ people_groups: ['employees_or_job_applicants'] })} onChanged={() => {}} />);
    expect(await screen.findByText('home:wizard.cards.q_D02_employees_or_job_applicants.title')).toBeInTheDocument();
    expect(screen.getByText('application.details.none')).toBeInTheDocument();
  });

  it('ein Bereich ohne solche Angaben zeigt keinen leeren Kasten', async () => {
    render(<ServiceDetails service={service({ service_code: 'tax-vat.registrations' })} onChanged={() => {}} />);
    await waitFor(() => expect(api.fetchServiceCatalog).toHaveBeenCalled());
    expect(screen.queryByTestId('service-details')).toBeNull();
  });

  it('sendet nur das geaenderte Feld und sagt, dass die Angabe erst nach der Pruefung gilt', async () => {
    api.saveService.mockResolvedValue({ updated: [], held: ['people_groups'] });
    const onChanged = vi.fn();
    render(<ServiceDetails service={service()} onChanged={onChanged} />);
    fireEvent.click(await screen.findByText('application.details.edit'));
    fireEvent.click(box('home:wizard.cards.q_D02_website_or_app_users.title'));
    fireEvent.click(screen.getByText('application.details.save'));
    await waitFor(() => expect(api.saveService).toHaveBeenCalledWith('s1', { people_groups: ['website_or_app_users'] }));
    expect(await screen.findByText('application.change.sent')).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
  });

  it('sagt "gespeichert", wenn der Server die Angabe direkt uebernimmt', async () => {
    api.saveService.mockResolvedValue({ updated: ['people_groups'], held: [] });
    render(<ServiceDetails service={service({ status: 'pending_verification' })} onChanged={() => {}} />);
    fireEvent.click(await screen.findByText('application.details.edit'));
    fireEvent.click(box('home:wizard.cards.q_D02_website_or_app_users.title'));
    fireEvent.click(screen.getByText('application.details.save'));
    expect(await screen.findByText('application.change.saved')).toBeInTheDocument();
  });

  it('ohne Aenderung wird nichts gesendet', async () => {
    render(<ServiceDetails service={service()} onChanged={() => {}} />);
    fireEvent.click(await screen.findByText('application.details.edit'));
    fireEvent.click(screen.getByText('application.details.save'));
    expect(api.saveService).not.toHaveBeenCalled();
  });

  it('ein Speicherfehler steht am Formular, die Auswahl bleibt', async () => {
    api.saveService.mockRejectedValue(new Error('boom'));
    render(<ServiceDetails service={service()} onChanged={() => {}} />);
    fireEvent.click(await screen.findByText('application.details.edit'));
    fireEvent.click(box('home:wizard.cards.q_D02_website_or_app_users.title'));
    fireEvent.click(screen.getByText('application.details.save'));
    expect(await screen.findByText('application.details.failed')).toBeInTheDocument();
    expect(box('home:wizard.cards.q_D02_website_or_app_users.title').checked).toBe(true);
  });

  it('laedt die Auswahl nicht, sagt das und bietet erneutes Laden an', async () => {
    api.fetchServiceCatalog.mockRejectedValueOnce(new Error('down'));
    render(<ServiceDetails service={service()} onChanged={() => {}} />);
    fireEvent.click(await screen.findByText('application.details.retry'));
    expect(await screen.findByText('application.details.title')).toBeInTheDocument();
  });
});
