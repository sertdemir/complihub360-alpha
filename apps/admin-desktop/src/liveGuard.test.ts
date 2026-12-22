import { guardFetch, useLiveGuard } from './liveGuard';

describe('Schreibschutz auf Live', () => {
  const inner = vi.fn(async () => new Response('{}'));
  const guarded = guardFetch(inner as unknown as typeof fetch, () => 'Abgebrochen');
  const next = () => useLiveGuard.getState().pending[0];
  beforeEach(() => { inner.mockClear(); useLiveGuard.setState({ pending: [] }); });

  it('lässt Lesen durch', async () => {
    await guarded('https://api.test/api/v1/admin/areas/today');
    expect(inner).toHaveBeenCalledTimes(1);
  });

  it('hält eine Änderung an, bis sie bestätigt ist', async () => {
    const res = guarded('https://api.test/api/v1/admin/operating-costs', { method: 'POST' });
    expect(inner).not.toHaveBeenCalled();
    expect(next()).toMatchObject({ method: 'POST', path: '/api/v1/admin/operating-costs' });
    next().answer(true);
    await res;
    expect(inner).toHaveBeenCalledTimes(1);
  });

  it('schickt nach dem Abbrechen nichts', async () => {
    const res = guarded(new Request('https://api.test/api/v1/admin/operating-costs/1', { method: 'DELETE' }));
    useLiveGuard.getState().answer(false);
    expect((await res).status).toBe(409);
    expect(inner).not.toHaveBeenCalled();
  });

  it('fragt bei zwei Änderungen zweimal', async () => {
    const a = guarded('https://api.test/api/v1/admin/a', { method: 'POST' });
    const b = guarded('https://api.test/api/v1/admin/b', { method: 'POST' });
    useLiveGuard.getState().answer(true);
    useLiveGuard.getState().answer(false);
    expect([(await a).status, (await b).status]).toEqual([200, 409]);
  });

  it('stört Anmeldung und fremde Dienste nicht', async () => {
    await guarded('https://x.supabase.co/auth/v1/token', { method: 'POST' });
    await guarded('https://api.test/api/v1/auth/adopt', { method: 'POST' });
    expect(inner).toHaveBeenCalledTimes(2);
  });
});
