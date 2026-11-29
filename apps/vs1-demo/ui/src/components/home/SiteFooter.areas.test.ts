import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOMAINS } from '@/lib/domains';

// ─── Footer: jeder Bereich hat in jeder Sprache einen Namen ──────────────────
// Die Bereichsspalte des Footers kommt aus lib/domains (SiteFooter.tsx,
// AREA_LINKS) und liest ihre Namen aus home:footer.columns.areas.links.<key>.
// Fehlt ein Schluessel, zeigt t() den englischen Namen aus lib/domains — ohne
// Fehler, ohne Warnung, auf jeder Seite.
//
// Genau so stand „Environmental & Chemical Compliance" vom 18.09. bis zum
// 29.11.2026 englisch im deutschen, spanischen und tuerkischen Footer: die
// neunte Domain kam in lib/domains dazu, der Footer-Schluessel nicht. Weil er
// in ALLEN vier Sprachen fehlte, auch in EN, war die Schluesselparitaet
// (`npm run i18n:check`) gruen. Gefunden hat es erst der Vergleich der
// gerenderten Seiten (UI-Check 2026-11-29).
//
// Dieser Test haengt die Sprachdateien deshalb an lib/domains statt
// aneinander: eine zehnte Domain ohne Footer-Namen wird hier rot.

const here = dirname(fileURLToPath(import.meta.url));
const LOCALES = ['en', 'de', 'es', 'tr'] as const;

function footerAreaLinks(lng: string): Record<string, unknown> {
  const home = JSON.parse(readFileSync(resolve(here, `../../../public/locales/${lng}/home.json`), 'utf8'));
  return home.footer.columns.areas.links;
}

describe('SiteFooter · Bereichsspalte', () => {
  for (const lng of LOCALES) {
    it(`${lng}: jeder Bereich aus lib/domains hat einen eigenen Footer-Namen`, () => {
      const links = footerAreaLinks(lng);
      const missing = DOMAINS.filter((d) => typeof links[d.i18nKey] !== 'string' || !(links[d.i18nKey] as string).trim()).map((d) => d.i18nKey);
      expect(missing, `home:footer.columns.areas.links fehlt in ${lng}`).toEqual([]);
    });
  }

  it('die Uebersetzungen sind nicht der englische Rueckfall', () => {
    // Faengt den zweiten Weg zum selben Fehler: Schluessel angelegt, englischen
    // Text hineinkopiert. Bereiche, die in einer Sprache zu Recht gleich heissen,
    // gibt es heute keine.
    const en = footerAreaLinks('en');
    for (const lng of LOCALES.filter((l) => l !== 'en')) {
      const links = footerAreaLinks(lng);
      const same = DOMAINS.filter((d) => links[d.i18nKey] === en[d.i18nKey]).map((d) => d.i18nKey);
      expect(same, `in ${lng} noch englisch`).toEqual([]);
    }
  });
});
