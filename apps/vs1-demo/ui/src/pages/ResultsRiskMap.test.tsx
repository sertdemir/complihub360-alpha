import type { ReactNode } from 'react';
import { act, render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AnonProvider, SearchLaw } from '../api/search';
import { ApiError } from '../api/client';
// Imported statically on purpose. Pulling the page in with await import()
// inside the test body charged the whole cold module graph (page + jspdf +
// lucide + router) to the first test's 5s budget, which CI — running this
// project alongside the chromium storybook suite on a 2-core runner — blew
// through. Worse than the timeout was the fallout: vitest aborts the test,
// RTL's afterEach cleanup runs on a still-empty body, and the pending import
// then resolves and mounts a tree nobody owns, so the *next* test found two
// "On the radar" headers. vi.mock is hoisted above imports, so the mocks
// below still apply; the transform cost now lands in the untimed collect phase.
import { ResultsRiskMap } from './ResultsRiskMap';
import { saveWizardSession } from '../api/sessions';
import { generateRiskMapPdf } from '../lib/riskMapPdf';

// Erster Titel der Design-Fixture, die bis 2026-09-22 auf der Risk Map stand.
// Die Fixture ist geloescht; der Titel bleibt als Anker, dass sie nicht zurueckkehrt.
const FORMER_FIXTURE_TITLE = 'OSS quarterly return';

// ─── Risk map · "Now" / "On the radar" grouping ──────────────────────────────
// The PPWR 2030 tranche put five obligations on the map that are law today but
// only apply in ~2030. This pins the split so they cannot drift back into
// competing with what is actually due.

const runSearch = vi.fn();
// Nur die Suche ist gemockt; `lawsOf` bleibt echt — es entscheidet, ob eine
// Antwort Pflichten traegt oder ein Engine-Ausfall ist.
vi.mock('../api/search', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/search')>()),
  runSearch: (...a: unknown[]) => runSearch(...a),
}));
const fetchSessions = vi.hoisted(() => vi.fn());
vi.mock('../api/sessions', () => ({
  saveWizardSession: vi.fn().mockResolvedValue(undefined),
  fetchSessions: (...a: unknown[]) => fetchSessions(...a),
  duplicateSession: vi.fn(),
}));
vi.mock('../lib/riskMapPdf', () => ({ generateRiskMapPdf: vi.fn() }));
// Veraenderbar, damit ein Test die eingeloggte Ansicht pruefen kann.
const auth = vi.hoisted(() => ({ isLoggedIn: false, user: null as { email?: string } | null }));
const requestMarket = vi.hoisted(() => vi.fn());
vi.mock('../api/marketRequests', () => ({ requestMarket: (...a: unknown[]) => requestMarket(...a) }));
vi.mock('../store/useAuthStore', () => ({ useAuthStore: () => auth }));
const loadBookingsByKey = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => ({})));
vi.mock('../components/user/DomainProviders', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../components/user/DomainProviders')>()),
  loadBookingsByKey: (...a: unknown[]) => loadBookingsByKey(...a),
}));
vi.mock('../components/user/UserShell', () => ({ UserShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
// t() resolves to the canonical EN default so assertions read as the user sees.
// Without a default it returns the key, with `count` and `pct` appended — so a
// test can tell "3 matched" from "1 matched" without a translation file.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => {
      if (typeof opts?.defaultValue === 'string') return opts.defaultValue as string;
      const count = opts?.count !== undefined ? `#${String(opts.count)}` : '';
      const pct = opts?.pct !== undefined ? `@${String(opts.pct)}` : '';
      return `${key}${count}${pct}`;
    },
    i18n: { resolvedLanguage: 'en' },
  }),
}));

const law = (over: Partial<SearchLaw>): SearchLaw => ({
  id: 'x', title: 'X', description: '', severity: 'high', markets: [],
  source: 'src', due: 'Ongoing', state: 'likely', ...over,
});

/** Days out, as an ISO date, so the fixture never rots against the clock.
 *  Built from local date parts on purpose: toISOString() shifts to UTC, which
 *  in any positive-offset timezone rolls local midnight back to the previous
 *  day and makes every countdown assertion off by one. */
const inDays = (n: number) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const renderPage = (url = '/en/results') => {
  render(<MemoryRouter initialEntries={[url]}><ResultsRiskMap /></MemoryRouter>);
};

beforeEach(() => {
  vi.clearAllMocks();
  // clearAllMocks leert nur die Aufruf-Historie, nicht die Warteschlange der
  // mockResolvedValueOnce-Antworten. Scheitert ein Test, bevor er seine
  // Einmal-Antwort verbraucht, bekaeme sonst der NAECHSTE Test sie — und
  // scheiterte mit, obwohl an ihm nichts falsch ist.
  runSearch.mockReset();
  localStorage.clear();
  auth.isLoggedIn = false;
  auth.user = null;
  fetchSessions.mockResolvedValue([]);
  requestMarket.mockReset();
});

