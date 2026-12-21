import type { ReactNode } from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { SessionRowData } from '../../api/sessions';
import type { SearchLaw, SearchResult } from '../../api/search';
import { SessionsPage } from './SessionsPage';

// Erster Titel der Design-Fixture, die bis 2026-09-22 auf der Risk Map stand.
// Die Fixture ist geloescht; der Titel bleibt als Anker, dass sie nicht zurueckkehrt.
const FORMER_FIXTURE_TITLE = 'OSS quarterly return';

// ─── Sitzungsseite · PDF-Export ──────────────────────────────────────────────
// Bis 2026-09-22 exportierte jede Kachel dieselbe PDF: die acht erfundenen
// Pflichten der Design-Fixture, "3 Verified Providers ready", und als Kopfzeile
// das Profil des letzten Wizard-Laufs. Diese Tests halten fest, dass die PDF
// einer Sitzung aus der Engine-Antwort fuer GENAU diese Sitzung entsteht — und
// dass es ohne Engine-Antwort keine PDF gibt, statt einer erfundenen.

// vi.mock wird ueber die Imports gehoben — was die Fabriken brauchen, muss mit.
const { runSearch, generateRiskMapPdf, session } = vi.hoisted(() => ({
  runSearch: vi.fn(),
  generateRiskMapPdf: vi.fn(),
  session: (id: string, country: string, categories: string[]): SessionRowData => ({
    id, country, markets: [country], categories, label: `Sitzung ${id}`,
    answers: null, status: 'active', risk_summary: { level: 'medium' },
    created_at: '2026-09-01T00:00:00Z', updated_at: new Date().toISOString(),
  }),
}));

vi.mock('../../api/sessions', () => ({
  fetchSessions: vi.fn().mockResolvedValue([
    session('a', 'DE', ['tax-vat']),
    session('b', 'AT', ['data-privacy']),
  ]),
  patchSession: vi.fn(),
}));
vi.mock('../../api/dashboard', () => ({
  fetchDashboard: vi.fn().mockResolvedValue({ sessions: { items: [] }, obligations: { open: 0 } }),
}));
// Nur die Suche ist gemockt; `lawsOf` bleibt echt — es entscheidet, ob eine
// Antwort Pflichten traegt oder ein Engine-Ausfall ist.
vi.mock('../../api/search', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/search')>()),
  runSearch: (...a: unknown[]) => runSearch(...a),
}));
// Der Arbeitsstand der Sitzung: eine Abweichung, alles andere ist 'open'.
vi.mock('../../api/obligations', () => ({
  fetchObligationStatus: vi.fn().mockResolvedValue({ 'gdpr-ropa': { obligation_id: 'gdpr-ropa', status: 'done' } }),
}));
vi.mock('../../lib/riskMapPdf', () => ({ generateRiskMapPdf: (...a: unknown[]) => generateRiskMapPdf(...a) }));
vi.mock('../../components/user/UserShell', () => ({ UserShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
// t() gibt den Schluessel zurueck (oder den defaultValue): geprueft wird, WELCHE
// Copy erscheint, nicht ihr Wortlaut — der liegt bei `npm run copy:check`.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      typeof opts?.defaultValue === 'string' ? (opts.defaultValue as string) : key,
    i18n: { resolvedLanguage: 'en', language: 'en' },
  }),
  Trans: ({ i18nKey }: { i18nKey: string }) => <>{i18nKey}</>,
}));

const law = (over: Partial<SearchLaw>): SearchLaw => ({
  id: 'x', title: 'X', description: '', severity: 'high', markets: ['AT'],
  source: 'DSGVO Art. 30', due: 'Ongoing', state: 'confirmed', ...over,
});
const result = (laws: SearchLaw[]): SearchResult => ({ overview_summary: '', providers: [], laws });

