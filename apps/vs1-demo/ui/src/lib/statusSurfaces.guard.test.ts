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
//
// Dritter Schritt (06.12.2026, „restliche Statusrezepte“): Neben den Tailwind-
// Paaren gab es eine zweite Familie eigener Statusflaechen aus der Zwischenskala
// (bg-error-500/10, bg-warning-50 … dark:bg-warning-950/30) und rund 90 Stellen
// mit getoentem Text als hell/dunkel-Paar. Jetzt gilt eine Regel in drei Teilen:
//  5. Statusflaeche = bg-{status}-bg + Kontur stroke-{status} + text-fg,
//  6. Statustext auf neutralem Grund = text-fg-{status} (color/text/{status}),
//  7. Punkt, Balken, Icon = icon-{status} (color/icon/{status}).
// Was noch ein eigenes Paar traegt, steht namentlich in WARTET, mit Grund und
// Obergrenze: die Liste darf nur schrumpfen.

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

describe('Statusrezepte: Tokens statt eigener Paare', () => {
  const css = readFileSync(resolve(SRC, 'index.css'), 'utf8');
  const tailwind = readFileSync(resolve(UI, 'tailwind.config.js'), 'utf8');

  it.each(STATUSES)('%s: Text-Token ist fuer Hell und Dunkel gebaut', (s) => {
    expect(tailwind).toContain(`${s}: 'rgb(var(--color-text-${s}) / <alpha-value>)'`);
    const dark = css.indexOf('\n  .dark {');
    const defs = [...css.matchAll(new RegExp(`--color-text-${s}:\\s*\\d+ \\d+ \\d+;`, 'g'))].map((m) => m.index ?? 0);
    expect(defs.filter((i) => i < dark)).toHaveLength(1);
    expect(defs.filter((i) => i > dark)).toHaveLength(1);
  });

  // Eigene hell/dunkel-Paare fuer Statusfarben: Tailwind-Palette oder Zwischenskala.
  const PAAR = /dark:[\w!:-]*(?:bg|text|border|ring)-(?:emerald|amber|red|sky|green|rose|yellow|orange|success|warning|error|info)-\d/;

  // Datei → [Obergrenze der Zeilen, Grund]. Entscheidung des Nutzers steht aus:
  // color/icon/success und color/icon/warning liegen hell bei 2,54 und 2,15:1
  // auf Weiss (verlangt 3:1), color/text/info dunkel bei 4,42:1 auf der Karte
  // (verlangt 4,5:1). Bis die Compass-Werte stehen, bleiben diese Stellen.
  const WARTET: Record<string, [number, string]> = {
    'components/ui/Banner.tsx': [28, 'Icons und Aktionen (accent, action) sowie strong und solid'],
    'components/ui/Icon.tsx': [4, 'Icon-Toene: success und warning unter 3:1 mit dem Token'],
    'components/ui/NavMenu.tsx': [1, 'danger-Eintrag: gerechnetes Rezept vom 22.09.2026, eigene Messung im Kommentar'],
    'components/ui/KPICircleCard.tsx': [1, 'info als Text: Token dunkel 4,42:1'],
    'pages/admin/AdminProviderReviewPage.tsx': [2, 'info als Text, Warn-Icon'],
    'pages/user/AnfragenTab.tsx': [1, 'Warn-Icon an der Frist'],
    'pages/ProviderDetailPage.tsx': [1, 'Erfolgs-Icon im Freigabe-Hinweis'],
    'pages/auth/ResetPasswordPage.tsx': [1, 'Erfolgs-Icon nach dem Versand'],
  };

  it('kein eigenes dark:-Paar fuer Statusfarben ausserhalb der Liste WARTET', () => {
    const counts: Record<string, number> = {};
    for (const file of tsxFiles(SRC)) {
      const rel = relative(SRC, file).replace(/\\/g, '/');
      const n = readFileSync(file, 'utf8').split('\n').filter((line) => PAAR.test(line)).length;
      if (n) counts[rel] = n;
    }
    const neu = Object.keys(counts).filter((f) => !(f in WARTET));
    expect(neu).toEqual([]);
    const gewachsen = Object.entries(counts).filter(([f, n]) => n > WARTET[f][0]).map(([f, n]) => `${f}: ${n} > ${WARTET[f][0]}`);
    expect(gewachsen).toEqual([]);
    // Wer hier steht und nichts mehr traegt, faellt auf: Eintrag streichen.
    const erledigt = Object.keys(WARTET).filter((f) => !(f in counts));
    expect(erledigt).toEqual([]);
  });

  it('keine Statusflaeche aus der Zwischenskala oder der Tailwind-Palette', () => {
    // ProTipCard ist eine unbenutzte Alt-Komponente ohne Dark Mode; Banner
    // `strong` und `solid` sowie der danger-Eintrag im NavMenu stehen in WARTET.
    const ALT = new Set(['components/ui/ProTipCard.tsx', 'components/ui/Banner.tsx', 'components/ui/NavMenu.tsx']);
    const FLAECHE = /(?<![\w-])bg-(?:success|warning|error|info|emerald|amber|red|sky)-(?:50|100|200)(?![\w/])|(?<![\w-])bg-(?:success|warning|error|info|emerald|amber|red|sky)-\d+\/(?:\d+|\[)/;
    const offenders: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const rel = relative(SRC, file).replace(/\\/g, '/');
      if (ALT.has(rel)) continue;
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (FLAECHE.test(line)) offenders.push(`${rel}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('auf einer Statusflaeche steht kein getoenter Text', () => {
    const SURFACE = /(?<![\w:-])!?bg-(success|warning|error|info)-bg(-medium)?(?![\w-])/;
    const GETOENT = /(?<![\w:-])!?text-(?:fg-)?(?:success|warning|error|info)(?:-\d+)?(?![\w-])/;
    const offenders: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const rel = relative(SRC, file).replace(/\\/g, '/');
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (SURFACE.test(line) && GETOENT.test(line)) offenders.push(`${rel}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('die Kontur einer Statusflaeche kommt aus stroke-{status}', () => {
    const SURFACE = /(?<![\w:-])!?bg-(success|warning|error|info)-bg(-medium)?(?![\w-])/;
    const EIGEN = /(?:border|ring)-(?:success|warning|error|info|emerald|amber|red|sky)-\d/;
    const offenders: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const rel = relative(SRC, file).replace(/\\/g, '/');
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (SURFACE.test(line) && EIGEN.test(line)) offenders.push(`${rel}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