describe('ResultsRiskMap grouping', () => {
  // Seit 06.12.2026 (Beta-Feedback EPR A1) sind es Abschnitte, dieselben wie
  // in der angemeldeten Ansicht und im PDF.
  it('splits imminent duties from the far-future tranche', async () => {
    runSearch.mockResolvedValue({
      providers: [],
      laws: [
        law({ id: 'vat', title: 'VAT return', due: 'Quarterly', due_days: 30 }),
        law({ id: 'ppwr-2030', title: 'Empty Space Ratio', applies_from: inDays(1200) }),
        law({ id: 'ppwr-now', title: 'Packaging Conformity', applies_from: inDays(2) }),
      ],
    });
    renderPage();

    expect(await screen.findByText('Packaging Conformity')).toBeInTheDocument();
    // A duty landing in two days is a current action despite not having
    // started; one landing in 2030 sits on the radar, behind its own card.
    const current = screen.getByTestId('section-current');
    expect(within(current).getByText('Packaging Conformity')).toBeInTheDocument();
    expect(within(current).getByText('VAT return')).toBeInTheDocument();
    const radar = screen.getByTestId('section-radar');
    expect(current.compareDocumentPosition(radar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('Empty Space Ratio')).not.toBeInTheDocument();
    fireEvent.click(within(radar).getByRole('button', { name: /sections\.radar\.title/ }));
    expect(within(radar).getByText('Empty Space Ratio')).toBeInTheDocument();
  });

  it('counts each section and shows a countdown only inside the horizon', async () => {
    runSearch.mockResolvedValue({
      providers: [],
      laws: [
        law({ id: 'a', title: 'Near duty', applies_from: inDays(2) }),
        law({ id: 'b', title: 'Far duty', applies_from: inDays(1200) }),
        law({ id: 'c', title: 'Far duty two', applies_from: inDays(1300) }),
      ],
    });
    renderPage();
    await screen.findByText('Near duty');

    // Section counts render next to the titles.
    const head = (key: string) => within(screen.getByTestId(`section-${key}`)).getByRole('button', { name: new RegExp(`sections\\.${key}\\.title`) });
    expect(within(head('radar')).getByText('2')).toBeInTheDocument();
    // "Current actions" ist seit dem Redesign ein Block in "What you chose",
    // keine eigene aufklappbare Card: die Anzahl steht an seiner Ueberschrift.
    expect(within(within(screen.getByTestId('section-current')).getByRole('heading', { level: 3 }).parentElement as HTMLElement).getByText('1')).toBeInTheDocument();

    // Inside the horizon the row counts down; beyond it the date stands alone,
    // because "applies in 1200 days" is not something anyone can act on.
    fireEvent.click(head('radar'));
    expect(screen.getByText('applies in 2 days')).toBeInTheDocument();
    expect(screen.queryByText(/applies in 1[23]00 days/)).not.toBeInTheDocument();
  });

  it('shows only the sections that have rows', async () => {
    runSearch.mockResolvedValue({
      providers: [],
      laws: [law({ id: 'vat', title: 'VAT return', due_days: 30 })],
    });
    renderPage();
    await screen.findByText('VAT return');

    expect(screen.getByTestId('section-current')).toBeInTheDocument();
    for (const key of ['planned', 'outside', 'radar', 'open']) expect(screen.queryByTestId(`section-${key}`)).not.toBeInTheDocument();
  });
});

// ─── Risk map · provider teaser ──────────────────────────────────────────────
// Until 2026-09-22 the teaser read "3 Verified Providers matched" with cards at
// 100/87/73 % for EVERY guest — hard-coded, whatever the engine found. Decision
// of that day: real count, real percentages, and nothing at all while the page
// only holds the design fixture (loading, API down).

const prov = (key: string, match: number): AnonProvider => ({
  public_ref: key.padEnd(12, '0').slice(0, 12), title: `Verified Provider ${key}`, letter: key.slice(0, 1).toUpperCase(), descriptor: '', region: null, active_since: null,
  specializations: [], languages: [], rating: null, completed_count: null,
  avg_response_hours: null, billing_model: 'project', is_verified: true,
  match, match_tier: 'moderate',
});

describe('ResultsRiskMap provider teaser', () => {
  it('shows no cards and no sign-up prompt when the engine finds nobody', async () => {
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return' })] });
    renderPage();

    expect(await screen.findByText('partners.none')).toBeInTheDocument();
    expect(screen.queryAllByTestId('teaser-card')).toHaveLength(0);
    expect(screen.queryByText('partners.unlockCta')).not.toBeInTheDocument();
  });

  // Seit 10.12.2026 steht kein Prozentwert mehr auf der Flaeche: er mischt
  // Marktabdeckung und bestaetigten Anteil und las sich als bestaetigter Anteil.
  it('shows the real count and no match percentage', async () => {
    runSearch.mockResolvedValue({ providers: [prov('a', 87), prov('b', 60)], laws: [law({ id: 'vat', title: 'VAT return' })] });
    renderPage();

    expect(await screen.findByText(/partners\.eyebrow#2$/)).toBeInTheDocument();
    const cards = screen.getAllByTestId('teaser-card');
    expect(cards).toHaveLength(2);
    expect(screen.queryByTestId('teaser-shown')).not.toBeInTheDocument();
    expect(within(cards[0]).queryByText(/partners\.match/)).not.toBeInTheDocument();
    expect(within(cards[1]).queryByText(/87|60/)).not.toBeInTheDocument();
    expect(screen.queryByText('partners.none')).not.toBeInTheDocument();
  });

  it('counts every match but shows at most three cards', async () => {
    runSearch.mockResolvedValue({
      providers: [prov('a', 100), prov('b', 87), prov('c', 73), prov('d', 60), prov('e', 60)],
      laws: [law({ id: 'vat', title: 'VAT return' })],
    });
    renderPage();

    expect(await screen.findByText(/partners\.eyebrow#5$/)).toBeInTheDocument();
    expect(screen.getAllByTestId('teaser-card')).toHaveLength(3);
    // Die Differenz zwischen Zaehlung und Karten steht ausdruecklich da.
    expect(screen.getByTestId('teaser-shown')).toBeInTheDocument();
  });

  // Beta-Befund 12.12.2026: "2 Verified Providers matched" ueber zwei Karten
  // mit "0 of 1 service confirmed". Gezaehlt wird nur, wer bestaetigt hat.
  it('counts only providers with a confirmed service as matches', async () => {
    const basis = (markets: string[]) => ({ country: 'DE', country_covered: true, domains_requested: ['tax-vat'], domains_matched: ['tax-vat'], markets_requested: ['DE'], markets_covered: ['DE'], items: [{ kind: 'service' as const, area: 'tax-vat', card: 'T01', option: 'tax_registration', markets }], unverified: [] });
    runSearch.mockResolvedValue({
      providers: [{ ...prov('a', 100), match_basis: basis(['DE']) }, { ...prov('b', 60), match_basis: basis([]) }, { ...prov('c', 60), match_basis: basis([]) }],
      laws: [law({ id: 'vat', title: 'VAT return' })],
    });
    renderPage();
    expect(await screen.findByText(/partners\.eyebrowFull#1$/)).toBeInTheDocument();
    expect(screen.getByTestId('match-head')).toHaveAttribute('data-state', 'confirmed');
    expect(screen.getByTestId('match-head-options')).toHaveTextContent('partners.others#2');
  });

  it('shows full and partial matches separately', async () => {
    const basis = (markets: string[]) => ({ country: 'DE', country_covered: true, domains_requested: ['tax-vat'], domains_matched: ['tax-vat'], markets_requested: ['DE', 'FR'], markets_covered: ['DE'], items: [{ kind: 'service' as const, area: 'tax-vat', card: 'T01', option: 'tax_registration', markets }], unverified: [] });
    runSearch.mockResolvedValue({
      providers: [{ ...prov('a', 100), match_basis: basis(['DE', 'FR']) }, { ...prov('b', 60), match_basis: basis(['DE']) }, { ...prov('c', 60), match_basis: basis(['FR']) }],
      laws: [law({ id: 'vat', title: 'VAT return' })],
    });
    renderPage();
    expect(await screen.findByText(/partners\.eyebrowFull#1 · .*partners\.eyebrowPartial#2$/)).toBeInTheDocument();
  });

  it('names no match when nobody confirmed the requested service', async () => {
    const basis = { country: 'DE', country_covered: true, domains_requested: ['tax-vat'], domains_matched: ['tax-vat'], markets_requested: ['DE'], markets_covered: ['DE'], items: [{ kind: 'service' as const, area: 'tax-vat', card: 'T01', option: 'tax_registration', markets: [] }], unverified: [] };
    runSearch.mockResolvedValue({ providers: [{ ...prov('a', 60), match_basis: basis }, { ...prov('b', 60), match_basis: basis }], laws: [law({ id: 'vat', title: 'VAT return' })] });
    renderPage();
    expect(await screen.findByText(/partners\.eyebrowArea#2$/)).toBeInTheDocument();
    expect(screen.getByTestId('match-head')).toHaveAttribute('data-state', 'none');
    expect(screen.queryByText(/partners\.eyebrow#/)).not.toBeInTheDocument();
  });

  it('asks for the service first when none is named ("Not sure")', async () => {
    const basis = { country: 'GB', country_covered: true, domains_requested: ['marketing-seo'], domains_matched: ['marketing-seo'], markets_requested: ['GB'], markets_covered: ['GB'], items: [{ kind: 'area' as const, area: 'marketing-seo', markets: ['GB'] }], unverified: [] };
    runSearch.mockResolvedValue({ providers: [{ ...prov('a', 60), match_basis: basis }, { ...prov('b', 60), match_basis: basis }], laws: [law({ id: 'vat', title: 'VAT return' })] });
    renderPage();
    expect(await screen.findByText(/partners\.state\.open\.heading$/)).toBeInTheDocument();
    expect(screen.getByTestId('match-head')).toHaveAttribute('data-state', 'open');
    expect(screen.getByRole('button', { name: /partners\.state\.open\.cta/ })).toBeInTheDocument();
  });

  it('claims nothing when the engine did not answer — the fixture is not a match', async () => {
    runSearch.mockRejectedValue(new Error('offline'));
    renderPage();
    // The table falls back to its fixture rows; wait for the page to settle.
    await screen.findAllByText(/./);
    await new Promise((r) => setTimeout(r, 0));

    expect(screen.queryAllByTestId('teaser-card')).toHaveLength(0);
    expect(screen.queryByText(/partners\.eyebrow/)).not.toBeInTheDocument();
    expect(screen.queryByText('partners.none')).not.toBeInTheDocument();
    expect(screen.queryByText(/100%/)).not.toBeInTheDocument();
  });
});

// ─── Risk map · the engine found nothing ─────────────────────────────────────
// Until 2026-09-22 an empty engine answer fell back to the design fixture: the
// page showed eight invented obligations as if the engine had found them. An
// empty answer is a result, not a loading state.

describe('ResultsRiskMap with zero obligations', () => {
  it('shows the approved state instead of the fixture — guest view', async () => {
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage();

    expect(await screen.findByText('common:states.noRequirements.heading')).toBeInTheDocument();
    expect(screen.getByText('common:states.noRequirements.message')).toBeInTheDocument();
    expect(screen.queryByText(FORMER_FIXTURE_TITLE)).not.toBeInTheDocument();
    expect(screen.queryByText('table.obligation')).not.toBeInTheDocument();
    // A guest has no saved answers to review — the wizard would open empty.
    expect(screen.queryByRole('button', { name: 'common:states.actions.reviewMyAnswers' })).not.toBeInTheDocument();
  });

  it('ignores knowledge hits without a severity — they are not obligations', async () => {
    runSearch.mockResolvedValue({ providers: [], laws: [{ ...law({ id: 'kb', title: 'Background note' }), severity: undefined }] });
    renderPage();

    expect(await screen.findByText('common:states.noRequirements.heading')).toBeInTheDocument();
    expect(screen.queryByText('Background note')).not.toBeInTheDocument();
  });

  it('shows the state in the signed-in view, with a way to the answers and no empty PDF', async () => {
    auth.isLoggedIn = true;
    fetchSessions.mockResolvedValue([{
      // NL, nicht AT: fuer AT hat die Engine kein Profil, das waere marketUnavailable.
      id: 's1', country: 'NL', markets: ['NL'], categories: ['data-privacy'], label: 'Netherlands',
      answers: null, status: 'active', risk_summary: null,
      created_at: '2026-09-01T00:00:00Z', updated_at: '2026-09-01T00:00:00Z',
    }]);
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage('/en/results?session=s1');

    expect(await screen.findByText('common:states.noRequirements.heading')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'common:states.actions.reviewMyAnswers' })).toBeInTheDocument();
    expect(screen.queryByText(FORMER_FIXTURE_TITLE)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'snapshot.exportPdf' })).not.toBeInTheDocument();
  });
});

// ─── Risk map · loading and failure ──────────────────────────────────────────
// Until 2026-09-22 both showed the design fixture — eight invented obligations,
// "8 obligations identified" — while the engine was still computing or had not
// answered at all. The fixture is gone; both are approved states now.

describe('ResultsRiskMap while loading and on failure', () => {
  it('says it is working while the engine computes — no numbers, no rows', async () => {
    runSearch.mockReturnValue(new Promise(() => {})); // never answers
    renderPage();

    expect(await screen.findByText('common:states.riskMapLoading.heading')).toBeInTheDocument();
    expect(screen.getByText('common:states.riskMapLoading.message')).toBeInTheDocument();
    expect(screen.queryByText(FORMER_FIXTURE_TITLE)).not.toBeInTheDocument();
    expect(screen.queryByText('obligations identified')).not.toBeInTheDocument();
    // Only the skeleton's column heads — decorative, hidden from assistive tech.
    expect(screen.getByText('table.obligation').closest('[aria-hidden="true"]')).not.toBeNull();
    // No map yet — so nothing to save, and no "Here's what applies to you."
    expect(screen.queryByText('topbar.saveMap')).not.toBeInTheDocument();
    expect(screen.queryByText('cta.title')).not.toBeInTheDocument();
    expect(screen.queryByText('header.title')).not.toBeInTheDocument();
  });

  it('says it failed when the engine does not answer, and Try Again really asks again', async () => {
    runSearch.mockRejectedValueOnce(new Error('offline'));
    renderPage();

    expect(await screen.findByText('common:states.riskMapFailed.heading')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'common:states.actions.contactSupport' })).toBeInTheDocument();
    expect(screen.queryByText(FORMER_FIXTURE_TITLE)).not.toBeInTheDocument();
    expect(screen.queryByText('obligations identified')).not.toBeInTheDocument();
    expect(screen.queryByText('topbar.saveMap')).not.toBeInTheDocument();
    expect(screen.queryByText('header.title')).not.toBeInTheDocument();

    runSearch.mockResolvedValueOnce({ providers: [], laws: [law({ id: 'vat', title: 'VAT return' })] });
    fireEvent.click(screen.getByRole('button', { name: 'common:states.actions.tryAgain' }));

    expect(await screen.findByText('VAT return')).toBeInTheDocument();
    expect(screen.queryByText('common:states.riskMapFailed.heading')).not.toBeInTheDocument();
    // With a result the map can be saved again — top bar from md, bottom bar below.
    expect(screen.getAllByText('topbar.saveMap')).toHaveLength(2);
    // F1: die Ueberschrift folgt den Belegen — mit Ergebnis steht eine da.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^header\.title/);
    expect(runSearch).toHaveBeenCalledTimes(2);
  });

  it('shows no rings and no PDF link in the signed-in view while there is no result', async () => {
    auth.isLoggedIn = true;
    runSearch.mockRejectedValue(new Error('offline'));
    renderPage();

    expect(await screen.findByText('common:states.riskMapFailed.heading')).toBeInTheDocument();
    expect(screen.queryByText('snapshot.kpiTotal')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'snapshot.exportPdf' })).not.toBeInTheDocument();
  });
});

// ─── Risk map · the states as designed (Canvas A3 · B3 · C3, Figma 3390:14594) ─
// The state is the page: eyebrow, h1, one sentence, then what the state needs.
// Scope box only with a wizard profile, Technical details only with a real
// reference from the API client — never an invented one.

describe('ResultsRiskMap states as designed', () => {
  const PROFILE = { country: 'DE', markets: ['NL', 'BR'], categories: ['tax-vat', 'data-privacy'] };
  beforeEach(() => {
    localStorage.setItem('ch360_last_profile', JSON.stringify(PROFILE));
  });
  afterEach(() => {
    localStorage.removeItem('ch360_last_profile');
  });

  it('puts the state in the page heading, not in a banner under a hidden one', async () => {
    runSearch.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'common:states.riskMapLoading.heading' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('common:states.riskMapLoading.message');
    // Nothing to assess yet, so no scope box while loading.
    expect(screen.queryByText('common:states.scope.triedToAssess')).not.toBeInTheDocument();
  });

  it('names what we tried to assess and gives the reference when the search fails', async () => {
    runSearch.mockRejectedValue(new ApiError('Search failed', 500, 'ref-3f2b8c1e', '2026-09-22T14:32:07.000Z'));
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'common:states.riskMapFailed.heading' })).toBeInTheDocument();
    const scope = screen.getByRole('region', { name: 'common:states.scope.triedToAssess' });
    // The request as it was made — including a market the engine cannot check.
    expect(within(scope).getByText('Germany')).toBeInTheDocument();
    expect(within(scope).getByText('Netherlands')).toBeInTheDocument();
    expect(within(scope).getByText('Brazil')).toBeInTheDocument();
    expect(within(scope).getByText('Tax & VAT')).toBeInTheDocument();
    expect(within(scope).getByText('Data & Privacy')).toBeInTheDocument();

    // Closed by default; opens to the id and the UTC time support searches for.
    const toggle = screen.getByRole('button', { name: 'common:states.technicalDetails' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('ref-3f2b8c1e')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(await screen.findByText('ref-3f2b8c1e')).toBeInTheDocument();
    expect(screen.getByText('2026-09-22 14:32:07 UTC')).toBeInTheDocument();
  });

  // 18.10.2026: die Engine warf, /search antwortete 200 mit `laws: []` — und
  // die Seite zeigte "No immediate requirements identified" plus Anbieter.
  // Eine Entwarnung ueber eine Pruefung, die es nicht gab (DNA §4.5).
  it('treats an engine failure as a failed Risk Map, with the reference — not as "no requirements"', async () => {
    runSearch.mockResolvedValue({ providers: [prov('a', 87)], laws: [], laws_status: 'failed', correlationId: 'ref-engine-7c1d' });
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'common:states.riskMapFailed.heading' })).toBeInTheDocument();
    expect(screen.queryByText('common:states.noRequirements.heading')).not.toBeInTheDocument();
    // Keine Anbieter ohne die Pflichten, zu denen sie passen sollen.
    expect(screen.queryAllByTestId('teaser-card')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'common:states.technicalDetails' }));
    expect(await screen.findByText('ref-engine-7c1d')).toBeInTheDocument();
  });

  it('shows no technical details when there is no reference to give', async () => {
    runSearch.mockRejectedValue(new Error('not from the API client'));
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'common:states.riskMapFailed.heading' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'common:states.technicalDetails' })).not.toBeInTheDocument();
  });

  it('lists only the markets the engine actually checked when it finds nothing', async () => {
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage();

    const scope = await screen.findByRole('region', { name: 'common:states.scope.checked' });
    expect(within(scope).getByText('Germany')).toBeInTheDocument();
    expect(within(scope).getByText('Netherlands')).toBeInTheDocument();
    // No country profile for BR — the engine drops it, so we must not say we
    // checked it: no chip, only the "Not checked" row under the line (J1).
    expect(within(scope).getAllByRole('listitem').map((li) => li.textContent)).not.toContain('Brazil');
    expect(within(scope).getByText('common:states.marketPartial.notChecked')).toBeInTheDocument();
  });

  it('offers no numbers, no providers and no sign-up band when nothing was identified', async () => {
    runSearch.mockResolvedValue({ providers: [prov('a', 87)], laws: [] });
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'common:states.noRequirements.heading' })).toBeInTheDocument();
    expect(screen.queryByText('obligations identified')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('teaser-card')).toHaveLength(0);
    expect(screen.queryByText('partners.none')).not.toBeInTheDocument();
    expect(screen.queryByText('cta.title')).not.toBeInTheDocument();
    // The map exists and can still be saved — top bar from md, bottom bar below.
    expect(screen.getAllByText('topbar.saveMap')).toHaveLength(2);
    expect(screen.getByTestId('guest-expiry-mobile')).toHaveTextContent('topbar.guestBadge');
  });

  it('shows no scope box for a guest without a wizard profile', async () => {
    localStorage.removeItem('ch360_last_profile');
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'common:states.noRequirements.heading' })).toBeInTheDocument();
    expect(screen.queryByText('common:states.scope.checked')).not.toBeInTheDocument();
  });
});

