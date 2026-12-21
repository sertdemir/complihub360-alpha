import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGE_TITLE, PAGE_SUB, START_TITLE, SECTION_TITLE, WORKSPACE_WIDTH } from '../components/ui/PageHeader';

// ─── Ein Seitenkopf für die drei Arbeitsbereiche ──────────────────────────────
// Bis 06.12.2026 gab es sieben Seitenköpfe: Young Serif 30, 32 und 38 px,
// Inclusive Sans 22, 24 und 30 px, dazu drei Unterzeilen und drei
// Inhaltsbreiten (1104, 1140, 1180 px). Gewählt wurde im Canvas die Variante
// 1A — zwei Stufen: die Begrüßung der Startseite in Sans 24, jeder andere
// Seitentitel in Young Serif 32. Beide stehen in components/ui/PageHeader.tsx.
//
// Der Test hält: Kein Seitentitel der Arbeitsbereiche setzt seine Schrift von
// Hand, und die Inhaltsbreite ist 1140 px.

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, '..');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return tsxFiles(p);
    return /\.tsx$/.test(name) && !/\.(stories|test|figma)\.tsx$/.test(name) ? [p] : [];
  });
}

// Seiten ohne Hülle: Sie stehen auf einer eigenen Karte in der Bildmitte und
// haben keinen Seitenkopf. Der Titel dort ist ein Kartentitel.
const OHNE_HUELLE = new Set([
  'pages/provider/ConfirmEmailPage.tsx',
  'pages/provider/ProviderMagicActionPage.tsx',
]);
// Die Buchungsbestätigung ist ein Zustand, keine Seite mit Kopf: Ihre
// Überschrift (Display 38 px) und ihre Breite (1104 px) gehören zur
// Bestätigungsfläche in components/user/SharingReview.tsx.
const EIGENE_BREITE = new Set(['pages/user/BookingConfirmedPage.tsx']);

const FILES = [
  ...tsxFiles(join(SRC, 'pages/user')),
  ...tsxFiles(join(SRC, 'pages/provider')),
  ...tsxFiles(join(SRC, 'pages/admin')),
  join(SRC, 'components/user/SessionSnapshot.tsx'),
].map((abs) => ({ abs, rel: relative(SRC, abs).split('\\').join('/') }));

// Abschnittstitel stehen auch in geteilten Komponenten und auf dem
// Anbieterprofil, das Nutzer aus dem Arbeitsbereich heraus öffnen.
const ABSCHNITT_FILES = [
  ...FILES.map((f) => f.abs),
  ...tsxFiles(join(SRC, 'components/user')),
  ...tsxFiles(join(SRC, 'components/provider')),
  ...tsxFiles(join(SRC, 'components/admin')),
  ...tsxFiles(join(SRC, 'components/results')),
  join(SRC, 'components/ui/SectionHead.tsx'),
  join(SRC, 'pages/ProviderDetailPage.tsx'),
].map((abs) => ({ abs, rel: relative(SRC, abs).split('\\').join('/') }));

