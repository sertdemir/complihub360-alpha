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
    'legal-advisory': [
      { field: 'document_types', card: 'J06', options: ['customer_or_supplier', 'website_or_app_terms'] },
      { field: 'document_actions', card: 'J06', pair: { card: 'J03' }, options: ['customer_or_supplier:review', 'customer_or_supplier:create_new_documents', 'website_or_app_terms:review', 'website_or_app_terms:create_new_documents'] },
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

  // ─── Paare aus Vertragsart und Handlung (Fachpruefung, 15.12.2026) ────────
  describe('Paare aus Vertragsart und Handlung', () => {
    const legal = (over: Partial<Service> = {}) => service({ service_code: 'legal-advisory.contracts', ...over });
    const T = (k: string) => `home:wizard.cards.q_J06_${k}.title`;
    const A = (k: string) => `home:wizard.cards.q_J03_${k}.title`;

    it('zeigt hinterlegte Paare je Vertragsart', async () => {
      render(<ServiceDetails service={legal({ document_types: ['customer_or_supplier', 'website_or_app_terms'], document_actions: ['customer_or_supplier:create_new_documents', 'website_or_app_terms:review'] })} onChanged={() => {}} />);
      expect(await screen.findByText(`${T('customer_or_supplier')}: ${A('create_new_documents')}`)).toBeInTheDocument();
      expect(screen.getByText(`${T('website_or_app_terms')}: ${A('review')}`)).toBeInTheDocument();
    });

    it('bietet Handlungen erst an, wenn eine Vertragsart gewaehlt ist', async () => {
      render(<ServiceDetails service={legal()} onChanged={() => {}} />);
      fireEvent.click(await screen.findByText('application.details.edit'));
      expect(screen.getByText('application.details.pairsHint')).toBeInTheDocument();
      expect(screen.queryByText(A('review'))).toBeNull();
      fireEvent.click(box(T('customer_or_supplier')));
      expect(screen.queryByText('application.details.pairsHint')).toBeNull();
      expect(screen.getAllByText(A('review'))).toHaveLength(1);
    });

    it('speichert genau die gewaehlten Paare — kein Kreuzpaar', async () => {
      api.saveService.mockResolvedValue({ updated: [], held: ['document_types', 'document_actions'] });
      render(<ServiceDetails service={legal()} onChanged={() => {}} />);
      fireEvent.click(await screen.findByText('application.details.edit'));
      fireEvent.click(box(T('customer_or_supplier')));
      fireEvent.click(box(T('website_or_app_terms')));
      const pairs = screen.getByTestId('service-details-pairs');
      const inPairs = (type: string, action: string) => {
        const group = Array.from(pairs.querySelectorAll('fieldset')).find((f) => f.querySelector('legend')!.textContent === T(type))!;
        return Array.from(group.querySelectorAll('label')).find((l) => l.textContent === A(action))!.querySelector('input') as HTMLInputElement;
      };
      fireEvent.click(inPairs('customer_or_supplier', 'create_new_documents'));
      fireEvent.click(inPairs('website_or_app_terms', 'review'));
      fireEvent.click(screen.getByText('application.details.save'));
      await waitFor(() => expect(api.saveService).toHaveBeenCalledWith('s1', {
        document_types: ['customer_or_supplier', 'website_or_app_terms'],
        document_actions: ['customer_or_supplier:create_new_documents', 'website_or_app_terms:review'],
      }));
    });

    it('nimmt die Paare einer abgewaehlten Vertragsart beim Speichern heraus', async () => {
      api.saveService.mockResolvedValue({ updated: [], held: [] });
      render(<ServiceDetails service={legal({ document_types: ['customer_or_supplier', 'website_or_app_terms'], document_actions: ['customer_or_supplier:review', 'website_or_app_terms:review'] })} onChanged={() => {}} />);
      fireEvent.click(await screen.findByText('application.details.edit'));
      // Die Vertragsart steht zweimal da: als Auswahl und als Ueberschrift ihrer Paare.
      fireEvent.click(screen.getAllByText(T('website_or_app_terms')).map((el) => el.closest('label')).find(Boolean)!.querySelector('input')!);
      fireEvent.click(screen.getByText('application.details.save'));
      await waitFor(() => expect(api.saveService).toHaveBeenCalledWith('s1', { document_types: ['customer_or_supplier'], document_actions: ['customer_or_supplier:review'] }));
    });
  });
});