// ─── Risk map · no market could be checked (Canvas D3 · E3 · F3, Figma 3470:*) ─
// With only markets the engine has no profile for, "No immediate requirements
// identified" would describe a check that never happened. The page says so and
// lets the user request the market — as a guest without an update offer, with
// an account behind an opt-in that starts unchecked.

describe('ResultsRiskMap when no requested market can be checked', () => {
  const setProfile = (p: object) => localStorage.setItem('ch360_last_profile', JSON.stringify(p));
  afterEach(() => {
    localStorage.removeItem('ch360_last_profile');
  });

  it('shows marketUnavailable, not "no requirements", with one request per market (D3)', async () => {
    setProfile({ country: 'BR', markets: ['AR'], categories: ['tax-vat', 'data-privacy'] });
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'common:states.marketUnavailable.heading' })).toBeInTheDocument();
    expect(screen.queryByText('common:states.noRequirements.heading')).not.toBeInTheDocument();
    // G2: a guest has no update to choose, so the sentence does not offer one.
    expect(screen.getByText('common:states.marketRequest.guestMessage')).toBeInTheDocument();
    expect(screen.queryByText('common:states.marketUnavailable.message')).not.toBeInTheDocument();
    const box = screen.getByRole('region', { name: 'common:states.scope.triedToAssess' });
    expect(within(box).getByText('Brazil')).toBeInTheDocument();
    expect(within(box).getByText('Argentina')).toBeInTheDocument();
    expect(within(box).getByText('common:states.marketRequest.notCovered · Tax & VAT, Data & Privacy')).toBeInTheDocument();
    expect(within(box).getByText('common:states.marketRequest.alsoNotCovered · Tax & VAT, Data & Privacy')).toBeInTheDocument();
    // A guest can request, but is not offered an update: we would need an address.
    expect(screen.queryByText('common:states.marketRequest.notifyLabel')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'common:states.actions.exploreOtherMarkets' })).toBeInTheDocument();
  });

  it('sends a guest request without notify and confirms it, row by row, then as a whole (E3)', async () => {
    setProfile({ country: 'BR', markets: ['AR'], categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    requestMarket.mockResolvedValue(undefined);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'common:states.actions.requestThisMarket: Brazil' }));
    expect(requestMarket).toHaveBeenCalledWith({ market: 'BR', domains: ['tax-vat'], notify: false, asGuest: true, locale: 'en' });
    // Brazil confirms in place; Argentina can still be requested.
    const box = screen.getByRole('region', { name: 'common:states.scope.triedToAssess' });
    expect(await within(box).findByText('common:states.marketRequest.sent')).toBeInTheDocument();
    expect(within(box).getByRole('button', { name: 'common:states.actions.requestThisMarket: Argentina' })).toBeInTheDocument();

    fireEvent.click(within(box).getByRole('button', { name: 'common:states.actions.requestThisMarket: Argentina' }));
    // All requested: the box gives way to the confirmation, and the way to
    // other markets moves into it — once, not twice.
    expect(await screen.findByText('common:states.marketRequest.sentBody')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'common:states.scope.triedToAssess' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'common:states.actions.exploreOtherMarkets' })).toHaveLength(1);
  });

  it('keeps the request button and says so when sending fails', async () => {
    setProfile({ country: 'BR', categories: [] });
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    requestMarket.mockRejectedValue(new ApiError('boom', 500, 'ref-1'));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'common:states.actions.requestThisMarket: Brazil' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('common:states.marketRequest.failed');
    expect(screen.getByRole('button', { name: 'common:states.actions.requestThisMarket: Brazil' })).toBeEnabled();
    expect(screen.queryByText('common:states.marketRequest.sentBody')).not.toBeInTheDocument();
  });

  it('stays "no requirements" when at least one market was checked (DE + BR)', async () => {
    setProfile({ country: 'DE', markets: ['BR'], categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'common:states.noRequirements.heading' })).toBeInTheDocument();
    expect(screen.queryByText('common:states.marketUnavailable.heading')).not.toBeInTheDocument();
    // The mixed case (J1, below) asks for Brazil inside the scope box only.
    expect(screen.queryByRole('region', { name: 'common:states.scope.triedToAssess' })).not.toBeInTheDocument();
  });

  it('offers the update to an account holder, unchecked, and sends the choice (F3)', async () => {
    auth.isLoggedIn = true;
    auth.user = { email: 'jm@example.com' };
    setProfile({ country: 'BR', categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    requestMarket.mockResolvedValue(undefined);
    renderPage();

    expect(await screen.findByText('common:states.marketUnavailable.heading')).toBeInTheDocument();
    // Nothing was checked, so no rings claiming "0 obligations".
    expect(screen.queryByText('snapshot.kpiTotal')).not.toBeInTheDocument();
    const optIn = screen.getByRole('checkbox');
    expect(optIn).not.toBeChecked();
    expect(screen.getByText('common:states.marketRequest.notifyLabel')).toBeInTheDocument();
    fireEvent.click(optIn);
    fireEvent.click(screen.getByRole('button', { name: 'common:states.actions.requestThisMarket' }));
    expect(requestMarket).toHaveBeenCalledWith({ market: 'BR', domains: ['tax-vat'], notify: true, asGuest: false, locale: 'en' });
    expect(await screen.findByText('common:states.marketRequest.sentBody')).toBeInTheDocument();
  });

  it('sends as a guest from a demo login, which has no token to identify it', async () => {
    auth.isLoggedIn = true; // demo flag, no Supabase user behind it
    setProfile({ country: 'BR', categories: [] });
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    requestMarket.mockResolvedValue(undefined);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'common:states.actions.requestThisMarket' }));
    expect(requestMarket).toHaveBeenCalledWith({ market: 'BR', domains: [], notify: false, asGuest: true, locale: 'en' });
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('keeps the approved sentence for an account and shows no providers for an unchecked market (H3)', async () => {
    auth.isLoggedIn = true;
    auth.user = { email: 'jm@example.com' };
    setProfile({ country: 'BR', categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [prov('alpha', 100), prov('beta', 87)], laws: [] });
    renderPage();

    expect(await screen.findByText('common:states.marketUnavailable.message')).toBeInTheDocument();
    expect(screen.queryByText('common:states.marketRequest.guestMessage')).not.toBeInTheDocument();
    // Providers that cover none of the requested markets are no offer here.
    expect(screen.queryByText('Verified Provider alpha')).not.toBeInTheDocument();
    const col = screen.getByRole('region', { name: 'common:states.noProviderMatch.heading' });
    expect(within(col).getByText('common:states.noProviderMatch.message')).toBeInTheDocument();
  });

  it('still lists providers for an account when a market was checked', async () => {
    auth.isLoggedIn = true;
    setProfile({ country: 'DE', categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [prov('alpha', 100)], laws: [] });
    renderPage();

    expect(await screen.findByText('Verified Provider alpha')).toBeInTheDocument();
    expect(screen.queryByText('common:states.noProviderMatch.heading')).not.toBeInTheDocument();
  });

  it('offers no update when the account has no address to send it to', async () => {
    auth.isLoggedIn = true;
    auth.user = {};
    setProfile({ country: 'BR', categories: [] });
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage();

    expect(await screen.findByRole('button', { name: 'common:states.actions.requestThisMarket' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});

// ─── Risk map · mixed markets (Canvas I1 · J1 · K3, Figma 3546:*) ─────────────
// DE is checked, BR is not. Without a word about BR the map reads as complete
// for a market nobody looked at. Every surface names the unchecked market and
// offers the request; providers for the checked markets stay where they are.

describe('ResultsRiskMap with mixed markets', () => {
  const setProfile = (p: object) => localStorage.setItem('ch360_last_profile', JSON.stringify(p));
  afterEach(() => {
    localStorage.removeItem('ch360_last_profile');
  });

  it('tells a guest which market the obligations leave out, and sends the request (I1)', async () => {
    setProfile({ country: 'DE', markets: ['BR'], categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    requestMarket.mockResolvedValue(undefined);
    renderPage();

    expect(await screen.findByText('VAT return')).toBeInTheDocument();
    expect(screen.getByText('common:states.marketPartial.heading')).toBeInTheDocument();
    expect(screen.getByText('common:states.marketPartial.message')).toBeInTheDocument();
    // Coverage is missing, not a risk: the notice must not read as an alarm.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'common:states.actions.requestThisMarket: Brazil' }));
    expect(requestMarket).toHaveBeenCalledWith({ market: 'BR', domains: ['tax-vat'], notify: false, asGuest: true, locale: 'en' });
    expect(await screen.findByText('common:states.marketRequest.sentBody')).toBeInTheDocument();
    expect(screen.queryByText('common:states.marketPartial.heading')).not.toBeInTheDocument();
    // The obligations stay: the request adds to the map, it does not replace it.
    expect(screen.getByText('VAT return')).toBeInTheDocument();
  });

  it('adds a "Not checked" row to the scope box when nothing was identified (J1)', async () => {
    setProfile({ country: 'DE', markets: ['BR'], categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    requestMarket.mockResolvedValue(undefined);
    renderPage();

    const scope = await screen.findByRole('region', { name: 'common:states.scope.checked' });
    expect(within(scope).getByText('Germany')).toBeInTheDocument();
    expect(within(scope).getByText('common:states.marketPartial.notChecked')).toBeInTheDocument();
    expect(within(scope).getByText('Brazil')).toBeInTheDocument();

    fireEvent.click(within(scope).getByRole('button', { name: 'common:states.actions.requestThisMarket: Brazil' }));
    expect(requestMarket).toHaveBeenCalledWith({ market: 'BR', domains: ['tax-vat'], notify: false, asGuest: true, locale: 'en' });
    expect(await within(scope).findByText('common:states.marketRequest.sent')).toBeInTheDocument();
    expect(within(scope).queryByRole('button', { name: /requestThisMarket/ })).not.toBeInTheDocument();
  });

  it('puts the unchecked market above the providers for an account, opt-in unchecked (K3)', async () => {
    auth.isLoggedIn = true;
    auth.user = { email: 'jm@example.com' };
    setProfile({ country: 'DE', markets: ['BR'], categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [prov('alpha', 100)], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    requestMarket.mockResolvedValue(undefined);
    renderPage();

    const card = await screen.findByRole('region', { name: 'common:states.marketPartial.notChecked: Brazil' });
    expect(within(card).getByText('common:states.marketPartial.notIncluded')).toBeInTheDocument();
    // The providers for Germany stay — they answer the part we did check.
    expect(screen.getByText('Verified Provider alpha')).toBeInTheDocument();
    expect(card.compareDocumentPosition(screen.getByText('Verified Provider alpha')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('common:states.noProviderMatch.heading')).not.toBeInTheDocument();

    const optIn = within(card).getByRole('checkbox');
    expect(optIn).not.toBeChecked();
    fireEvent.click(optIn);
    fireEvent.click(within(card).getByRole('button', { name: 'common:states.actions.requestThisMarket: Brazil' }));
    expect(requestMarket).toHaveBeenCalledWith({ market: 'BR', domains: ['tax-vat'], notify: true, asGuest: false, locale: 'en' });
    expect(await within(card).findByText('common:states.marketRequest.sentBody')).toBeInTheDocument();
  });

  it('says nothing about other markets when every requested one was checked', async () => {
    setProfile({ country: 'DE', markets: ['NL'], categories: ['tax-vat'] });
    // Mit Treffer: ohne waere es P1 (kein freigegebener Anbieter), und der
    // bietet seine eigene Anfrage an — hier geht es nur um ungepruefte Maerkte.
    runSearch.mockResolvedValue({ providers: [prov('alpha', 100)], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    renderPage();

    expect(await screen.findByText('VAT return')).toBeInTheDocument();
    expect(screen.queryByText('common:states.marketPartial.heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /requestThisMarket/ })).not.toBeInTheDocument();
  });

  it('says nothing about other markets for an account when every requested one was checked', async () => {
    auth.isLoggedIn = true;
    auth.user = { email: 'jm@example.com' };
    setProfile({ country: 'DE', categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [prov('alpha', 100)], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    renderPage();

    expect(await screen.findByText('Verified Provider alpha')).toBeInTheDocument();
    expect(screen.queryByText('common:states.marketPartial.notChecked')).not.toBeInTheDocument();
  });
});

// ─── Risk map · obligations on a phone (Canvas L1 · M1 · N1, Figma 3574:17253) ─
// One node per obligation for both widths: below lg it is a card, from lg the
// table row. Before, a fixed five-column grid applied at every width and broke
// titles on 390 px almost letter by letter.

describe('ResultsRiskMap obligations on small screens', () => {
  it('lays each obligation out as a card below lg and as a table row from lg', async () => {
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    renderPage();

    await screen.findByText('VAT return');
    const rows = screen.getAllByTestId('obligation-row');
    expect(rows).toHaveLength(1);
    const cls = rows[0].className.split(/\s+/);
    // The four fixed columns only from lg — never as the base layout. Seit F1
    // gibt es keine Status-Spalte mehr: die Stufe steht im Kopf der Card.
    expect(cls).toContain('lg:grid-cols-[100px_1fr_120px_110px]');
    expect(cls).not.toContain('grid-cols-[100px_1fr_120px_110px]');
    // The column header row is table chrome: there only from lg.
    const header = screen.getByText('table.obligation').parentElement!;
    expect(header.className.split(/\s+/)).toEqual(expect.arrayContaining(['hidden', 'lg:grid']));
  });

  it('puts the penalty in its own line under the source (N1)', async () => {
    runSearch.mockResolvedValue({
      providers: [],
      laws: [law({ id: 'vat', title: 'VAT return', source: 'UStG §18', penalty: 'up to €25,000', due: inDays(10) })],
    });
    renderPage();

    await screen.findByText('VAT return');
    // The penalty is an element of its own — block below lg, inline from lg —
    // and carries nothing but the penalty; the source stays in front of it.
    const penalty = screen.getByText('detail.penalty');
    expect(penalty.textContent).toBe('detail.penalty');
    expect(penalty.className.split(/\s+/)).toEqual(expect.arrayContaining(['block', 'lg:inline']));
    expect(penalty.parentElement!.textContent!.indexOf('UStG §18')).toBe(0);
  });

  it('never prints a placeholder as the legal basis — it says there is none', async () => {
    // scope 'placeholder': the engine carries no statute here. Older API
    // states still sent the citation-shaped string as `source`, so the row
    // must go by the scope, not by an empty source.
    runSearch.mockResolvedValue({
      providers: [],
      laws: [law({ id: 'tax-corporate', title: 'Corporate Income Tax', source: 'National corporate income tax act', source_scope: 'placeholder', due: inDays(40) })],
    });
    renderPage();

    await screen.findByText('Corporate Income Tax');
    expect(screen.queryByText(/National corporate income tax act/)).toBeNull();
    const gap = screen.getByText('No named source yet');
    expect(gap.className.split(/\s+/)).toEqual(expect.arrayContaining(['italic', 'text-fg-tertiary']));
  });
});

// ─── Risk map · guest top bar on a phone (Canvas T3 · U3, Figma 3577:2831) ────
// Below md the save button covered the logo (DE 27 px, TR 18, ES 9), and the
// way back and the expiry note were not shown at all. Now: full logo with an
// arrow back, the save button fixed at the bottom, the expiry note in the page
// head — not next to the button.

describe('ResultsRiskMap guest top bar on small screens', () => {
  const cls = (el: HTMLElement) => el.className.split(/\s+/);

  it('moves saving to a bottom bar below md and keeps the top bar button from md', async () => {
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    renderPage();

    await screen.findByText('VAT return');
    const bar = screen.getByTestId('save-bar-mobile');
    expect(cls(bar)).toEqual(expect.arrayContaining(['fixed', 'bottom-0', 'md:hidden']));
    // The top bar group (badge + button) only from md.
    const topButton = screen.getAllByRole('button', { name: /topbar\.saveMap/ }).find((b) => !bar.contains(b))!;
    expect(cls(topButton.parentElement!)).toEqual(expect.arrayContaining(['hidden', 'md:flex']));
    // The bottom bar saves like the top bar does: it opens the sign-up drawer.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(within(bar).getByRole('button', { name: /topbar\.saveMap/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('gives phones a way back and the expiry note, kept away from the save button', async () => {
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    renderPage();

    await screen.findByText('VAT return');
    const back = screen.getByTestId('back-home-mobile');
    expect(back).toHaveAttribute('aria-label', 'topbar.backHome');
    expect(back).toHaveAttribute('href', '/en');
    expect(cls(back)).toContain('md:hidden');
    const note = screen.getByTestId('guest-expiry-mobile');
    expect(note).toHaveTextContent('topbar.guestBadge');
    // DNA: the expiry note is information, not pressure — never inside the save bar.
    expect(screen.getByTestId('save-bar-mobile')).not.toContainElement(note);
  });

  it('shows neither the bottom bar nor the expiry note while there is no map', async () => {
    runSearch.mockReturnValue(new Promise(() => {}));
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'common:states.riskMapLoading.heading' });
    expect(screen.queryByTestId('save-bar-mobile')).not.toBeInTheDocument();
    expect(screen.queryByTestId('guest-expiry-mobile')).not.toBeInTheDocument();
    // The way back is there in every state.
    expect(screen.getByTestId('back-home-mobile')).toBeInTheDocument();
  });
});

// ─── Risk map · header subtitle counts its areas ──────────────────────────────

describe('ResultsRiskMap header subtitle', () => {
  afterEach(() => {
    localStorage.removeItem('ch360_last_profile');
  });

  it('passes the number of areas as count, so one area reads singular', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', categories: ['tax-vat'] }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    renderPage();

    // The mocked t appends `#count` — `total` would leave it off.
    expect(await screen.findByText('header.subtitleProfile#1')).toBeInTheDocument();
  });

  // Core Wizard Handover v1.1: heute und geplant bleiben auf der Risk Map getrennt.
  it('names current and planned markets apart', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'US', markets: ['US'], categories: ['tax-vat'], details: { plannedMarkets: ['DE', 'FR'] } }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })],
      market_phase: { US: 'current', DE: 'planned', FR: 'planned' } });
    renderPage();
    expect(await screen.findByTestId('market-phases')).toHaveTextContent('header.line.sellingToday · header.line.plannedMarkets');
  });

  it('keeps an undecided expansion visibly unresolved — not "no requirements"', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'US', markets: ['US'], categories: ['tax-vat'], details: { plannedMarkets: ['undecided'] } }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })],
      market_phase: { US: 'current' } });
    renderPage();
    expect(await screen.findByTestId('market-phases')).toHaveTextContent('header.line.sellingToday · header.line.plannedUndecided');
  });

  // Feedback CW-F03: "nicht bekannt" ist nicht "noch keine Verkaeufe".
  it('keeps unknown current markets apart from "no sales yet"', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: [], categories: ['tax-vat'], details: { marketsStatus: 'not-sure', plannedMarkets: ['DE'] } }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })], market_phase: { DE: 'planned' } });
    renderPage();
    const line = await screen.findByTestId('market-phases');
    expect(line).toHaveTextContent('header.line.marketsUnknown · header.line.plannedMarkets');
    expect(line).not.toHaveTextContent('header.line.noSalesYet');
  });

  // Feedback CW-F05: ein geplantes Gruendungsland ist kein geplanter Markt.
  it('names a planned establishment country as such', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: [], categories: ['corporate-structure'], details: { marketsStatus: 'not-yet', establishment: ['not-yet'], plannedEstablishment: ['DE'], plannedMarkets: [] } }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })], market_phase: { DE: 'planned' } });
    renderPage();
    expect(await screen.findByTestId('market-phases')).toHaveTextContent('header.line.noSalesYet · header.line.plannedEstablishment');
  });

  // Feedback CW-F02: der gewaehlte Pruefumfang steht auf der Map.
  it('names the narrowed check and what it leaves out', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'US', markets: ['US', 'DE'], categories: ['tax-vat'], details: { plannedMarkets: ['FR'], checkScope: { mode: 'countries', countries: ['US'] } } }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })], market_phase: { US: 'current', FR: 'planned' },
      assessment: { assessed: { current: ['US'], planned: ['FR'] }, not_assessed: [], check: { mode: 'countries', countries: ['US'], outside: ['DE'], current_markets_known: true },
        storage: { current: { status: 'not-asked', countries: [] }, planned: { status: 'not-asked', countries: [] }, open_countries: { current: [], planned: [] } } } });
    renderPage();
    expect(await screen.findByTestId('check-scope')).toHaveTextContent('header.scope.checked header.scope.outside');
  });

  it('"all current markets" names the markets it resolved to', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'US', markets: ['US', 'DE'], categories: ['tax-vat'], details: { checkScope: { mode: 'all-current', countries: [] } } }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })], market_phase: { US: 'current', DE: 'current' },
      assessment: { assessed: { current: ['US', 'DE'], planned: [] }, not_assessed: [], check: { mode: 'all-current', countries: [], outside: [], current_markets_known: true },
        storage: { current: { status: 'not-asked', countries: [] }, planned: { status: 'not-asked', countries: [] }, open_countries: { current: [], planned: [] } } } });
    renderPage();
    expect(await screen.findByTestId('check-scope')).toHaveTextContent('header.scope.all');
  });

  it('"all current markets" with unknown markets is not shown as a finished check', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'FR', markets: [], categories: ['tax-vat'], details: { marketsStatus: 'not-sure', plannedMarkets: ['FR'], checkScope: { mode: 'all-current', countries: [] } } }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })], market_phase: { FR: 'planned' },
      assessment: { assessed: { current: [], planned: ['FR'] }, not_assessed: [], check: { mode: 'all-current', countries: [], outside: [], current_markets_known: false },
        storage: { current: { status: 'not-asked', countries: [] }, planned: { status: 'not-asked', countries: [] }, open_countries: { current: [], planned: [] } } } });
    renderPage();
    expect(await screen.findByTestId('check-scope')).toHaveTextContent('header.scope.allButUnknown');
  });

  // Folgeauftrag Lagerung (20.11.2026): jeder Lagerort steht am Ergebnis, mit
  // Land, Phase und Bestaetigungsstand — nicht nur in einer Kopfzeile.
  const storage = (current: unknown, planned: unknown, locations: unknown[]) => ({
    assessed: { current: ['US'], planned: [] }, not_assessed: [], check: { mode: 'none', countries: [], outside: [], current_markets_known: true },
    storage: { current, planned, open_countries: { current: [], planned: [] }, locations },
  });
  const loc = (country: string, phase: string, confirmation: string, also_market: boolean) => ({ country, phase, confirmation, also_market, assessed: false, reason: 'no_rule', checks: [] });

  it('lists each storage location with phase and confirmation, and says where no storage check is on file', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'US', markets: ['US'], categories: ['tax-vat'] }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })], market_phase: { US: 'current' },
      assessment: storage({ status: 'countries', countries: ['US', 'NL'], confirmation: {} }, { status: 'countries', countries: ['DE'], confirmation: {} },
        [loc('US', 'current', 'confirmed', true), loc('NL', 'current', 'confirmed', false), loc('DE', 'planned', 'unconfirmed', true)]) });
    renderPage();
    const rows = await screen.findAllByTestId('storage-location');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('storage.phase.current · storage.confirmation.confirmed');
    expect(rows[0]).not.toHaveTextContent('storage.notAMarket');
    // Lagerland ohne Absatzmarkt: als solches benannt, nicht als Markt gefuehrt.
    expect(rows[1]).toHaveTextContent('storage.notAMarket');
    expect(rows[1]).toHaveTextContent('storage.notAssessed');
    // Benannt, aber unbestaetigt: der offene Punkt steht an genau dieser Zeile.
    expect(rows[2]).toHaveTextContent('storage.phase.planned · storage.confirmation.unconfirmed');
    expect(rows[2]).toHaveTextContent('storage.open.planned');
    expect(rows[0]).not.toHaveTextContent('storage.open.current');
  });

  it.each([
    ['no-other', 'storage.note.plannedNoOther'],
    ['undecided', 'storage.note.plannedUndecided'],
    ['unknown', 'storage.note.plannedUnknown'],
  ])('planned storage "%s" stays its own statement and adds no location', async (status, text) => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'US', markets: ['US'], categories: ['tax-vat'] }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })], market_phase: { US: 'current' },
      assessment: storage({ status: 'countries', countries: ['US'], confirmation: {} }, { status, countries: [], confirmation: {} }, [loc('US', 'current', 'unstated', true)]) });
    renderPage();
    expect(await screen.findByTestId('storage-note-line')).toHaveTextContent(text);
    expect(screen.getAllByTestId('storage-location')).toHaveLength(1);
    // Aeltere Sitzung ohne Angabe: nie rueckwirkend "bestaetigt".
    expect(screen.getByTestId('storage-location')).toHaveTextContent('storage.confirmation.unstated');
  });

  // Folgeauftrag Lagerung v1.3: ein Check aus einer freigegebenen Lagerregel
  // steht als eigene Zeile in seiner Gruppe. Die Regel hier ist erfunden.
  it('a storage check from a released rule is a row of its own, with country, phase and what is still open', async () => {
    const check = (phase: string, state: string, open: unknown[]) => ({
      rule_id: 'test-storage-check', rule_version: 1, country: 'DE', phase, confirmation: 'confirmed', state, area: 'tax-vat', priority: 'high',
      title: 'TEST storage check', explanation: 'TEST explanation.', open,
      source: { authority: 'TEST authority', title: 'TEST source', url: 'https://example.invalid/test', provision: 'TEST provision', kind: 'official_guidance' },
    });
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'US', markets: ['US'], categories: ['tax-vat'] }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true, state: 'open' })], market_phase: { US: 'current' },
      assessment: storage({ status: 'countries', countries: ['DE'], confirmation: {} }, { status: 'countries', countries: ['DE'], confirmation: {} }, [
        { ...loc('DE', 'current', 'confirmed', false), assessed: true, reason: 'rule', checks: [check('current', 'confirmed', [])] },
        { ...loc('DE', 'planned', 'unconfirmed', false), assessed: true, reason: 'rule', checks: [check('planned', 'likely', [{ kind: 'location', key: 'location' }, { kind: 'input', key: 'input:storage_type', text: 'TEST question?' }])] },
      ]) });
    renderPage();
    const applies = within(await screen.findByTestId('section-current')).getByTestId('obligation-row');
    expect(applies).toHaveTextContent('TEST storage check');
    expect(applies).toHaveTextContent('DE · storage.phase.current');
    expect(applies).toHaveTextContent('TEST authority — TEST provision');
    expect(within(applies).getByRole('link')).toHaveAttribute('href', 'https://example.invalid/test');
    const planned = within(screen.getByTestId('section-planned')).getByTestId('obligation-row');
    expect(planned).toHaveTextContent('DE · storage.phase.planned');
    // Ein Plan fuehrt keine Frist.
    expect(planned).toHaveTextContent('once you start there');
    fireEvent.click(within(planned).getByRole('button', { name: /why.toggle/ }));
    const why = within(planned).getByTestId('storage-why');
    expect(why).toHaveTextContent('TEST explanation.');
    expect(why).toHaveTextContent('storage.openItem.location.planned; TEST question?');
    expect(why).toHaveTextContent('storage.guidance');
    // Der Block verweist auf den Check, statt "keine Pruefung hinterlegt" zu sagen.
    expect(screen.getAllByTestId('storage-location')[0]).toHaveTextContent('storage.assessed');
    expect(screen.getAllByTestId('storage-location')[0]).not.toHaveTextContent('storage.notAssessed');
  });

  // Beta-QA 02.12.2026 (Build 48717c32): dieselben Antworten zeigten als Gast
  // die Lagerpruefung und nach dem Signup nicht mehr — weder in der Risk Map
  // noch im PDF. Der Snapshot las nur die Pflichtenliste.
  describe('signed in', () => {
    const check = (phase: string, state: string, open: unknown[]) => ({
      rule_id: 'test-storage-check', rule_version: 1, country: 'DE', phase, confirmation: 'confirmed', state, area: 'tax-vat', priority: 'medium',
      title: 'TEST storage check', explanation: 'TEST explanation.', open,
      source: { authority: 'TEST authority', title: 'TEST source', url: 'https://example.invalid/test', provision: 'TEST provision', kind: 'official_guidance' },
    });
    const session = { id: 's1', country: 'US', markets: ['US'], categories: ['tax-vat'], label: 'Test', answers: { details: { plannedMarkets: ['DE'] } },
      status: 'active', risk_summary: null, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' };
    const result = (locations: unknown[]) => ({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true, state: 'confirmed' })], market_phase: { DE: 'planned' },
      assessment: storage({ status: 'countries', countries: ['US'], confirmation: {} }, { status: 'countries', countries: ['DE'], confirmation: {} }, locations) });

    it('the storage check stays on the Risk Map and in the PDF, with trigger, status and source', async () => {
      auth.isLoggedIn = true;
      fetchSessions.mockResolvedValue([session]);
      runSearch.mockResolvedValue(result([
        { ...loc('DE', 'planned', 'unconfirmed', true), assessed: true, reason: 'rule', checks: [check('planned', 'likely', [{ kind: 'location', key: 'location' }])] },
      ]));
      renderPage('/en/results?session=s1');
      const row = await screen.findByTestId('snapshot-storage-row');
      expect(row).toHaveTextContent('TEST storage check');
      expect(row).toHaveTextContent('DE · storage.phase.planned');
      expect(row).toHaveTextContent('TEST explanation. why.decides storage.openItem.location.planned.');
      expect(within(row).getByRole('link')).toHaveAttribute('href', 'https://example.invalid/test');
      expect(row).toHaveTextContent('classification.planned.likely');
      // Der geplante Lagercheck steht unter den geplanten Massnahmen.
      expect(within(screen.getByTestId('snapshot-section-planned')).getByTestId('snapshot-storage-row')).toBe(row);
      fireEvent.click(screen.getByRole('button', { name: 'snapshot.exportPdf' }));
      await waitFor(() => expect(generateRiskMapPdf).toHaveBeenCalled());
      const pdf = vi.mocked(generateRiskMapPdf).mock.calls[0][0];
      // Dieselben Abschnitte wie die Ansicht, mit allen Zeilen.
      const sections = pdf.sections!;
      expect(sections.map((sec) => [sec.title, sec.rows.map((o) => o.title)])).toEqual([
        ['sections.current.title', ['VAT return']],
        ['sections.planned.title', ['TEST storage check']],
      ]);
      const check0 = sections[1].rows[0];
      expect(check0).toMatchObject({ market: 'DE · storage.phase.planned', stateLabel: 'classification.planned.likely' });
      expect(check0.detail).toContain('TEST explanation.');
      expect(check0.detail).toContain('TEST authority — TEST provision');
      // Dieselbe Zaehlung wie die Kacheln der Ansicht.
      expect(pdf.stats.map((x) => x.value)).toEqual(['2', '0', '0']);
    });

    // Redesign 12.12.2026: die angemeldete Ansicht und das PDF fuehren
    // dieselbe Ordnung und dieselbe Einordnung in Worten wie die Gastansicht.
    it('groups the selection in one card and says in words what points to a row, what is missing and what is open', async () => {
      auth.isLoggedIn = true;
      fetchSessions.mockResolvedValue([session]);
      runSearch.mockResolvedValue({ providers: [], market_phase: { US: 'current' }, laws: [
        law({ id: 'likely', title: 'Likely row', due: inDays(10), domain: 'TAX', focus: true, state: 'likely', evidence: { supports: ['consumer_sales'], decides: ['physical_goods'] } }),
        law({ id: 'open', title: 'Open row', due: inDays(20), domain: 'TAX', focus: true, state: 'open', evidence: { supports: [], decides: ['online_sales'] } }),
      ] });
      renderPage('/en/results?session=s1');
      const chosen = await screen.findByTestId('snapshot-section-chosen');
      expect(chosen).toHaveTextContent('sections.chosen.title');
      expect(within(chosen).getByTestId('snapshot-section-current')).toHaveTextContent('Likely row');
      const likely = screen.getByText('Likely row').closest('[data-testid="snapshot-row"]') as HTMLElement;
      expect(within(likely).getByTestId('snapshot-hints')).toHaveTextContent('status.hints consumer_sales.');
      expect(within(likely).getByTestId('snapshot-open')).toHaveTextContent('status.missing physical_goods.');
      expect(within(likely).getByTestId('snapshot-next')).toHaveTextContent('status.next status.nextAnswers');
      // Ob die Pflicht greift, ist offen: der Abschnitt ist zugeklappt, die
      // Zeile nennt die Frage und fuehrt keine Frist.
      const openCard = screen.getByTestId('snapshot-section-open');
      expect(within(openCard).queryByText('Open row')).not.toBeInTheDocument();
      fireEvent.click(within(openCard).getByRole('button', { expanded: false }));
      const open = within(openCard).getByText('Open row').closest('[data-testid="snapshot-row"]') as HTMLElement;
      expect(within(open).getByTestId('snapshot-open')).toHaveTextContent('status.openQuestion online_sales.');
      expect(within(open).getByTestId('snapshot-due')).toHaveTextContent('—');
      fireEvent.click(screen.getByRole('button', { name: 'snapshot.exportPdf' }));
      await waitFor(() => expect(generateRiskMapPdf).toHaveBeenCalled());
      const sections = vi.mocked(generateRiskMapPdf).mock.calls.at(-1)![0].sections!;
      expect(sections.map((sec) => [sec.group, sec.title])).toEqual([
        ['sections.chosen.title', 'sections.current.title'],
        [undefined, 'sections.open.title'],
      ]);
      expect(sections[0].rows[0].statusLines).toEqual([
        'status.hints consumer_sales.',
        'status.missing physical_goods.',
        'status.next status.nextAnswers',
      ]);
      expect(sections[1].rows[0]).toMatchObject({ due: '—', dueSub: '', statusLines: ['status.openQuestion online_sales.', 'status.next status.nextAnswers'] });
    });

    // Negativkontrolle: Direktversand ohne deutschen Bestand → keine Lagerpruefung.
    it('shows no storage check when the engine returns none', async () => {
      auth.isLoggedIn = true;
      fetchSessions.mockResolvedValue([session]);
      runSearch.mockResolvedValue(result([loc('US', 'current', 'confirmed', true)]));
      renderPage('/en/results?session=s1');
      expect(await screen.findByText('VAT return')).toBeInTheDocument();
      expect(screen.queryByTestId('snapshot-storage-row')).not.toBeInTheDocument();
    });

    // "Edit answers" oeffnete ohne `?session=` einen leeren Wizard, und jedes
    // Neuladen legte dieselben Antworten als weitere Sitzung an.
    it('moves to the address of the saved session, so Edit answers has the answers of this Risk Map', async () => {
      auth.isLoggedIn = true;
      localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'US', markets: ['US'], categories: ['tax-vat'] }));
      vi.mocked(saveWizardSession).mockResolvedValueOnce('s1');
      fetchSessions.mockResolvedValue([session]);
      runSearch.mockResolvedValue(result([]));
      renderPage();
      // Zweite Suche: mit den Antworten der gespeicherten Sitzung.
      await waitFor(() => expect(runSearch).toHaveBeenCalledWith(expect.objectContaining({ details: { plannedMarkets: ['DE'] } })));
      expect(saveWizardSession).toHaveBeenCalledTimes(1);
    });

    it('stays where it is while the saved session does not belong to the account yet', async () => {
      auth.isLoggedIn = true;
      localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'US', markets: ['US'], categories: ['tax-vat'] }));
      vi.mocked(saveWizardSession).mockResolvedValueOnce('s-other');
      fetchSessions.mockResolvedValue([session]);
      runSearch.mockResolvedValue(result([]));
      renderPage();
      expect(await screen.findByText('VAT return')).toBeInTheDocument();
      await waitFor(() => expect(fetchSessions).toHaveBeenCalled());
      expect(runSearch).toHaveBeenCalledTimes(1);
    });
  });

  it('shows no storage block when storage was not asked', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'US', markets: ['US'], categories: ['tax-vat'] }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })], market_phase: { US: 'current' },
      assessment: storage({ status: 'not-asked', countries: [], confirmation: {} }, { status: 'not-asked', countries: [], confirmation: {} }, []) });
    renderPage();
    await screen.findByText('header.subtitleProfile#1');
    expect(screen.queryByTestId('storage-locations')).not.toBeInTheDocument();
  });

  it('says nothing about phases when nothing is planned', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: ['DE'], categories: ['tax-vat'] }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })], market_phase: { DE: 'current' } });
    renderPage();
    await screen.findByText('header.subtitleProfile#1');
    expect(screen.queryByTestId('market-phases')).not.toBeInTheDocument();
  });

  it('names the areas the engine added on top of the chosen ones (Variante 1)', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', categories: ['tax-vat'] }));
    runSearch.mockResolvedValue({ providers: [], laws: [
      law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true }),
      law({ id: 'data-privacy', title: 'Privacy', due: inDays(20), domain: 'DATA', focus: false }),
      law({ id: 'env-weee-registration', title: 'WEEE', due: inDays(30), domain: 'ENVIRONMENT', focus: false }),
    ] });
    renderPage();
    expect(await screen.findByText('header.subtitleChosen#1')).toBeInTheDocument();
    expect(screen.queryByText('header.subtitleProfile#1')).not.toBeInTheDocument();
  });
});

