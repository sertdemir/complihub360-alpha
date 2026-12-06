import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { USER_STAGE } from '../components/user/stage';

// ─── Die Buehne des Nutzer-Arbeitsbereichs steht an einer Stelle ─────────────
// Bis 06.12.2026 trug jede Nutzer-Seite ihre eigene Kopie der Gradient-Huelle,
// neun Stueck, alle mit festem `px-8 py-7`. Am Telefon rueckten Dashboard,
// Risk Maps, Termine und Benachrichtigungen deshalb um 40 px ein statt um
// 16 px wie jede andere Seite der drei Arbeitsbereiche.
//
// Der Test haelt zwei Dinge: Die Huelle kommt aus `components/user/stage.ts`
// (keine zweite Kopie mit eigenem Abstand), und ihr Abstand ist am Telefon der
// des `main` der Anbieter-Huelle.

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, '..');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return tsxFiles(p);
    return /\.tsx?$/.test(name) && !/\.(stories|test|figma)\.tsx?$/.test(name) ? [p] : [];
  });
}

// Die Huelle erkennt man an der Kombination: Gradient plus negativer Rand, der
// den Innenabstand des `main` aufhebt.
const KOPIE = /(["'`])(?:(?!\1)[^\\\n]|\\.)*\1/g;
const istHuelle = (literal: string) => /\bbg-gradient-stage\b/.test(literal) && /(^|\s)-mx-\d/.test(literal);

describe('Buehne des Nutzer-Arbeitsbereichs', () => {
  it('steht nur in components/user/stage.ts', () => {
    const fund: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const rel = relative(SRC, file).split('\\').join('/');
      if (rel === 'components/user/stage.ts') continue;
      const source = readFileSync(file, 'utf8');
      source.split('\n').forEach((zeile, i) => {
        for (const m of zeile.matchAll(KOPIE)) if (istHuelle(m[0])) fund.push(`${rel}:${i + 1}`);
      });
    }
    expect(fund, 'Eigene Kopie der Gradient-Huelle. USER_STAGE aus components/user/stage.ts nehmen.').toEqual([]);
  });

  it('rueckt am Telefon 16 px ein und ab lg 40 px, wie der main der Anbieter-Huelle', () => {
    const klassen = USER_STAGE.split(/\s+/);
    expect(klassen).toEqual(expect.arrayContaining(['px-4', 'py-6', 'lg:px-8', 'lg:py-7']));
    // Kein fester Abstand ohne Breitenstufe, der den Telefonwert ueberschreibt.
    expect(klassen.filter((k) => /^p[xy]?-/.test(k))).toEqual(['px-4', 'py-6']);
  });

  it('die Anbieter-Huelle traegt denselben Abstand an ihrem main', () => {
    const shell = readFileSync(join(SRC, 'components/provider/ProviderShell.tsx'), 'utf8');
    expect(shell).toMatch(/<main[^>]*bg-gradient-stage px-4 py-6 lg:px-8 lg:py-7/);
  });
});
