import { expect, test, type Page, type Locator } from '@playwright/test';

// ─── Der Vertrag, den man nicht sehen kann ───────────────────────────────────
// Drei NavMenu-Aufrufstellen, im zusammengesetzten Produktions-Build:
//
//   GlobalNav        Sprachauswahl auf jeder Seite unterhalb der Landingpage
//   MarketingHeader  Sprachauswahl auf der Landingpage selbst
//   AreaSwitcher     der seitliche Wechsler zwischen den acht Bereichsseiten
//
// Geprueft wird, was ein Blick auf die Seite nicht zeigt: dass die Ziele echte
// Links sind, dass Trigger und Panel verdrahtet sind, und dass die Tastatur
// tut, was die Komponente verspricht. Nicht geprueft wird, wie es aussieht —
// dafuer gibt es Storybook, und ein Screenshot-Vergleich hier wuerde bei jeder
// Textaenderung rot.

// Jede Navigation wartet auf `domcontentloaded`, nicht auf `load`. Bis zum
// 23.10.2026 lud die Seite ihre Schriften von fonts.googleapis.com, und `load`
// wartete darauf: in einer Umgebung ohne Zugang dorthin kostete jeder Test
// 12,7 Sekunden statt 0,2. Die Schriften sind seitdem self-hosted; die
// Wartestrategie bleibt, denn ein Smoke-Test prueft Navigation. Die Locators
// warten ohnehin von selbst auf das, was sie brauchen.

/** Reacts useId erzeugt Ids mit Doppelpunkten (":r1:") — als CSS-Id-Selektor ungueltig. */
const byId = (page: Page, id: string) => page.locator(`[id="${id}"]`);

async function openPanel(page: Page, trigger: Locator) {
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const id = await trigger.getAttribute('aria-controls');
  expect(id, 'ein offener Trigger muss auf sein Panel zeigen').toBeTruthy();
  const panel = byId(page, id!);
  await expect(panel).toHaveCount(1);
  return panel;
}

/** Der Fokus sitzt auf einem Anker mit diesem Text — nicht irgendwo. */
async function expectFocusOnLink(page: Page, text: RegExp) {
  const focused = await page.evaluate(() => ({
    tag: document.activeElement?.tagName ?? null,
    text: document.activeElement?.textContent?.trim() ?? '',
  }));
  expect(focused.tag, 'der Fokus muss auf dem Anker liegen, nicht auf dem Trigger').toBe('A');
  expect(focused.text).toMatch(text);
}

// Alles ausser der eigenen Herkunft wird abgewiesen. Seit 23.10.2026 laedt die
// Seite nichts mehr von Dritten (Schriften self-hosted). Die Sperre bleibt als
// Wache: Ein neuer Fremdaufruf faellt hier auf, statt still durchzugehen.
// Geprueft wird Navigation, nicht Typografie.
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (route) => route.abort());
});

const LANGUAGE_SURFACES = [
  { name: 'GlobalNav', path: '/de/compliance', hrefPattern: /^\/(en|de|es|tr)\/compliance$/ },
  { name: 'MarketingHeader', path: '/de', hrefPattern: /^\/(en|de|es|tr)$/ },
];

