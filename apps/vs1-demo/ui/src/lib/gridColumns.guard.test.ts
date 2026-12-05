import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// ─── Kein Raster ohne Spaltenangabe fuer die schmale Breite ──────────────────
// `grid md:grid-cols-2` sieht harmlos aus und ist es meistens. Unter md hat
// das Raster dann aber EINE implizite Spalte der Breite `auto`, und die waechst
// auf den breitesten Inhalt: eine einzige nicht umbrechende Zeile (ein langer
// Name mit `truncate`, eine Knopfgruppe mit `shrink-0`) schiebt alle Karten und
// mit ihnen die Seite ueber den Rand. `truncate` greift dort nie, weil die
// Zelle keine Obergrenze hat.
//
// So liefen am 29.11.2026 drei Seiten auf dem Telefon ueber: Termine (213 px),
// die Admin-Pruefung (136 px) und die Sitzungen auf Spanisch (4 px). Das Muster
// stand an 85 Stellen; `grid-cols-1` (= minmax(0, 1fr)) behebt es, ohne ab der
// ersten responsiven Stufe etwas zu aendern.
//
// Der Test liest den Quelltext: jedes String-Literal mit dem Token `grid` und
// einer responsiven `…:grid-cols-…`-Klasse braucht auch eine Basis-Klasse
// `grid-cols-…`. Raster mit `grid-flow-col` oder eigenen `auto-cols-…` sind
// nicht gemeint und fallen nicht unter das Muster.

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, '..');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return tsxFiles(p);
    return /\.tsx$/.test(name) && !/\.(stories|test|figma)\.tsx$/.test(name) ? [p] : [];
  });
}

const LITERAL = /(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g;
const RESPONSIVE_COLS = /^(sm|md|lg|xl|2xl|mobile-m|mobile-l|tablet|desktop-s|min-\[[^\]]+\]):grid-cols-/;

function offenders(source: string): string[] {
  const out: string[] = [];
  for (const m of source.matchAll(LITERAL)) {
    const tokens = m[2].split(/\s+/);
    if (!tokens.includes('grid')) continue;
    if (!tokens.some((t) => RESPONSIVE_COLS.test(t))) continue;
    if (tokens.some((t) => t.startsWith('grid-cols-'))) continue;
    out.push(m[2].slice(0, 90));
  }
  return out;
}

describe('Raster', () => {
  it('das Muster erkennt den Fehler und laesst die richtige Form durch', () => {
    expect(offenders('<div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">')).toHaveLength(1);
    expect(offenders('<div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">')).toHaveLength(0);
    expect(offenders('<div className="grid grid-cols-2 gap-3 xl:grid-cols-4">')).toHaveLength(0);
    expect(offenders('<div className="inline-grid sm:grid-cols-2">')).toHaveLength(0);
  });

  it('jedes responsive Raster nennt auch seine Spalten fuer die schmale Breite', () => {
    const files = tsxFiles(SRC);
    expect(files.length).toBeGreaterThan(200);
    const found = files.flatMap((f) => offenders(readFileSync(f, 'utf8')).map((cls) => `${relative(SRC, f)}: ${cls}`));
    expect(found).toEqual([]);
  });
});