/** Oeffnet das ···-Menue der n-ten Kachel und waehlt "PDF exportieren". */
async function exportTile(n: number) {
  const menus = await screen.findAllByRole('button', { name: 'riskMaps.moreActions' });
  fireEvent.click(menus[n]);
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'riskMaps.exportPdf' }));
}

const renderPage = () => render(<MemoryRouter><SessionsPage /></MemoryRouter>);

describe('SessionsPage · PDF-Export', () => {
  beforeEach(() => {
    runSearch.mockReset();
    generateRiskMapPdf.mockReset();
  });

  it('exportiert die Risk Map der angeklickten Sitzung aus der Engine-Antwort', async () => {
    runSearch.mockResolvedValue(result([law({ id: 'gdpr-ropa', title: 'Records of processing activities' })]));
    renderPage();
    // Die Reihenfolge der Kacheln ist die der Seite (zuletzt aktualisiert zuerst);
    // welche es ist, sagt der Aufruf an die Engine.
    await exportTile(0);

    await waitFor(() => expect(generateRiskMapPdf).toHaveBeenCalledTimes(1));
    const query = runSearch.mock.calls[0][0] as { country: string; markets: string[]; categories: string[] };
    const pdf = generateRiskMapPdf.mock.calls[0][0] as {
      profile: { country: string; categories: string[] };
      sections: { title: string; rows: { title: string; stateLabel: string; statusLabel?: string }[] }[];
      obligations?: unknown;
      statusHeading?: string;
      stats: { value: string }[];
    };

    // Kopfzeile und Abfrage gehoeren zu DERSELBEN Sitzung — und die Abfrage
    // ist die der geoeffneten Sitzung, mit ihren Maerkten.
    expect(pdf.profile.country).toBe(query.country);
    expect(pdf.profile.categories).toEqual(query.categories);
    expect(query.markets).toEqual([query.country]);
    // Inhalt: die Engine, nicht die Fixture — in den Abschnitten der Risk Map,
    // nicht mehr als flache Liste (Beta-Feedback EPR A4).
    expect(pdf.obligations).toBeUndefined();
    expect(pdf.sections.map((sec) => sec.title)).toEqual(['sections.current.title']);
    const titles = pdf.sections.flatMap((sec) => sec.rows.map((o) => o.title));
    expect(titles).toEqual(['Records of processing activities']);
    expect(titles).not.toContain(FORMER_FIXTURE_TITLE);
    expect(pdf.stats[0].value).toBe('1');
  });

  it('ordnet wie die Risk Map: offene Relevanz im letzten Abschnitt, Arbeitsstand je Zeile', async () => {
    runSearch.mockResolvedValue(result([
      law({ id: 'weee', title: 'WEEE registration', state: 'open', severity: 'critical' }),
      law({ id: 'gdpr-ropa', title: 'Records of processing activities' }),
      law({ id: 'uk-vat', title: 'VAT registration', phase: 'planned' }),
    ]));
    renderPage();
    await exportTile(0);

    await waitFor(() => expect(generateRiskMapPdf).toHaveBeenCalledTimes(1));
    const pdf = generateRiskMapPdf.mock.calls[0][0] as {
      sections: { title: string; rows: { title: string; unclearLabel?: string; statusLabel?: string }[] }[];
      statusHeading?: string;
      stats: { value: string }[];
    };
    expect(pdf.sections.map((sec) => sec.title)).toEqual(['sections.current.title', 'sections.planned.title', 'sections.open.title']);
    // Offen, ob die Pflicht greift: keine Warnstufe, auch wenn die Engine "critical" fuehrt.
    expect(pdf.sections[2].rows[0].unclearLabel).toBe('priorityUnclear');
    // Der gespeicherte Arbeitsstand der Sitzung, sonst "open".
    expect(pdf.statusHeading).toBe('snapshot.col.status');
    expect(pdf.sections[0].rows[0].statusLabel).toBe('snapshot.task.done');
    expect(pdf.sections[1].rows[0].statusLabel).toBe('snapshot.task.open');
    // Gesamtzahl und offene Fragen wie in der angemeldeten Ansicht.
    expect(pdf.stats.map((x) => x.value)).toEqual(['3', '0', '1']);
  });

  it('fragt fuer jede Kachel mit deren eigenem Land und Bereich', async () => {
    runSearch.mockResolvedValue(result([law({})]));
    renderPage();
    await exportTile(0);
    await waitFor(() => expect(generateRiskMapPdf).toHaveBeenCalledTimes(1));
    await exportTile(1);
    await waitFor(() => expect(generateRiskMapPdf).toHaveBeenCalledTimes(2));

    const laender = runSearch.mock.calls.map((c) => (c[0] as { country: string }).country).sort();
    expect(laender).toEqual(['AT', 'DE']);
  });

  it('erzeugt ohne Engine-Antwort keine PDF und sagt es', async () => {
    runSearch.mockRejectedValue(new Error('offline'));
    renderPage();
    await exportTile(0);

    expect(await screen.findByText('common:states.riskMapFailed.heading')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'common:states.actions.tryAgain' })).toBeInTheDocument();
    expect(generateRiskMapPdf).not.toHaveBeenCalled();
  });

  // Leere `laws` nach einem Engine-Ausfall sind kein "nichts gefunden".
  it('meldet einen Engine-Ausfall als gescheitert, nicht als "keine Pflichten"', async () => {
    runSearch.mockResolvedValue({ ...result([]), laws_status: 'failed', correlationId: 'ref-engine-7c1d' });
    renderPage();
    await exportTile(0);

    expect(await screen.findByText('common:states.riskMapFailed.heading')).toBeInTheDocument();
    expect(screen.queryByText('common:states.noRequirements.heading')).not.toBeInTheDocument();
    expect(generateRiskMapPdf).not.toHaveBeenCalled();
  });

  it('erzeugt ohne gefundene Pflicht keine leere PDF, sondern sagt, was das heisst', async () => {
    runSearch.mockResolvedValue(result([]));
    renderPage();
    await exportTile(0);

    expect(await screen.findByText('common:states.noRequirements.heading')).toBeInTheDocument();
    expect(screen.getByText('common:states.noRequirements.message')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'common:states.actions.reviewMyAnswers' })).toBeInTheDocument();
    expect(generateRiskMapPdf).not.toHaveBeenCalled();
  });
});