for (const surface of LANGUAGE_SURFACES) {
  test.describe(`Sprachauswahl · ${surface.name}`, () => {
    // Beide Header hatten bis 2026-08-22 eine eigene Kopie, die sich in fast
    // allem unterschied. Deshalb wird jeder einzeln geprueft, obwohl es
    // inzwischen dieselbe Komponente ist: genau diese Annahme war schon einmal
    // falsch.
    test.beforeEach(async ({ page }) => {
      await page.goto(surface.path, { waitUntil: 'domcontentloaded' });
      await expect(
        page.getByRole('button', { name: /language|sprache|idioma|dil/i }).first(),
      ).toBeVisible();
    });

    const trigger = (page: Page) =>
      page.getByRole('button', { name: /language|sprache|idioma|dil/i }).first();

    test('zeigt vier Locales als echte Links mit aria-current auf dem aktuellen', async ({ page }) => {
      const panel = await openPanel(page, trigger(page));

      const links = panel.locator('a');
      await expect(links).toHaveCount(4);
      for (const href of await links.evaluateAll((a) => a.map((x) => x.getAttribute('href')))) {
        expect(href).toMatch(surface.hrefPattern);
      }
      await expect(panel.locator('a[aria-current="page"]')).toHaveCount(1);
    });

    test('kuendigt kein Menue-Widget an', async ({ page }) => {
      await openPanel(page, trigger(page));
      await expect(page.locator('[role="menu"]')).toHaveCount(0);
      await expect(page.getByRole('menuitem')).toHaveCount(0);
    });

    test('ArrowDown oeffnet und setzt den Fokus auf das erste Ziel', async ({ page }) => {
      // Das ist der Regressionstest fuer #76. Bis dahin oeffnete ArrowDown das
      // Panel und der Fokus blieb auf dem Knopf liegen.
      const t = trigger(page);
      await t.focus();
      await page.keyboard.press('ArrowDown');
      await expect(t).toHaveAttribute('aria-expanded', 'true');
      await expectFocusOnLink(page, /English/i);
    });

    test('ArrowUp oeffnet auf der letzten Zeile, und die Pfeile springen um', async ({ page }) => {
      const t = trigger(page);
      await t.focus();
      await page.keyboard.press('ArrowUp');
      await expectFocusOnLink(page, /Türkçe/i);
      await page.keyboard.press('ArrowDown');
      await expectFocusOnLink(page, /English/i);
      await page.keyboard.press('End');
      await expectFocusOnLink(page, /Türkçe/i);
      await page.keyboard.press('Home');
      await expectFocusOnLink(page, /English/i);
    });

    test('Escape schliesst und gibt den Fokus an den Trigger zurueck', async ({ page }) => {
      const t = trigger(page);
      await openPanel(page, t);
      await page.keyboard.press('Escape');
      await expect(t).toHaveAttribute('aria-expanded', 'false');
      await expect(t).toBeFocused();
    });

    test('Tab faengt den Fokus nicht und schliesst das Panel dahinter', async ({ page }) => {
      // Der Regressionstest fuer #74: der Fokus zog weiter, das Panel blieb
      // offen dahinter stehen.
      const t = trigger(page);
      const panel = await openPanel(page, t);
      const id = (await t.getAttribute('aria-controls'))!;
      await page.keyboard.press('Tab');
      await page.keyboard.press('End');
      await page.keyboard.press('Tab');

      await expect(t).toHaveAttribute('aria-expanded', 'false');
      expect(
        await page.evaluate((panelId) => {
          const el = document.getElementById(panelId);
          return !!el && el.contains(document.activeElement);
        }, id),
        'der Fokus muss das Panel verlassen haben',
      ).toBe(false);
      await expect(panel).toHaveCount(0);
    });
  });
}

test.describe('AreaSwitcher · Bereichsseite', () => {
  test('oeffnet die neun Bereiche als echte Links', async ({ page }) => {
    await page.goto('/de/compliance/data-privacy', { waitUntil: 'domcontentloaded' });

    const trigger = page
      .locator('button[aria-expanded]')
      .filter({ hasText: /Datenschutz|Data|Privacy/i })
      .last();
    const panel = await openPanel(page, trigger);

    const links = panel.locator('a');
    await expect(links).toHaveCount(9);
    for (const href of await links.evaluateAll((a) => a.map((x) => x.getAttribute('href')))) {
      expect(href).toMatch(/^\/de\/compliance\/[a-z-]+$/);
    }
    await expect(panel.locator('a[aria-current="page"]')).toHaveCount(1);
    await expect(page.locator('[role="menu"]')).toHaveCount(0);
    await expect(page.getByRole('menuitem')).toHaveCount(0);
  });
});

