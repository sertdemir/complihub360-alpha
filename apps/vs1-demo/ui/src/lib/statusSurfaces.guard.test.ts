import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// ─── Statusflaechen: ein Token, themenfaehig, kein eigenes Dark-Rezept ───────
// Bis 06.12.2026 standen `success|warning|error|info` → `bg` als feste
// Hex-Werte in tailwind.config.js. Im Dark Mode blieb die Flaeche hell; jede
// Stelle half sich mit einem eigenen `dark:bg-…-500/10`, acht Stellen hatten
// keines (UI-Check 29.11.2026: Login, Registrierung, Rechtsseiten, Kontakt,
// Admin-Pruefung, Einstellungen). Wahl 1A: die Flaechen kommen aus den
// Compass-Variablen color/bg/{status}-light und -medium, deckend in beiden
// Themes, der Text darauf steht in text-fg.
//
// Der Test haelt drei Dinge fest:
//  1. die vier Tokens zeigen auf die CSS-Variablen,
//  2. jede Variable ist fuer Hell UND Dunkel definiert,
//  3. neben `bg-{status}-bg` steht kein `dark:bg-…` mehr.
//
// Die Badge-Familie (Badge, Tag, ProviderBadges, Schritt-Marken) war bis
// 06.12.2026 ausgenommen und trug ein eigenes Dark-Rezept aus der
// Tailwind-Palette (emerald|amber|red|sky-500/15). Mit der zweiten Wahl 1A
// folgt sie derselben Regel; die Ausnahmeliste ist entfallen. Dazu kommt:
//  4. ein Statuston der Familie = Flaeche + Kontur color/border/{status} +
//     Text in text-fg.

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, '..');
const UI = resolve(SRC, '..');
const STATUSES = ['success', 'warning', 'error', 'info'] as const;

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return tsxFiles(p);
    return /\.tsx?$/.test(name) && !/\.(stories|test|figma)\.tsx?$/.test(name) ? [p] : [];
  });
}

describe('Statusflaechen sind themenfaehig', () => {
  const tailwind = readFileSync(resolve(UI, 'tailwind.config.js'), 'utf8');
  const css = readFileSync(resolve(SRC, 'index.css'), 'utf8');

  it.each(STATUSES)('%s: bg und bg-medium zeigen auf die Compass-Variablen', (s) => {
    expect(tailwind).toContain(`bg: 'rgb(var(--color-bg-${s}-light) / <alpha-value>)'`);
    expect(tailwind).toContain(`'bg-medium': 'rgb(var(--color-bg-${s}-medium) / <alpha-value>)'`);
  });

  it.each(STATUSES.flatMap((s) => [`--color-bg-${s}-light`, `--color-bg-${s}-medium`]))(
    '%s ist fuer Hell und Dunkel definiert',
    (name) => {
      const dark = css.indexOf('\n  .dark {');
      expect(dark).toBeGreaterThan(0);
      const defs = [...css.matchAll(new RegExp(`${name}:\\s*\\d+ \\d+ \\d+;`, 'g'))].map((m) => m.index ?? 0);
      expect(defs.filter((i) => i < dark)).toHaveLength(1);
      expect(defs.filter((i) => i > dark)).toHaveLength(1);
    },
  );

  it('neben bg-{status}-bg steht kein eigenes dark:bg-Rezept', () => {
    const SURFACE = /(?<![\w:-])!?bg-(success|warning|error|info)-bg(-medium)?(?![\w-])/;
    const offenders: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const rel = relative(SRC, file).replace(/\\/g, '/');
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (SURFACE.test(line) && /dark:!?bg-/.test(line)) offenders.push(`${rel}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});

describe('Badge-Familie: Flaeche, Kontur, normaler Text', () => {
  const css = readFileSync(resolve(SRC, 'index.css'), 'utf8');
  const tailwind = readFileSync(resolve(UI, 'tailwind.config.js'), 'utf8');
  const badge = readFileSync(resolve(SRC, 'components/ui/Badge.tsx'), 'utf8');
  const tag = readFileSync(resolve(SRC, 'components/ui/Tag.tsx'), 'utf8');

  it.each(STATUSES)('%s: Kontur- und Icon-Token sind gebaut', (s) => {
    expect(css).toMatch(new RegExp(`--color-border-${s}:\\s*\\d+ \\d+ \\d+;`));
    expect(tailwind).toContain(`${s}: 'rgb(var(--color-border-${s}) / <alpha-value>)'`);
    expect(tailwind).toContain(`${s}: 'rgb(var(--color-icon-${s}) / <alpha-value>)'`);
    const dark = css.indexOf('\n  .dark {');
    const defs = [...css.matchAll(new RegExp(`--color-icon-${s}:\\s*\\d+ \\d+ \\d+;`, 'g'))].map((m) => m.index ?? 0);
    expect(defs.filter((i) => i < dark)).toHaveLength(1);
    expect(defs.filter((i) => i > dark)).toHaveLength(1);
  });

  it.each(STATUSES)('%s: Badge soft und Tag tragen Flaeche, Kontur und text-fg', (s) => {
    const recipe = `bg-${s}-bg text-fg ring-1 ring-inset ring-stroke-${s}`;
    expect(badge).toContain(`soft: '${recipe}'`);
    expect(badge).toContain(`outline: 'border border-stroke-${s} text-fg'`);
    expect(tag).toContain(`${s}: '${recipe}'`);
  });

  it('Badge und Tag greifen fuer Statusfarben nicht in die Tailwind-Palette', () => {
    for (const src of [badge, tag]) expect(src).not.toMatch(/(?:emerald|amber|red|sky)-\d/);
  });
});
