import { test, expect, demoLogin, blockForeignHosts, resetMock, type DemoRole } from './_demo';

// ─── Arbeitsbereiche auf dem Telefon ─────────────────────────────────────────
// In den eingeloggten Bereichen scrollt nicht das Dokument, sondern das `main`
// der Shell. Ein Ueberlauf dort ist auf Dokumentebene unsichtbar (0 px), und
// genau so ist die Termine-Seite dem ersten Durchgang entgangen: 213 px
// seitlich, weil das Karten-Grid unter sm keine Spaltenangabe hatte und die
// eine Spalte auf die breiteste Karte wuchs (UI-Check 2026-11-29).
//
// Dieselbe Ursache hatten die Admin-Pruefung (136 px) und die Sitzungen auf
// Spanisch (4 px); bei den Benachrichtigungen des Anbieters schob ein Knopf mit
// `shrink-0` neben der Ueberschrift (175 px). Den Quelltext haelt
// src/lib/gridColumns.guard.test.ts, die gerenderte Seite haelt dieser Test.
//
// Ohne `isMobile` — siehe navigation.smoke.spec.ts, „Layout · Telefonbreite".

test.use({ viewport: { width: 360, height: 800 } });

// Nachgemessen am Stand davor: alle rot bis auf die Termine, die schon mit
// PR 493 behoben waren und hier als Waechter stehen.
const PAGES: Array<{ role: DemoRole; path: string; was: string }> = [
  { role: 'user', path: '/de/dashboard/termine', was: '213 px' },
  { role: 'user', path: '/es/dashboard/sessions', was: '4 px' },
  { role: 'user', path: '/de/dashboard/notifications', was: '3 px' },
  { role: 'partner', path: '/de/provider-dashboard/notifications', was: '175 px' },
  { role: 'admin', path: '/en/admin/providers/dahlmann-cpa', was: '136 px' },
];

for (const { role, path, was } of PAGES) {
  test(`${path}: weder Dokument noch Arbeitsbereich laufen bei 360 px seitlich ueber (vorher: ${was})`, async ({ page, context }) => {
    await blockForeignHosts(page);
    await resetMock(page);
    await demoLogin(context, role);
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Erst wenn die Daten da sind, steht die Breite fest.
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      const main = document.querySelector('main');
      return { doc: doc.scrollWidth - doc.clientWidth, main: main ? main.scrollWidth - main.clientWidth : 0 };
    });
    expect(overflow.doc, 'Dokument').toBeLessThanOrEqual(0);
    expect(overflow.main, 'main der Shell').toBeLessThanOrEqual(0);
  });
}

test('Abrechnung: der Jahresbetrag steht ganz in seiner Kachel', async ({ page, context }) => {
  // Kein Ueberlauf, sondern ein Schnitt: in zwei Spalten war „$2,318.10"
  // breiter als die Kachel, und die Kachel schnitt ab.
  await blockForeignHosts(page);
  await resetMock(page);
  await demoLogin(context, 'partner');
  // Die Kachel summiert das laufende Jahr, die Rechnungen des Mocks liegen in
  // 2026. Ohne feste Uhr zeigt sie ab dem 1.1.2027 „$0.00" und der Test findet
  // den Betrag nicht mehr (so gesehen in der CI am 2027-01-01).
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'));
  await page.goto('/en/provider-dashboard/billing', { waitUntil: 'domcontentloaded' });
  const betrag = page.getByText('$2,318.10').first();
  await expect(betrag).toBeVisible();
  const { text, karte } = await betrag.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    // die naechste Flaeche mit eigenem Rand ist die Kachel
    let card: Element | null = el;
    while (card && getComputedStyle(card).borderTopWidth === '0px') card = card.parentElement;
    return { text: range.getBoundingClientRect().right, karte: (card ?? el).getBoundingClientRect().right };
  });
  expect(text).toBeLessThanOrEqual(karte);
});

