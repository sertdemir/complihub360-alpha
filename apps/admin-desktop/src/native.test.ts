import { apiFetch } from './native';

describe('Weg der Anfragen', () => {
  const web = vi.fn(async () => new Response('web'));
  const mac = vi.fn(async () => new Response('mac'));
  const f = apiFetch(web as unknown as typeof fetch, mac as unknown as typeof fetch, 'https://beta.complihub360.com');
  const via = async (u: string | Request) => (await f(u)).text();

  it('schickt nur die eigene API über den Mac', async () => {
    expect(await via('https://beta.complihub360.com/api/v1/admin/areas/today')).toBe('mac');
    expect(await via(new Request('https://beta.complihub360.com/api/v1/admin/x', { method: 'POST' }))).toBe('mac');
    expect(await via('https://x.supabase.co/auth/v1/token')).toBe('web');
    expect(await via('https://beta.complihub360.com.fremd.test/api/v1/x')).toBe('web');
    expect(await via('/locales/de/common.json')).toBe('web');
  });
});