// ─── EN-Launch Schritt 2 · Treffer-Zustaende (A1 · B3 · C2) ──────────────────
// Checklist v1.0: "One active provider returns the singular one-match state,
// not 'Compare your best matches'" und "Limited coverage is distinguishable
// from broad coverage".

describe('ResultsRiskMap match states', () => {
  it('B3: one match as a guest — the singular state, the facts, no name', async () => {
    runSearch.mockResolvedValue({
      providers: [{ ...prov('a', 82), price_range: null }],
      laws: [law({ id: 'vat', title: 'VAT return' })],
    });
    renderPage();

    expect(await screen.findByText('common:states.oneProviderMatch.heading')).toBeInTheDocument();
    expect(screen.queryByText('common:states.multipleProviderMatches.heading')).not.toBeInTheDocument();
    const card = screen.getByTestId('one-match-card');
    // Kein Preis hinterlegt: das sagt die Karte, statt eine Zahl zu erfinden.
    expect(within(card).getByText('results:detail.pricingOnRequest')).toBeInTheDocument();
    expect(within(card).getByText('results:matchStates.guestCaption')).toBeInTheDocument();
    expect(within(card).queryByText('Verified Provider a')).not.toBeInTheDocument();
  });

  it('A1: several matches as a guest — the approved heading above the locked cards', async () => {
    runSearch.mockResolvedValue({ providers: [prov('a', 87), prov('b', 60)], laws: [law({ id: 'vat', title: 'VAT return' })] });
    renderPage();

    expect(await screen.findByText('common:states.multipleProviderMatches.heading')).toBeInTheDocument();
    expect(screen.getByText('common:states.multipleProviderMatches.message')).toBeInTheDocument();
    expect(screen.getAllByTestId('teaser-card')).toHaveLength(2);
  });

  it('C2: signed in with gaps — the matrix, and Request More Coverage asks per market for the missing areas', async () => {
    auth.isLoggedIn = true;
    auth.user = { email: 'alex@acme.example' };
    runSearch.mockResolvedValue({
      providers: [prov('a', 58)],
      laws: [law({ id: 'vat', title: 'VAT return' })],
      coverage: { markets: ['DE', 'NL'], areas: ['tax-vat', 'data-privacy'], covered: { DE: ['tax-vat', 'data-privacy'], NL: ['tax-vat'] } },
    });
    requestMarket.mockResolvedValue(undefined);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'common:states.limitedCoverage.heading' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'results:matchStates.matrixLabel' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'common:states.actions.requestMoreCoverage' }));
    expect(await screen.findByText('common:states.marketRequest.sent')).toBeInTheDocument();
    expect(requestMarket).toHaveBeenCalledTimes(1);
    expect(requestMarket.mock.calls[0][0]).toMatchObject({ market: 'NL', domains: ['data-privacy'], reason: 'provider_coverage', asGuest: false });
  });

  it('A1: signed in, full coverage — no "limited", the plural heading', async () => {
    auth.isLoggedIn = true;
    runSearch.mockResolvedValue({
      providers: [prov('a', 90), prov('b', 80)],
      laws: [law({ id: 'vat', title: 'VAT return' })],
      coverage: { markets: ['DE'], areas: ['tax-vat'], covered: { DE: ['tax-vat'] } },
    });
    renderPage();

    expect(await screen.findByText('common:states.multipleProviderMatches.heading')).toBeInTheDocument();
    expect(screen.queryByText('common:states.limitedCoverage.heading')).not.toBeInTheDocument();
  });
});

