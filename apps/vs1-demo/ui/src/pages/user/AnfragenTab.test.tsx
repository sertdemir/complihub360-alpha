import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnfragenTab } from './AnfragenTab';
import type { UserRequestRow } from '../../api/requests';

// ─── D1 · Antwort ueberfaellig (EN-Launch Schritt 2) ─────────────────────────
// Der abgenommene Zustand erscheint nur, wenn der Anbieter bestaetigt und die
// Antwortfrist gerissen hat. Bei "Expired" waere "You can continue waiting"
// falsch — dort steht er nicht.

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'en' } }),
}));
vi.mock('../../components/user/WizardDrawer', () => ({ useWizardDrawer: () => ({ openWizard: vi.fn() }) }));
vi.mock('../../components/shared/ThreadDrawer', () => ({ ThreadDrawer: () => null }));
vi.mock('../../components/user/RequestActionsDrawer', () => ({ RequestActionsDrawer: () => null }));
vi.mock('../../lib/requestContext', () => ({ useRequestContext: () => ({ kontext: () => 'ctx', beschreibung: () => 'Tax & VAT · Berlin', anbieter: () => 'Verified Provider · Tax & VAT · Northern Germany' }) }));
const runSearch = vi.fn();
vi.mock('../../api/search', () => ({ runSearch: (...a: unknown[]) => runSearch(...a) }));
vi.mock('../../components/user/PartnerDrawer', () => ({
  PartnerDrawer: ({ open, provider }: { open: boolean; provider: { title: string } | null }) => (open && provider ? <p>drawer:{provider.title}</p> : null),
}));
const anon = (ref: string, title: string, match: number) => ({ public_ref: ref, title, letter: 'B', descriptor: 'x', match, match_tier: 'high' });

const row = (over: Partial<UserRequestRow>): UserRequestRow => ({
  uuid: 'u1', id: 'RQ-U1', status: 'active', statusLabel: 'Provider confirmed', company: 'Verified tax advisory · Northern Germany',
  meta: 'tax-vat · DE', action: { label: 'View thread', variant: 'secondary' }, bucket: 'confirmed',
  rawStatus: 'confirmed', category: 'tax-vat', country: 'DE', slaDeadline: null, ...over,
});

function renderTab(rows: UserRequestRow[]) {
  return render(
    <MemoryRouter initialEntries={['/en/dashboard/termine']}>
      <Routes>
        <Route path="/:locale/dashboard/termine" element={<AnfragenTab rows={rows} />} />
        <Route path="/:locale/dashboard/workbench/:domain" element={<p>workbench</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const HEADING = 'common:states.providerResponseOverdue.heading';

describe('AnfragenTab · Antwort ueberfaellig (D1)', () => {
  beforeEach(() => localStorage.clear());

  it('zeigt den Zustand, wenn die Antwortfrist nach der Bestaetigung gerissen ist', () => {
    renderTab([row({ slaDeadline: new Date(Date.now() - 3_600_000).toISOString() })]);
    expect(screen.getByText(HEADING)).toBeInTheDocument();
    expect(screen.getByText('common:states.providerResponseOverdue.message')).toBeInTheDocument();
  });

  // Begriffsregel 28.11.2026: ein Anbieter ist nie "Partner"; das Label der
  // Zeile sagt schon "Verified Provider".
  it('traegt kein PARTNER-Schild', () => {
    renderTab([row({})]);
    expect(screen.queryByText('PARTNER')).not.toBeInTheDocument();
  });

  it('nicht bei laufender Frist und nicht bei "Expired"', () => {
    renderTab([
      row({ uuid: 'a', slaDeadline: new Date(Date.now() + 3_600_000).toISOString() }),
      row({ uuid: 'b', bucket: 'overdue', rawStatus: 'expired', statusLabel: 'Expired' }),
    ]);
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
  });

  it('Keep Waiting blendet ihn fuer diese Anfrage aus — dauerhaft im Browser', () => {
    const r = row({ slaDeadline: new Date(Date.now() - 3_600_000).toISOString() });
    const { unmount } = renderTab([r]);
    fireEvent.click(screen.getByRole('button', { name: 'common:states.actions.keepWaiting' }));
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
    unmount();
    renderTab([r]);
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
  });

  it('See Another Match fuehrt zu den Anbietern des Bereichs', () => {
    renderTab([row({ slaDeadline: new Date(Date.now() - 3_600_000).toISOString() })]);
    fireEvent.click(screen.getByRole('button', { name: 'common:states.actions.seeAnotherMatch' }));
    expect(screen.getByText('workbench')).toBeInTheDocument();
  });
});

// ─── 11A · Alternative available (Canvas-Wahl 28.11.2026) ────────────────────
// "See Another Match" zeigt eine Alternative an Ort und Stelle — nur, wenn die
// Suche einen ANDEREN Anbieter liefert. Sonst bleibt der Weg zur Bereichsseite.
describe('AnfragenTab · Alternative available (11A)', () => {
  beforeEach(() => { localStorage.clear(); runSearch.mockReset(); });
  const overdue = row({ slaDeadline: new Date(Date.now() - 3_600_000).toISOString(), providerRef: 'ref-current' });
  const ALT = 'common:states.alternativeAvailable.heading';

  it('zeigt den besten anderen Anbieter, nie den angefragten', async () => {
    runSearch.mockResolvedValue({ providers: [anon('ref-current', 'Verified Provider A', 95), anon('ref-other', 'Verified Provider B', 87)] });
    renderTab([overdue]);
    fireEvent.click(screen.getByRole('button', { name: 'common:states.actions.seeAnotherMatch' }));
    expect(await screen.findByText(ALT)).toBeInTheDocument();
    expect(screen.getByText('Verified Provider B')).toBeInTheDocument();
    expect(screen.queryByText('Verified Provider A')).not.toBeInTheDocument();
    expect(runSearch).toHaveBeenCalledWith({ country: 'DE', categories: ['tax-vat'] });
  });

  it('ohne anderen Anbieter: kein Versprechen, sondern die Bereichsseite', async () => {
    runSearch.mockResolvedValue({ providers: [anon('ref-current', 'Verified Provider A', 95)] });
    renderTab([overdue]);
    fireEvent.click(screen.getByRole('button', { name: 'common:states.actions.seeAnotherMatch' }));
    expect(await screen.findByText('workbench')).toBeInTheDocument();
  });

  it('Review Alternative oeffnet die Anbieter-Schublade, Keep Current Request schliesst den Hinweis', async () => {
    runSearch.mockResolvedValue({ providers: [anon('ref-other', 'Verified Provider B', 87)] });
    renderTab([overdue]);
    fireEvent.click(screen.getByRole('button', { name: 'common:states.actions.seeAnotherMatch' }));
    fireEvent.click(await screen.findByRole('button', { name: 'common:states.actions.reviewAlternative' }));
    expect(screen.getByText('drawer:Verified Provider B')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'common:states.actions.keepCurrentRequest' }));
    await waitFor(() => expect(screen.queryByText(ALT)).not.toBeInTheDocument());
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
  });
});