describe('Seitenkopf der Arbeitsbereiche', () => {
  it('jeder h1 nimmt PAGE_TITLE oder START_TITLE', () => {
    const fund: string[] = [];
    for (const { abs, rel } of FILES) {
      if (OHNE_HUELLE.has(rel)) continue;
      readFileSync(abs, 'utf8').split('\n').forEach((zeile, i) => {
        if (!/<h1[\s>]/.test(zeile)) return;
        if (!/\b(PAGE_TITLE|START_TITLE)\b/.test(zeile)) fund.push(`${rel}:${i + 1}`);
      });
    }
    expect(fund, 'Seitentitel mit eigener Schrift. PAGE_TITLE, START_TITLE oder <PageHeader> aus components/ui/PageHeader nehmen.').toEqual([]);
  });

  it('die Inhaltsbreite ist 1140 px', () => {
    const fund: string[] = [];
    for (const { abs, rel } of FILES) {
      if (EIGENE_BREITE.has(rel)) continue;
      readFileSync(abs, 'utf8').split('\n').forEach((zeile, i) => {
        for (const m of zeile.matchAll(/max-w-\[(\d+)px\]/g)) {
          const px = Number(m[1]);
          // Nur Seitenbreiten: Karten, Drawer und Textspalten liegen darunter.
          if (px >= 1000 && px !== 1140) fund.push(`${rel}:${i + 1} (${px}px)`);
        }
      });
    }
    expect(fund, 'Abweichende Inhaltsbreite. 1140 px ist die Breite der Arbeitsbereiche.').toEqual([]);
    expect(WORKSPACE_WIDTH).toContain('max-w-[1140px]');
  });

  it('Young Serif steht nur am Seitentitel und erst ab 32 px', () => {
    const titel = PAGE_TITLE.split(/\s+/);
    expect(titel).toContain('font-title');
    expect(titel).toContain('sm:text-[32px]');
    // Unter sm 28 px: "Benachrichtigungen" läuft bei 360 px sonst über.
    expect(titel).toContain('text-[28px]');
    // Die Begrüßung ist Sans 24 in Gewicht 600 (Compass heading/h2), die
    // Unterzeile Sans 14. Titel unter 32 px sind nie fett (Typo-Konzept 7).
    expect(START_TITLE.split(/\s+/)).toEqual(expect.arrayContaining(['font-copy', 'text-[24px]', 'font-semibold']));
    expect(START_TITLE).not.toContain('font-bold');
    expect(START_TITLE).not.toContain('font-title');
    expect(PAGE_SUB.split(/\s+/)).toEqual(expect.arrayContaining(['font-copy', 'text-[14px]', 'text-fg-secondary']));
  });

  // Bis 06.12.2026 stand der Abschnittstitel als Literal an elf Stellen:
  // 15 px fett. Compass kennt dafür heading/h5 — Inclusive Sans 16 px, 600.
  it('Abschnittstitel kommen aus SECTION_TITLE: Sans 16, Gewicht 600', () => {
    expect(SECTION_TITLE.split(/\s+/)).toEqual(expect.arrayContaining(['font-copy', 'text-h5', 'font-semibold', 'text-fg']));
    expect(SECTION_TITLE).not.toContain('font-bold');
    const fund: string[] = [];
    for (const { abs, rel } of ABSCHNITT_FILES) {
      readFileSync(abs, 'utf8').split('\n').forEach((zeile, i) => {
        if (/<h[23]\b/.test(zeile) && /text-body-md font-bold/.test(zeile)) fund.push(`${rel}:${i + 1}`);
      });
    }
    expect(fund, 'Abschnittstitel von Hand gesetzt. SECTION_TITLE aus components/ui/PageHeader nehmen.').toEqual([]);
  });

  // Typo-Konzept 7 (29.11.2026) gilt fuer die ganze Oberflaeche, nicht nur fuer
  // die Arbeitsbereiche: Titel unter 32 px stehen in Gewicht 600. Bis 21.12.2026
  // standen 77 Ueberschriften (Leerzustaende, Drawer, Wizard, Anmeldung,
  // Marketing) noch in 700 oder 800. Ausgenommen sind Overlines in
  // Versalien: Sie sind Beschriftungen, keine Titel.
  it('keine Ueberschrift ist fett: Titel stehen in Gewicht 600', () => {
    const fund: string[] = [];
    for (const abs of tsxFiles(SRC)) {
      const rel = relative(SRC, abs).split('\\').join('/');
      readFileSync(abs, 'utf8').split('\n').forEach((zeile, i) => {
        if (!/<h[1-6]\b/.test(zeile) || /\buppercase\b/.test(zeile)) return;
        if (/\bfont-(bold|extrabold|black)\b/.test(zeile)) fund.push(`${rel}:${i + 1}`);
      });
      // <Typography variant="h2|h3" weight="bold">, auch ueber mehrere Zeilen.
      const text = readFileSync(abs, 'utf8');
      for (const m of text.matchAll(/<Typography\b[^>]*>/g)) {
        if (/variant="h[23]"/.test(m[0]) && /weight="bold"/.test(m[0])) {
          fund.push(`${rel}:${text.slice(0, m.index).split('\n').length}`);
        }
      }
    }
    expect(fund, 'Ueberschrift in Gewicht 700 oder mehr. font-semibold nehmen (Typo-Konzept 7).').toEqual([]);
  });
});