// ─── EN-Launch Schritt 2 · J3 "taking a little longer" ───────────────────────
// "Your answers are saved" darf nur stehen, wenn das Speichern bestaetigt ist.

describe('ResultsRiskMap delayed (J3)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: [], categories: ['tax-vat'] }));
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.removeItem('ch360_last_profile');
  });

  it('switches after ~8 s once the answers are saved', async () => {
    runSearch.mockReturnValue(new Promise(() => {}));
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'common:states.riskMapLoading.heading' });
    await act(async () => { vi.advanceTimersByTime(8100); });

    expect(await screen.findByRole('heading', { level: 1, name: 'common:states.riskMapDelayed.heading' })).toBeInTheDocument();
    expect(screen.getByText('results:delayed.saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'common:states.actions.returnToAssessment' })).toBeInTheDocument();
  });

  it('keeps loading when the save failed — "saved" would be untrue', async () => {
    vi.mocked(saveWizardSession).mockRejectedValueOnce(new Error('offline'));
    runSearch.mockReturnValue(new Promise(() => {}));
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'common:states.riskMapLoading.heading' });
    await act(async () => { vi.advanceTimersByTime(8100); });

    expect(screen.getByRole('heading', { level: 1, name: 'common:states.riskMapLoading.heading' })).toBeInTheDocument();
    expect(screen.queryByText('common:states.riskMapDelayed.heading')).not.toBeInTheDocument();
  });
});

