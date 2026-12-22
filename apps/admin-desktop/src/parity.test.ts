import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { ADMIN_NAV } from '@ui/components/admin/adminNav';
import { ROUTES } from './routes';

// Web und App müssen dasselbe können: Fällt die App aus, übernimmt das Web.
const read = (p: string) => readFileSync(path.resolve(__dirname, p), 'utf8');
const webApp = read('../../vs1-demo/ui/src/App.tsx');

/** Alle Admin-Seiten des Webs, mit dem Namen der Seite hinter dem Alias. */
const webRoutes = [...webApp.matchAll(/<Route path="(admin[^"]*)" element={<(\w+) \/>}/g)].map(([, p, alias]) => {
  const real = new RegExp(`const ${alias} = [^\\n]*?m\\.(\\w+)`).exec(webApp)?.[1] ?? alias;
  return `${p} → ${real}`;
});

describe('Web und App sind funktional gleich', () => {
  it('kennt jede Admin-Seite des Webs, und keine andere', () => {
    expect(webRoutes.length).toBeGreaterThan(10);
    expect(ROUTES.map((r) => `${r.path} → ${r.name}`).sort()).toEqual([...webRoutes].sort());
  });

  it('erreicht jeden Menüpunkt', () => {
    const paths = new Set(ROUTES.map((r) => r.path));
    for (const it of ADMIN_NAV.flatMap((g) => g.items)) expect(paths).toContain(it.to ? `admin/${it.to}` : 'admin');
  });

  it('ruft nichts auf, was den Server-Schlüssel braucht', () => {
    const src = readdirSync(__dirname, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts')).map((f) => read(f)).join('\n');
    expect(src).not.toMatch(/billing\/run|watchers\/tick|x-api-key|SERVICE_ROLE/i);
  });
});