// Befund der Fachpruefung (14.12.2026): Die Kachel zeigte nur das Heimatland
// und eine andere Zahl als die geoeffnete Risk Map.
describe('SessionsPage · Maerkte und Zahl wie im Detail', () => {
  it('kennzeichnet einen geplanten Markt wie die Detailansicht (Befund 15.12.2026)', async () => {
    const { fetchDashboard } = await import('../../api/dashboard');
    (fetchDashboard as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      sessions: { items: [{ id: 'a', markets: ['DE', 'UK'], market_phase: { DE: 'planned', UK: 'current' }, open: 27, total: 27, severity: 'high' }] },
      obligations: { open: 27 },
    });
    renderPage();
    expect(await screen.findByText(/DE \(.*plannedTag.*\) · UK/)).toBeTruthy();
  });

  it('zeigt die ausgewerteten Laender und die Zahl aus dem Dashboard, nicht nur das Heimatland', async () => {
    const { fetchDashboard } = await import('../../api/dashboard');
    (fetchDashboard as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      sessions: { items: [{ id: 'a', markets: ['DE', 'UK'], open: 18, total: 18, severity: 'high' }] },
      obligations: { open: 18 },
    });
    renderPage();
    expect(await screen.findByText('DE · UK')).toBeTruthy();
    // Die zweite Sitzung hat keinen Dashboard-Eintrag: ihr gespeichertes Land bleibt.
    expect(screen.getByText('AT')).toBeTruthy();
  });
});
