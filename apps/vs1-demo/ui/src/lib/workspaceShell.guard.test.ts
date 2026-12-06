import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROLE_TAG } from '../components/ui/AccountBlock';

// ─── Eine Hülle für Nutzer, Anbieter und Admin ────────────────────────────────
// Bis 06.12.2026 hatten die drei Arbeitsbereiche drei Kopfleisten (49, 49 und
// 60 px), das Konto stand zweimal oben und einmal unten, und der Admin hatte
// kein "Abmelden". Gewählt wurde im Canvas die Variante 2B: eine Leiste mit
// 56 px, die nur die Werkzeuge der Rolle trägt; das Konto steht als geteilter
// AccountBlock am Fuß der Seitenleiste; der Rollenname steht UNTER dem Logo.
// Für den Admin gilt 3B: dieselbe Bühne (Gradient) wie im Anbieter-Bereich.

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, '..');
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

const SHELLS = {
  Nutzer: read('components/user/UserShell.tsx'),
  Anbieter: read('components/provider/ProviderShell.tsx'),
  Admin: read('components/admin/AdminShell.tsx'),
};

/** Der Abschnitt der Desktop-Kopfleiste: vom Marker bis zum <main>. */
function topbar(source: string): string {
  const start = source.indexOf('data-workspace-topbar');
  const end = source.indexOf('<main', start);
  expect(start, 'Kopfleiste ohne data-workspace-topbar').toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return source.slice(source.lastIndexOf('<', start), end);
}

describe.each(Object.entries(SHELLS))('Hülle: %s', (_name, source) => {
  it('Kopfleiste ist 56 px hoch und rückt 16 px ein', () => {
    const bar = topbar(source);
    const klassen = /className="([^"]+)"/.exec(bar)?.[1].split(/\s+/) ?? [];
    expect(klassen).toEqual(expect.arrayContaining(['hidden', 'lg:flex', 'h-14', 'shrink-0', 'px-4', 'border-b', 'border-stroke']));
    // Kein senkrechter Abstand, der die Höhe wieder vom Inhalt abhängig macht.
    expect(klassen.filter((k) => /^py-/.test(k))).toEqual([]);
  });

  it('Kopfleiste trägt kein Konto: weder Name noch "Abmelden"', () => {
    const bar = topbar(source);
    expect(bar).not.toMatch(/signOut|companyName|providerName/);
  });

  it('Konto steht als AccountBlock am Fuß der Seitenleiste', () => {
    const sidebar = source.slice(source.indexOf('<Sidebar'), source.indexOf('</Sidebar>'));
    expect(sidebar).toMatch(/footer=\{[\s\S]*<AccountBlock[\s\S]*onSignOut=\{signOut\}/);
  });
});

describe('Rollenname unter dem Logo', () => {
  it.each(['Anbieter', 'Admin'] as const)('%s: steht unter dem Lockup, nicht daneben', (name) => {
    const source = SHELLS[name];
    const logo = source.slice(source.indexOf('logo={'), source.indexOf('data-role-tag'));
    expect(logo).toContain('className="flex flex-col items-start"');
    expect(source).toMatch(/<span className=\{ROLE_TAG\} data-role-tag>/);
  });

  it('Nutzer: trägt keinen Rollennamen', () => {
    expect(SHELLS.Nutzer).not.toContain('data-role-tag');
  });

  it('ROLE_TAG: 16 px Zeile (Kopf der Seitenleiste 72 px) und der kontraststarke Goldton', () => {
    const klassen = ROLE_TAG.split(/\s+/);
    expect(klassen).toEqual(expect.arrayContaining(['text-[11px]', 'leading-4', 'uppercase', 'text-fg-accent-strong']));
  });
});

describe('Admin', () => {
  it('main steht auf der Bühne der Anbieter-Hülle', () => {
    const abstand = /<main[^>]*className="([^"]+)"/;
    expect(abstand.exec(SHELLS.Admin)?.[1]).toBe(abstand.exec(SHELLS.Anbieter)?.[1]);
    expect(SHELLS.Admin).toMatch(/<main[^>]*bg-gradient-stage px-4 py-6 lg:px-8 lg:py-7/);
  });

  it('hat "Abmelden" in beiden Sprachen und auch im Mobil-Panel', () => {
    // Der Admin hat eine eigene DE/EN-Tabelle statt der Produkt-Sprachdateien.
    const texte = read('pages/admin/cockpit/strings.ts');
    expect(texte).toContain("signOut: 'Abmelden'");
    expect(texte).toContain("signOut: 'Sign out'");
    const mobil = SHELLS.Admin.slice(SHELLS.Admin.indexOf('<WorkspaceMobileBar'), SHELLS.Admin.indexOf('data-workspace-topbar'));
    expect(mobil).toMatch(/onClick=\{signOut\}/);
  });
});
