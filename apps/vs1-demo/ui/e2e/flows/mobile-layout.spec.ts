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
