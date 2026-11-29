import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageTitleFor, PAGE_TITLE_KEYS } from './pageTitles';
import { PUBLIC_ROUTES } from './publicRoutes';

// ─── Jede Seite hat einen Namen im Tab ───────────────────────────────────────
// Zwei Wege, auf denen eine Seite wieder namenlos wird, und beide sind still:
//   · eine neue Route in App.tsx, die weder im oeffentlichen Manifest noch in
//     lib/pageTitles steht — sie heisst dann „CompliHub360" wie 47 Seiten vor
//     dem 29.11.2026,
//   · ein Schluessel, den lib/pageTitles liest und eine Sprachdatei nicht hat —
//     dann steht der rohe Pfad „pageTitles.xyz" im Tab.
// Der erste Test liest deshalb die Routen aus dem Quelltext von App.tsx statt
// aus einer zweiten, handgepflegten Liste.

const here = dirname(fileURLToPath(import.meta.url));
const LOCALES = ['en', 'de', 'es', 'tr'] as const;
const loadCommon = (lng: string) =>
  JSON.parse(readFileSync(resolve(here, `../../public/locales/${lng}/common.json`), 'utf8'));
const appSource = readFileSync(resolve(here, '../App.tsx'), 'utf8');

/** Die Seiten-Routen aus App.tsx: alles mit eigenem Screen, ohne Weiterleitungen und Platzhalter. */
function pageRoutes(): string[] {
  const out: string[] = [];
  for (const m of appSource.matchAll(/<Route path="([^"]+)" element=\{<(\w+)/g)) {
    const [, path, element] = m;
    if (path.startsWith('/') || path === '*' || path.endsWith('/*') && element !== 'WizardRoutes') continue;
    if (/Redirect$|^Navigate$|^LocaleLayout$/.test(element)) continue;
    out.push(path.replace(/\/\*$/, ''));
  }
  return out;
}
/** `:ref` → ein Beispielwert, damit die Muster in lib/pageTitles greifen koennen. */
const sample = (path: string) => path.replace(/:\w+/g, 'x');
const isPublic = (path: string) =>
  PUBLIC_ROUTES.some((r) => r.path === path) || path === 'compliance/:area' || path === 'markets/:code';

describe('Seitentitel', () => {
  it('findet die Routen in App.tsx', () => {
    // Faellt das Muster oben ins Leere (Umbau der Routen-Schreibweise), waere
    // der naechste Test gruen, ohne etwas zu pruefen.
    expect(pageRoutes().length).toBeGreaterThanOrEqual(55);
    expect(pageRoutes()).toContain('dashboard/termine');
    expect(pageRoutes()).toContain('wizard');
  });

  it('jede Route ist oeffentlich (Manifest) oder hat einen Titel (lib/pageTitles)', () => {
    const nameless = pageRoutes().filter((p) => !isPublic(p) && !pageTitleFor(sample(p)));
    expect(nameless).toEqual([]);
  });

  for (const lng of LOCALES) {
    it(`${lng}: jeder gelesene Schluessel steht in common:pageTitles`, () => {
      const titles = loadCommon(lng).pageTitles ?? {};
      const missing = PAGE_TITLE_KEYS.filter((k) => typeof titles[k] !== 'string' || !titles[k].trim());
      expect(missing).toEqual([]);
    });
  }

  it('common:pageTitles traegt keine Schluessel, die niemand liest', () => {
    const unused = Object.keys(loadCommon('en').pageTitles ?? {}).filter((k) => !PAGE_TITLE_KEYS.includes(k));
    expect(unused).toEqual([]);
  });

  it('das Anbieterprofil nennt im Titel nie den Anbieter', () => {
    // ADR-0004: vor der Buchung ist der Anbieter ein Pseudonym. Der Titel
    // haengt deshalb an der Route, nicht an den Daten der Seite.
    expect(pageTitleFor('p/c3d4e5f6a1b2')).toEqual({ key: 'providerProfile' });
    expect(pageTitleFor('p/c3d4e5f6a1b2/schedule')).toEqual({ key: 'bookAppointment' });
  });

  it('der Arbeitsbereich je Bereich heisst wie der Bereich', () => {
    expect(pageTitleFor('dashboard/workbench/tax-vat')).toEqual({ area: 'tax-vat' });
  });
});
