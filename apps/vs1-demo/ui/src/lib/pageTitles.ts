// ─── Seitentitel fuer alles, was NICHT im oeffentlichen Manifest steht ────────
// lib/publicRoutes.ts fuehrt nur die indexierbaren Seiten; sie bekommen Titel,
// Beschreibung, canonical und hreflang (hooks/useSeo.ts). Alles andere — Login,
// Wizard, Risk Map, die drei Arbeitsbereiche — hatte bis zum 29.11.2026 gar
// keinen Titel: 47 von 70 Routen hiessen im Tab „CompliHub360", und wer von
// einer oeffentlichen Seite kam, trug deren Titel weiter (der Login-Tab hiess
// „Pricing · CompliHub360").
//
// Diese Liste gibt nur den Namen im Tab. Bewusst KEIN canonical, kein hreflang,
// keine Beschreibung: das sind Seiten mit Zustand je Besucher oder hinter dem
// Login, die niemand indexieren soll.
//
// Reihenfolge zaehlt: der erste Treffer gewinnt, das Genauere steht oben.
// Der Pfad ist der Teil hinter /:locale, ohne fuehrenden Schraegstrich.

export type PageTitle =
  /** common:pageTitles.<key> */
  | { key: string }
  /** Arbeitsbereich je Bereich: der Name des Bereichs aus common:compliance.<slug>.title */
  | { area: string }
  /** Admin: fest englisch, wie die Navigation der AdminShell. */
  | { literal: string };

const RULES: Array<[RegExp, (m: RegExpMatchArray) => PageTitle]> = [
  [/^contact$/, () => ({ key: 'contact' })],
  [/^search$/, () => ({ key: 'search' })],
  [/^wizard(\/.*)?$/, () => ({ key: 'wizard' })],
  [/^results$/, () => ({ key: 'results' })],

  [/^login$/, () => ({ key: 'login' })],
  [/^auth\/callback$/, () => ({ key: 'login' })],
  [/^register$/, () => ({ key: 'register' })],
  [/^verify-email$/, () => ({ key: 'verifyEmail' })],
  [/^reset-password$/, () => ({ key: 'resetPassword' })],
  [/^beta-agreement$/, () => ({ key: 'betaAgreement' })],

  [/^provider-apply$/, () => ({ key: 'providerApply' })],
  [/^provider-intake$/, () => ({ key: 'providerApply' })],
  [/^provider-invite$/, () => ({ key: 'providerOnboarding' })],
  [/^provider\/(action|confirm-email)$/, () => ({ key: 'forProviders' })],

  // Anbieterprofil: der Titel nennt NIE den Anbieter. Vor der Buchung ist er
  // ein Pseudonym (ADR-0004), und ein Tab-Titel landet im Verlauf.
  [/^p\/[^/]+\/schedule$/, () => ({ key: 'bookAppointment' })],
  [/^p\/[^/]+$/, () => ({ key: 'providerProfile' })],

  [/^dashboard$/, () => ({ key: 'dashboard' })],
  [/^dashboard\/sessions$/, () => ({ key: 'riskMaps' })],
  [/^dashboard\/(termine|booking\/[^/]+)$/, () => ({ key: 'appointments' })],
  [/^dashboard\/workbench\/([^/]+)$/, (m) => ({ area: m[1] })],
  [/^dashboard\/notifications$/, () => ({ key: 'notifications' })],
  [/^dashboard\/account$/, () => ({ key: 'account' })],
  [/^dashboard\/saved-providers$/, () => ({ key: 'savedProviders' })],
  [/^dashboard\/alerts$/, () => ({ key: 'alerts' })],
  [/^dashboard\/calendar$/, () => ({ key: 'calendar' })],
  [/^dashboard\/library$/, () => ({ key: 'library' })],

  [/^provider-dashboard\/overview$/, () => ({ key: 'providerOverview' })],
  [/^provider-dashboard\/termine$/, () => ({ key: 'appointments' })],
  [/^provider-dashboard\/performance$/, () => ({ key: 'providerPerformance' })],
  [/^provider-dashboard\/coverage$/, () => ({ key: 'providerCoverage' })],
  [/^provider-dashboard\/billing$/, () => ({ key: 'providerBilling' })],
  [/^provider-dashboard\/subscription$/, () => ({ key: 'providerPlan' })],
  [/^provider-dashboard\/settings$/, () => ({ key: 'providerSettings' })],
  [/^provider-dashboard\/notifications$/, () => ({ key: 'notifications' })],
  [/^provider-dashboard\/application$/, () => ({ key: 'providerApplication' })],
  [/^provider-dashboard\/verification$/, () => ({ key: 'providerVerification' })],

  [/^admin$/, () => ({ literal: 'Today · Admin' })],
  [/^admin\/finance$/, () => ({ literal: 'Finance · Admin' })],
  [/^admin\/leads$/, () => ({ literal: 'Leads · Admin' })],
  [/^admin\/demand$/, () => ({ literal: 'Demand · Admin' })],
  [/^admin\/supply$/, () => ({ literal: 'Supply · Admin' })],
  [/^admin\/quality$/, () => ({ literal: 'Quality & trust · Admin' })],
  [/^admin\/system$/, () => ({ literal: 'System · Admin' })],
  [/^admin\/privacy$/, () => ({ literal: 'Privacy & AI · Admin' })],
  [/^admin\/audit$/, () => ({ literal: 'Audit · Admin' })],
  [/^admin\/providers(\/[^/]+)?$/, () => ({ literal: 'Providers · Admin' })],
  [/^admin\/applications$/, () => ({ literal: 'Applications · Admin' })],
  [/^admin\/api-access$/, () => ({ literal: 'API access · Admin' })],
];

/** Der Titel einer nicht-oeffentlichen Route, oder null, wenn die Liste sie nicht kennt. */
export function pageTitleFor(path: string): PageTitle | null {
  for (const [re, make] of RULES) {
    const m = path.match(re);
    if (m) return make(m);
  }
  return null;
}

/** Alle Schluessel, die die Liste aus common:pageTitles liest — fuer den Waechter-Test. */
export const PAGE_TITLE_KEYS: string[] = [
  ...new Set(
    RULES.map(([, make]) => make(['', 'x'] as unknown as RegExpMatchArray)).flatMap((t) => ('key' in t ? [t.key] : [])),
  ),
];

export const SITE_NAME = 'CompliHub360';