// ─── Kein freigegebener Anbieter in einem geprueften Markt (P1 · Q1) und ─────
// begrenzte Abdeckung fuer Gaeste (S1). Entscheidungen a · c, 11.10.2026;
// Figma 3693:4040 / 3693:4131 / 3693:4204.

describe('ResultsRiskMap provider coverage from the coverage data', () => {
  const setProfile = (p: object) => localStorage.setItem('ch360_last_profile', JSON.stringify(p));
  const noCoverage = { markets: ['DE'], areas: ['tax-vat'], covered: { DE: [] as string[] } };

  it('P1: a guest sees the approved state with the guest sentence and requests the missing areas', async () => {
    setProfile({ country: 'DE', categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [], coverage: noCoverage, laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    requestMarket.mockResolvedValue(undefined);
    renderPage();

    expect(await screen.findByText('common:states.noProviderMatch.heading')).toBeInTheDocument();
    expect(screen.getByText('common:states.marketRequest.guestMessage')).toBeInTheDocument();
    // Nie der Satz mit Update-Versprechen: Gaeste bekommen keins (G2).
    expect(screen.queryByText('common:states.noProviderMatch.message')).not.toBeInTheDocument();
    expect(screen.queryByText('partners.none')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /requestThisMarket/ }));
    await waitFor(() => expect(requestMarket).toHaveBeenCalledWith({ market: 'DE', domains: ['tax-vat'], asGuest: true, locale: 'en', reason: 'provider_coverage', notify: false }));
  });

  it('Q1: with an account the provider column shows the state, the opt-in and the request', async () => {
    auth.isLoggedIn = true;
    auth.user = { email: 'jm@example.com' };
    setProfile({ country: 'DE', categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [], coverage: noCoverage, laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    requestMarket.mockResolvedValue(undefined);
    renderPage();

    expect(await screen.findByText('common:states.noProviderMatch.message')).toBeInTheDocument();
    const optIn = screen.getByRole('checkbox');
    expect(optIn).not.toBeChecked();
    fireEvent.click(optIn);
    fireEvent.click(screen.getByRole('button', { name: /requestThisMarket/ }));
    await waitFor(() => expect(requestMarket).toHaveBeenCalledWith(expect.objectContaining({ market: 'DE', domains: ['tax-vat'], reason: 'provider_coverage', notify: true, asGuest: false })));
  });

  // F2 (Canvas-Wahl A, Figma 3894:3): niemand deckt Tax & VAT ab, im Markt
  // arbeiten aber Anbieter fuer andere Bereiche. Die Luecke bleibt oben,
  // darunter ein anfangs zugeklappter Block ohne Match-Prozent.
  const outside = (key: string, areas: string[]) => {
    const { match: _m, match_tier: _t, ...rest } = prov(key, 0);
    return { ...rest, area_codes: areas };
  };

  it('F2: a guest sees providers outside the request below the gap, collapsed and without a profile link', async () => {
    setProfile({ country: 'DE', categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [], providers_outside: [outside('alpha', ['data-privacy'])], coverage: noCoverage, laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    renderPage();

    expect(await screen.findByText('common:states.noProviderMatch.heading')).toBeInTheDocument();
    const block = screen.getByTestId('outside-fit');
    const toggle = within(block).getByRole('button', { expanded: false });
    fireEvent.click(toggle);
    expect(within(block).getByText('Verified Provider alpha')).toBeInTheDocument();
    expect(within(block).queryByRole('button', { name: /outside\.viewProfile/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('teaser-card')).not.toBeInTheDocument();
  });

  it('F2: with an account "View profile" opens the profile without booking (fit=outside)', async () => {
    auth.isLoggedIn = true;
    auth.user = { email: 'jm@example.com' };
    setProfile({ country: 'DE', categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [], providers_outside: [outside('alpha', ['data-privacy'])], coverage: noCoverage, laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    const Probe = () => { const l = useLocation(); return <p data-testid="probe">{l.pathname + l.search}</p>; };
    render(
      <MemoryRouter initialEntries={['/en/results']}>
        <Routes>
          <Route path="/en/results" element={<ResultsRiskMap />} />
          <Route path="/en/p/:ref" element={<Probe />} />
        </Routes>
      </MemoryRouter>,
    );

    const block = await screen.findByTestId('outside-fit');
    fireEvent.click(within(block).getByRole('button', { expanded: false }));
    fireEvent.click(within(block).getByRole('button', { name: /outside\.viewProfile/ }));
    expect(await screen.findByTestId('probe')).toHaveTextContent('/en/p/alpha0000000?fit=outside&need=tax-vat');
  });

  it('F2: no block when someone fits', async () => {
    setProfile({ country: 'DE', categories: ['tax-vat'] });
    runSearch.mockResolvedValue({ providers: [prov('alpha', 100)], providers_outside: [], coverage: { ...noCoverage, covered: { DE: ['tax-vat'] } }, laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })] });
    renderPage();
    expect(await screen.findByText('common:states.oneProviderMatch.heading')).toBeInTheDocument();
    expect(screen.queryByTestId('outside-fit')).not.toBeInTheDocument();
  });

  it('S1: a guest with matches sees the limited-coverage matrix', async () => {
    setProfile({ country: 'DE', markets: ['NL'], categories: ['tax-vat', 'data-privacy'] });
    runSearch.mockResolvedValue({
      providers: [prov('alpha', 90), prov('beta', 70)],
      coverage: { markets: ['DE', 'NL'], areas: ['tax-vat', 'data-privacy'], covered: { DE: ['tax-vat', 'data-privacy'], NL: ['tax-vat'] } },
      laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10) })],
    });
    renderPage();

    expect(await screen.findByText('common:states.limitedCoverage.heading')).toBeInTheDocument();
    expect(screen.getAllByTestId('teaser-card')).toHaveLength(2);
    // Die Matrix-Kopfzeile: ein Platzhalter fuer die Bereichsspalte, dann je Markt eine Spalte.
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['common:states.scope.areas', 'DE', 'NL']);
  });
});

