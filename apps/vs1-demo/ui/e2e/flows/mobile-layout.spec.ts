import { test, expect, demoLogin, blockForeignHosts, resetMock } from './_demo';

// ─── Arbeitsbereich auf dem Telefon ──────────────────────────────────────────
// In den eingeloggten Bereichen scrollt nicht das Dokument, sondern das `main`
// der Shell. Ein Ueberlauf dort ist auf Dokumentebene unsichtbar (0 px), und
// genau so ist die Termine-Seite dem ersten Durchgang entgangen: 213 px
// seitlich, weil das Karten-Grid unter sm keine Spaltenangabe hatte und die
// eine Spalte auf die breiteste Karte wuchs (UI-Check 2026-11-29).
//
// Ohne `isMobile` — siehe navigation.smoke.spec.ts, „Layout · Telefonbreite".

test.use({ viewport: { width: 360, height: 800 } });
test.beforeEach(async ({ page, context }) => { await blockForeignHosts(page); await resetMock(page); await demoLogin(context, 'user'); });

test('Termine: weder das Dokument noch der Arbeitsbereich laufen bei 360 px seitlich ueber', async ({ page }) => {
  await page.goto('/de/dashboard/termine', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // Der Mock liefert Termine in allen drei Lagen: offen, kommend, pausiert.
  await expect(page.getByText('Hat dieser Termin stattgefunden?').first()).toBeVisible();
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const main = document.querySelector('main');
    return { doc: doc.scrollWidth - doc.clientWidth, main: main ? main.scrollWidth - main.clientWidth : 0 };
  });
  expect(overflow.doc, 'Dokument').toBeLessThanOrEqual(0);
  expect(overflow.main, 'main der Shell').toBeLessThanOrEqual(0);
});