test.describe('Layout', () => {
  // Das Sheet spannt sich ueber die volle Breite und der Switcher-Trigger
  // traegt acht deutsche Bereichstitel — beides hat schon einmal ueberlaufen.
  for (const path of ['/de', '/de/compliance', '/de/compliance/data-privacy']) {
    test(`${path} laeuft nicht horizontal ueber`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('header')).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

// ─── Telefonbreite ───────────────────────────────────────────────────────────
// Der Block darueber misst in Desktop-Breite. Am 29.11.2026 lief trotzdem jede
// deutsche Seite auf dem Telefon seitlich ueber: die Footer-Ueberschrift
// „UNTERSTÜTZUNGSBEREICHE" ist ein Wort von 188 px in einer Spalte von 148.
//
// Bewusst OHNE `isMobile`. Mit Geraete-Emulation weitet Chromium den Layout-
// Viewport auf die Inhaltsbreite, und derselbe Ueberlauf misst sich zu 0 — so
// ist er dem ersten UI-Check entgangen. Ein schmales Fenster luegt nicht.
test.describe('Layout · Telefonbreite', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  for (const path of ['/de', '/de/privacy', '/de/wizard']) {
    test(`${path} laeuft bei 360 px nicht horizontal ueber`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading').first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  // Die Rechtsseiten-H1 lief nicht ueber, sie war abgeschnitten — das sieht
  // scrollWidth nicht. Also am Text selbst messen.
  test('/de/privacy zeigt die ganze Ueberschrift', async ({ page }) => {
    await page.goto('/de/privacy', { waitUntil: 'domcontentloaded' });
    const h1 = page.getByRole('heading', { level: 1 });
    await expect(h1).toBeVisible();
    const right = await h1.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().right;
    });
    expect(right).toBeLessThanOrEqual(360);
  });
});

// ─── Wizard-Kopf ─────────────────────────────────────────────────────────────
// Logo, Schrittleiste und „Fortschritt speichern" teilen sich den Kopf des
// Vollbild-Wizards. Bis zum 29.11.2026 stand die Leiste in jeder Breite absolut
// mittig darin: auf dem Telefon lagen alle drei uebereinander, bei 768 px lag
// sie auf dem Logo. Nichts davon laeuft ueber — es ueberdeckt sich nur —, also
// prueft dieser Test die Rechtecke gegeneinander statt die Seitenbreite.
//
// Nachgemessen am alten Stand: 360 und 768 rot, 1024 und 1280 gruen. Ab lg
// steht die Leiste wieder im Kopf, mit 9 px Luft zum Logo bei 1024 — die
// beiden breiten Faelle halten diese Grenze, falls ein Schritt dazukommt.
test.describe('Wizard-Kopf', () => {
  for (const width of [360, 768, 1024, 1280]) {
    test(`bei ${width} px ueberdecken sich Logo, Schrittleiste und Speichern-Link nicht`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/de/wizard', { waitUntil: 'domcontentloaded' });
      const rail = page.getByTestId('wizard-rail');
      await expect(rail).toBeVisible();
      const boxes = await Promise.all([
        page.getByRole('link', { name: 'CompliHub360 — Home' }).boundingBox(),
        page.getByRole('button', { name: /Fortschritt speichern/i }).boundingBox(),
        // Die Leiste selbst ist unter lg so breit wie ihre Zeile; gemessen
        // wird, was man sieht: der erste und der letzte Punkt samt Beschriftung.
        rail.evaluate((el) => {
          const kids = [...el.querySelectorAll('span')].map((k) => k.getBoundingClientRect()).filter((r) => r.width > 1 && r.height > 1);
          const x0 = Math.min(...kids.map((r) => r.left)), x1 = Math.max(...kids.map((r) => r.right));
          const y0 = Math.min(...kids.map((r) => r.top)), y1 = Math.max(...kids.map((r) => r.bottom));
          return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
        }),
      ]);
      const [logo, save, leiste] = boxes;
      expect(logo && save && leiste, 'alle drei muessen im Bild sein').toBeTruthy();
      const overlap = (a: NonNullable<typeof logo>, b: NonNullable<typeof logo>) =>
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      expect(overlap(logo!, save!), 'Logo und Speichern-Link').toBe(false);
      expect(overlap(logo!, leiste), 'Logo und Schrittleiste').toBe(false);
      expect(overlap(save!, leiste), 'Speichern-Link und Schrittleiste').toBe(false);
      // Und sie steht ganz im Bild — vorher lief sie links hinaus.
      expect(leiste.x).toBeGreaterThanOrEqual(0);
      expect(leiste.x + leiste.width).toBeLessThanOrEqual(width);
    });
  }
});

// ─── Seitentitel ─────────────────────────────────────────────────────────────
// Der Titel haengt an der Route (hooks/useSeo.ts). Bis zum 29.11.2026 kannte
// der Hook nur die oeffentlichen Seiten und tat fuer alle anderen nichts: wer
// auf /pricing „Log in" klickte, sass auf der Anmeldeseite unter dem Titel
// „Pricing · CompliHub360", mit /pricing als canonical. Nur beim Wechsel
// INNERHALB der App zu sehen — ein frischer Aufruf zeigte „CompliHub360" —,
// deshalb klickt dieser Test, statt die Seite direkt zu laden.
test.describe('Seitentitel', () => {
  test('wechselt mit der Route und nimmt den Kopf der oeffentlichen Seite nicht mit', async ({ page }) => {
    await page.goto('/en/pricing', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle('Pricing · CompliHub360');
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);

    await page.locator('header').getByText('Log in', { exact: true }).first().click();
    await expect(page).toHaveURL(/\/en\/login/);
    await expect(page).toHaveTitle('Sign in · CompliHub360');
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);
    await expect(page.locator('meta[name="description"]')).toHaveCount(0);
  });

  test('ist uebersetzt', async ({ page }) => {
    await page.goto('/de/login', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle('Anmelden · CompliHub360');
    await page.goto('/tr/wizard', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle('Değerlendirme · CompliHub360');
  });
});