// ─── Wizard-Audit F4 (23.10.2026): eine geoeffnete Sitzung ist keine neue ─────
// Bis hierher legte jedes Oeffnen von /results?session=… das zuletzt lokal
// gespeicherte Profil als NEUE Sitzung an, und fiel das Laden der Sitzung aus,
// zeigte die Seite unter ihrer Adresse die Ergebnisse dieses fremden Profils.
describe('ResultsRiskMap · reopening a saved session', () => {
  const STALE = { country: 'IT', markets: ['IT'], categories: ['marketing-seo'] };
  beforeEach(() => {
    localStorage.setItem('ch360_last_profile', JSON.stringify(STALE));
    vi.mocked(saveWizardSession).mockClear();
  });
  afterEach(() => {
    localStorage.removeItem('ch360_last_profile');
    fetchSessions.mockReset();
  });

  it('searches with the session and saves nothing new', async () => {
    fetchSessions.mockResolvedValue([{
      id: 's1', country: 'NL', markets: ['NL'], categories: ['data-privacy'], label: 'Netherlands',
      answers: null, status: 'active', risk_summary: null,
      created_at: '2026-09-01T00:00:00Z', updated_at: '2026-09-01T00:00:00Z',
    }]);
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage('/en/results?session=s1');

    await waitFor(() => expect(runSearch).toHaveBeenCalled());
    expect(runSearch.mock.calls.at(-1)?.[0]).toMatchObject({ country: 'NL', markets: ['NL'] });
    expect(saveWizardSession).not.toHaveBeenCalled();
  });

  it('D9: searches with the stored answers, while markets and areas come from the columns', async () => {
    const details = { situation: 'existing', offering: ['physical'], establishment: ['NL'], stock: [], eprProducts: ['electronics'], packaging: [] };
    fetchSessions.mockResolvedValue([{
      id: 's1', country: 'NL', markets: ['NL'], categories: ['data-privacy'], label: 'Netherlands',
      // Veraltete Maerkte in den Antworten duerfen die Spalten nicht ueberschreiben.
      answers: { businessTypeNote: 'D2C e-commerce', markets: ['IT'], categories: ['marketing-seo'], details },
      status: 'active', risk_summary: null,
      created_at: '2026-09-01T00:00:00Z', updated_at: '2026-09-01T00:00:00Z',
    }]);
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage('/en/results?session=s1');

    await waitFor(() => expect(runSearch).toHaveBeenCalled());
    expect(runSearch.mock.calls.at(-1)?.[0]).toMatchObject({
      country: 'NL', markets: ['NL'], categories: ['data-privacy'], businessTypeNote: 'D2C e-commerce', details,
    });
  });

  it('fails openly when the session cannot be loaded — no stale profile in its place', async () => {
    fetchSessions.mockRejectedValue(new Error('offline'));
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage('/en/results?session=s1');

    expect(await screen.findByText('common:states.riskMapFailed.heading')).toBeInTheDocument();
    expect(runSearch).not.toHaveBeenCalledWith(expect.objectContaining({ country: 'IT' }));
    expect(saveWizardSession).not.toHaveBeenCalled();
  });
});