// ─── Telefon-Zeilen (Canvas-Wahl B und A, 2026-12-05) ────────────────────────
// Bis dahin lief die Anfragen-Zeile auf dem Telefon als Desktop-Zeile: Titel
// mit „…" gekuerzt, Frist und Knopf in eine Zeile gedraengt, Ziele 32 und
// 40 px. Die Benachrichtigung schnitt Titel und Beschreibung ab. Beides folgt
// jetzt dem Compass-Aufbau Layout=Mobile.

test('Anfragen bei 360 px: Titel ungekuerzt, Frist laeuft nicht in die Pille, Ziele 44 px', async ({ page, context }) => {
  await blockForeignHosts(page);
  await resetMock(page);
  await demoLogin(context, 'user');
  await page.goto('/de/dashboard/termine?tab=anfragen', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-slot="request-card"]').first()).toBeVisible();
  const zeilen = await page.locator('[data-slot="request-card"]').evaluateAll((cards) => cards.map((card) => {
    const rect = (sel: string) => card.querySelector(sel)?.getBoundingClientRect() ?? null;
    const titel = card.querySelector('[data-slot="title"]') as HTMLElement;
    const pille = rect('[data-slot="status"]');
    const frist = rect('[data-slot="sla"]');
    const ueberlappt = !!pille && !!frist
      && pille.left < frist.right && frist.left < pille.right
      && pille.top < frist.bottom && frist.top < pille.bottom;
    return {
      titel: titel.textContent,
      gekuerzt: titel.scrollWidth > titel.clientWidth,
      ueberlappt,
      ziele: [...card.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().height)),
    };
  }));
  expect(zeilen.length).toBeGreaterThan(0);
  for (const z of zeilen) {
    expect(z.gekuerzt, `Titel gekuerzt: ${z.titel}`).toBe(false);
    expect(z.ueberlappt, `Frist in der Pille: ${z.titel}`).toBe(false);
    expect(z.ziele.length, `Knopf und Menue: ${z.titel}`).toBe(2);
    for (const h of z.ziele) expect(h, `Zielhoehe: ${z.titel}`).toBeGreaterThanOrEqual(44);
  }
});

test('Benachrichtigungen bei 360 px: nichts abgeschnitten, Art und Zeit als Fusszeile', async ({ page, context }) => {
  await blockForeignHosts(page);
  await resetMock(page);
  await demoLogin(context, 'user');
  await page.goto('/de/dashboard/notifications', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-slot="entity-card"]').first()).toBeVisible();
  const karten = await page.locator('[data-slot="entity-card"]').evaluateAll((cards) => cards.map((card) => {
    const el = (slot: string) => card.querySelector(`[data-slot="${slot}"]`) as HTMLElement | null;
    const gekuerzt = (e: HTMLElement | null) => !!e && e.scrollWidth > e.clientWidth;
    const fuss = el('footer');
    return {
      titel: el('title')?.textContent,
      gekuerzt: gekuerzt(el('title')) || gekuerzt(el('meta')),
      fuss: fuss && fuss.getBoundingClientRect().height > 0 ? fuss.textContent : null,
    };
  }));
  expect(karten.length).toBeGreaterThan(0);
  for (const k of karten) {
    expect(k.gekuerzt, `abgeschnitten: ${k.titel}`).toBe(false);
    expect(k.fuss, `Fusszeile fehlt: ${k.titel}`).toMatch(/^(Anfragen|Termine|Fristen) · /);
  }
});

test('Termine bei 360 px: im Arbeitsbereich wird kein Text mit „…" gekuerzt', async ({ page, context }) => {
  // Bis 2026-12-05 standen dort „Studio Bianchi …", „LUCID Registrierun…" und
  // eine Zeitzeile, deren Uhrzeit hinter dem „…" verschwand.
  await blockForeignHosts(page);
  await resetMock(page);
  await demoLogin(context, 'user');
  await page.goto('/de/dashboard/termine', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const reiter of ['upcoming', 'past'] as const) {
    if (reiter === 'past') await page.getByRole('tab').nth(1).click();
    const gekuerzt = await page.locator('main').evaluate((main) =>
      [...main.querySelectorAll<HTMLElement>('*')]
        .filter((el) => getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth)
        .map((el) => el.textContent?.slice(0, 60)));
    expect(gekuerzt, `Reiter ${reiter}`).toEqual([]);
  }
});
