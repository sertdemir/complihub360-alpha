import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('./client', async (orig) => ({ ...(await orig<typeof import('./client')>()), apiFetch }));

import { fetchSessions } from './sessions';

// Fachpruefung 22.12.2026: nach vielen Testlaeufen zeigte das Dashboard nur
// 20 Karten, aeltere liessen sich nicht mehr oeffnen.
describe('fetchSessions', () => {
  beforeEach(() => { apiFetch.mockReset(); localStorage.clear(); });

  it('holt alle Seiten, bis der Server keine weiteren meldet', async () => {
    const row = (i: number) => ({ id: `s${i}` });
    apiFetch
      .mockResolvedValueOnce({ ok: true, sessions: Array.from({ length: 100 }, (_, i) => row(i)), has_more: true })
      .mockResolvedValueOnce({ ok: true, sessions: [row(100), row(101)], has_more: false });
    const all = await fetchSessions();
    expect(all).toHaveLength(102);
    expect(apiFetch.mock.calls.map((c) => c[0])).toEqual([
      '/api/v1/sessions?limit=100&offset=0',
      '/api/v1/sessions?limit=100&offset=100',
    ]);
  });

  it('ein aelterer Server ohne has_more liefert eine Seite', async () => {
    apiFetch.mockResolvedValueOnce({ ok: true, sessions: [{ id: 'a' }] });
    expect(await fetchSessions()).toHaveLength(1);
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });
});