// ─── 5A (Canvas-Wahl 28.11.2026): "More information needed" je Bereich ─────
// Ersetzt den Seitenhinweis 5B. Ein Bereich erscheint nur, wenn eine Frage des
// heutigen Wizards dort etwas klaert; der Knopf oeffnet genau diese Frage.
describe('ResultsRiskMap · More information needed per area (5A)', () => {
  const physical = law({ id: 'prod-safety', title: 'Product safety', domain: 'product-compliance', state: 'likely', evidence: { supports: ['consumer_sales'], decides: ['physical_goods'] } });
  const vat = law({ id: 'vat-oss', title: 'OSS return', domain: 'tax-vat', state: 'likely', evidence: { supports: [], decides: ['consumer_sales'] } });
  const settled = law({ id: 'gdpr', title: 'GDPR record', domain: 'data-privacy', state: 'confirmed', evidence: { supports: ['consumer_sales'], decides: [] } });
  beforeEach(() => localStorage.clear());

  it('a guest sees one state per area that a wizard question settles — not for settled areas', async () => {
    // Die Fachfragen der Bereiche sind beantwortet — sonst stuende dort zuerst ihr Hinweis.
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: ['DE'], categories: ['product-compliance', 'tax-vat', 'data-privacy'], details: { domainAnswers: { R01: ['not_sure'], T01: ['not_sure'], D01: ['not_sure'] } } }));
    runSearch.mockResolvedValue({ providers: [], laws: [physical, vat, settled] });
    renderPage();
    expect(await screen.findByText('Product safety')).toBeInTheDocument();
    expect(screen.getAllByText('common:states.moreInfoNeeded.heading')).toHaveLength(2);
    // Die Bereichsnamen stehen auch im Block "gewuenschte Unterstuetzung" — gezaehlt wird im Hinweis.
    const hints = within(screen.getByTestId('area-info-needed'));
    expect(hints.getByText('userws:domain.productCompliance')).toBeInTheDocument();
    expect(hints.getByText('userws:domain.taxVat')).toBeInTheDocument();
    expect(hints.queryByText('userws:domain.dataPrivacy')).not.toBeInTheDocument();
  });

  it('"Do This Later" folds the area to one line that keeps the way to the question', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: ['DE'], categories: ['product-compliance'], details: { domainAnswers: { R01: ['not_sure'], T01: ['not_sure'], D01: ['not_sure'] } } }));
    runSearch.mockResolvedValue({ providers: [], laws: [physical] });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'common:states.actions.doThisLater' }));
    expect(screen.queryByText('common:states.moreInfoNeeded.heading')).not.toBeInTheDocument();
    expect(screen.getByText('areaHint.later#1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'common:states.actions.answerQuestions' })).toBeInTheDocument();
  });

  // Fachfragen (Question Bank, Build 1): Ist in einem gewaehlten Bereich die
  // Leistungsfrage offen, fuehrt "Answer Questions" zu IHR — nicht zu einer
  // allgemeinen Frage — und die Copy verspricht keine genauere Pruefung.
  it('an area whose service question is open asks for it first and opens that question', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: ['DE'], categories: ['legal-advisory', 'tax-vat'], details: { domainAnswers: { T01: ['not_sure'] } } }));
    runSearch.mockResolvedValue({ providers: [], laws: [vat] });
    const Probe = () => { const l = useLocation(); return <p data-testid="probe">{l.pathname + l.search}</p>; };
    render(
      <MemoryRouter initialEntries={['/en/results']}>
        <Routes>
          <Route path="/en/results" element={<ResultsRiskMap />} />
          <Route path="/en/wizard" element={<Probe />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('areaHint.serviceTitle')).toBeInTheDocument();
    expect(screen.getByText('areaHint.service#1')).toBeInTheDocument();
    expect(screen.getByText('areaHint.serviceNote')).toBeInTheDocument();
    // Tax: Fachfrage beantwortet → dort steht wieder der Hinweis zur allgemeinen Frage.
    expect(screen.getAllByText('common:states.moreInfoNeeded.heading')).toHaveLength(1);
    fireEvent.click(screen.getAllByRole('button', { name: 'common:states.actions.answerQuestions' })[0]);
    expect(await screen.findByTestId('probe')).toHaveTextContent('/en/wizard?refine=1&step=q_J01');
  });

  it('offers to add an area outside the selection, and only on the user\'s click', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: ['DE'], categories: ['tax-vat'], details: { domainAnswers: { T01: ['not_sure'] } } }));
    runSearch.mockResolvedValue({ providers: [], laws: [
      law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true }),
      law({ id: 'data-privacy', title: 'Privacy', due: inDays(20), domain: 'DATA', focus: false }),
    ] });
    const Probe = () => { const l = useLocation(); return <p data-testid="probe">{l.pathname + l.search}</p>; };
    render(
      <MemoryRouter initialEntries={['/en/results']}>
        <Routes>
          <Route path="/en/results" element={<ResultsRiskMap />} />
          <Route path="/en/wizard" element={<Probe />} />
        </Routes>
      </MemoryRouter>,
    );
    const block = within(await screen.findByTestId('add-areas'));
    // Nur der Bereich ausserhalb der Auswahl, nicht der gewaehlte.
    expect(block.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(block.getByRole('button'));
    expect(await screen.findByTestId('probe')).toHaveTextContent('/en/wizard?refine=1&add=data-privacy');
  });

  // "I'm not sure what I need": kein Bereich gewaehlt. Die Karte nennt die
  // Antworten als Grundlage und bietet genau die Bereiche an, aus denen der
  // Server allgemeine Zeilen weggelassen hat.
  it('without a chosen area: titles the card after the answers and offers the held-back areas', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: ['DE'], categories: [], details: { helpIdentify: true } }));
    runSearch.mockResolvedValue({
      providers: [],
      laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })],
      laws_basis: 'answers', laws_held_back: 2,
      laws_held_back_in: [{ id: 'data-privacy', domain: 'DATA' }, { id: 'data-dsar', domain: 'DATA' }],
    });
    renderPage();
    const chosen = await screen.findByTestId('section-chosen');
    expect(chosen).toHaveTextContent('sections.fromAnswers.title');
    expect(chosen).not.toHaveTextContent('sections.chosen.title');
    const block = screen.getByTestId('add-areas');
    expect(block).toHaveAttribute('data-basis', 'answers');
    expect(block).toHaveTextContent('addArea.fromAnswers.title');
    // Zwei weggelassene Zeilen desselben Bereichs: ein Knopf.
    expect(within(block).getAllByRole('button')).toHaveLength(1);
  });

  it('with chosen areas the response without a basis reads as "what you chose"', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: ['DE'], categories: ['tax-vat'], details: {} }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })] });
    renderPage();
    expect(await screen.findByTestId('section-chosen')).toHaveTextContent('sections.chosen.title');
  });

  it('shows no "add an area" block when every area with rows is chosen', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: ['DE'], categories: ['tax-vat'], details: { domainAnswers: { T01: ['not_sure'] } } }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return', due: inDays(10), domain: 'TAX', focus: true })] });
    renderPage();
    await screen.findByTestId('requested-support');
    expect(screen.queryByTestId('add-areas')).not.toBeInTheDocument();
  });

  it('shows the support the user asked for as their own statement, with "Not sure" kept open', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify({ country: 'DE', markets: ['DE'], categories: ['tax-vat'], details: { domainAnswers: { T01: ['returns_and_ongoing_support'], T02: ['@DE'], T03: ['vat_gst'], TX_schemes: ['none_of_these'], T05: ['not_sure'] } } }));
    runSearch.mockResolvedValue({ providers: [], laws: [settled] });
    renderPage();
    const block = await screen.findByTestId('requested-support');
    expect(within(block).getByText('home:wizard.cards.q_T01_returns_and_ongoing_support.title')).toBeInTheDocument();
    expect(within(block).getByText('home:wizard.cards.q_T03_vat_gst.title')).toBeInTheDocument();
    expect(within(block).getByText(/^support\.open/)).toBeInTheDocument();
    expect(screen.queryByText('areaHint.serviceTitle')).not.toBeInTheDocument();
  });

  // Angemeldete sehen die Sitzungsansicht (SessionSnapshot). Seit 10.12.2026
  // stehen die offenen Fachfragen und die gewuenschte Unterstuetzung auch dort.
  it('the signed-in snapshot shows open service questions and the requested support', async () => {
    auth.isLoggedIn = true;
    fetchSessions.mockResolvedValue([{
      id: 's1', country: 'DE', markets: ['DE'], categories: ['tax-vat', 'legal-advisory'], label: 'Germany',
      answers: { details: { domainAnswers: { T01: ['review_and_advice'] } } }, status: 'active', risk_summary: null,
      created_at: '2026-09-01T00:00:00Z', updated_at: '2026-09-01T00:00:00Z',
    }]);
    runSearch.mockResolvedValue({ providers: [], laws: [settled] });
    renderPage('/en/results?session=s1');
    expect(await screen.findAllByText('areaHint.serviceTitle')).toHaveLength(2);
    const block = screen.getByTestId('requested-support');
    expect(within(block).getByText('home:wizard.cards.q_T01_review_and_advice.title')).toBeInTheDocument();
  });
});

// ─── Buchungen nur angemeldet (09.11.2026) ───────────────────────────────────
// Ein Gast hat keine Termine; die Anfrage lief trotzdem und endete in 401.
describe('ResultsRiskMap bookings', () => {
  it('a guest does not ask for bookings', async () => {
    loadBookingsByKey.mockClear();
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage();
    await screen.findAllByText(/./);
    expect(loadBookingsByKey).not.toHaveBeenCalled();
  });
  it('a signed-in user does', async () => {
    loadBookingsByKey.mockClear();
    auth.isLoggedIn = true;
    runSearch.mockResolvedValue({ providers: [], laws: [] });
    renderPage();
    await waitFor(() => expect(loadBookingsByKey).toHaveBeenCalled());
  });
});

// ─── "What you asked" (Fachpruefung, 18.12.2026) ─────────────────────────────
describe('ResultsRiskMap · What you asked', () => {
  afterEach(() => localStorage.removeItem('ch360_last_profile'));
  const base = { country: 'DE', markets: ['DE'], categories: ['tax-vat'] };
  it('Gast-Map zeigt Frage und Orientierung, wenn der Einstieg ueber den Freitext kam', async () => {
    const question = 'Our accountant stopped doing our Dutch VAT returns. Can someone take over?';
    localStorage.setItem('ch360_last_profile', JSON.stringify({ ...base, freeText: { question, intent: { area: 'tax-vat', countries: ['NL'], service: { key: 'vat_returns', answers: { T01: ['returns_and_ongoing_support'], T03: ['vat_gst'] }, countryCard: 'T02' }, context: ['changing_providers'] } } }));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return' })] });
    renderPage();
    expect(await screen.findByTestId('what-you-asked')).toBeInTheDocument();
    expect(screen.getByTestId('what-you-asked-question')).toHaveTextContent(question);
  });
  it('direkter Wizard-Einstieg ohne Freitext: kein Abschnitt', async () => {
    localStorage.setItem('ch360_last_profile', JSON.stringify(base));
    runSearch.mockResolvedValue({ providers: [], laws: [law({ id: 'vat', title: 'VAT return' })] });
    renderPage();
    await screen.findByText('VAT return');
    expect(screen.queryByTestId('what-you-asked')).not.toBeInTheDocument();
  });
});
