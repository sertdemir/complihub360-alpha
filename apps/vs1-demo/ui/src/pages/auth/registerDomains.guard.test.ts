import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DOMAINS } from '../../lib/domains';

// ─── Waechter: jeder Bereich hat in der Registrierung einen Namen ────────────
// Schritt 3 zeigt die Bereiche aus DOMAINS als Auswahl und holt ihre Namen aus
// auth:register.domains.<i18nKey>. Als der neunte Bereich (environment) dazukam,
// fehlte der Schluessel in allen vier Sprachen — die Schluesselparitaet blieb
// gruen, und auf der Seite stand „register.domains.environment" (Befund 28.11.2026).

const LOCALES = ['en', 'de', 'es', 'tr'] as const;

describe('Registrierung · Bereichsnamen', () => {
  for (const lng of LOCALES) {
    it(`${lng}: jeder Bereich aus DOMAINS hat einen Namen`, () => {
      const file = resolve(__dirname, `../../../public/locales/${lng}/auth.json`);
      const names = JSON.parse(readFileSync(file, 'utf8')).register.domains as Record<string, string>;
      const fehlend = DOMAINS.map((d) => d.i18nKey).filter((k) => !names[k]?.trim());
      expect(fehlend).toEqual([]);
    });
  }
});
