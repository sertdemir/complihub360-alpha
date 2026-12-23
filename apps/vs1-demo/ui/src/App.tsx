import { SessionExpiryWatcher } from "./components/auth/SessionExpiryWatcher";
import { LegacyPartnerRedirect } from "./components/routing/LegacyPartnerRedirect";
import { lazy, Suspense, useEffect } from "react";
import { trackPageview, trackScrollDepth } from "./lib/analytics";
import { useSeo } from "./hooks/useSeo";
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate, useParams, Navigate, Outlet } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supportedLngs } from "./i18n/config";
import { SiteHeader } from "./components/layout/SiteHeader";
import { BuildTag } from './components/layout/BuildTag';
import { AccountSwitcher } from "./components/shared/AccountSwitcher";
import { HomePage } from "./pages/HomePage";
import { PlatformPage } from "./pages/PlatformPage";
import { SolutionsPage } from "./pages/SolutionsPage";
import { ComplianceAreasPage } from "./pages/ComplianceAreasPage";
import { ComplianceAreaPage } from "./pages/ComplianceAreaPage";
import { HowItWorksPage } from "./pages/HowItWorksPage";
import { PricingPage } from "./pages/PricingPage";
import { MarketsIndexPage, MarketPage } from "./pages/MarketsPage";
import { ResultsRiskMap } from "./pages/ResultsRiskMap";
import { SearchResultPage } from "./pages/SearchResultPage";
import { ResourcesPage } from "./pages/ResourcesPage";
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { AiGovernancePage } from "./pages/AiGovernancePage";
import { PrivacyPage, ImprintPage, CookiePage } from "./pages/legal/LegalPages";
// Beta-Vereinbarung (Canvas-Wahl 1A · 2A · 3A+3C, 22.10.2026): /terms zeigt in der
// geschlossenen Beta das Blatt; die AGB-Entwurfsseite (TermsPage) wartet auf den Launch.
const BetaAgreementPage = lazy(() => import("./pages/legal/BetaAgreementPage").then((m) => ({ default: m.BetaAgreementPage })));
const BetaAgreementStepPage = lazy(() => import("./pages/auth/BetaAgreementStepPage").then((m) => ({ default: m.BetaAgreementStepPage })));
const AccountPage = lazy(() => import("./pages/user/AccountPage").then((m) => ({ default: m.AccountPage })));

// Rollen-Bereiche werden nachgeladen, nicht mitgeliefert. Bis 20.08. steckte
// der komplette Admin-, Provider-, User-, Auth- und Onboarding-Code im selben
// Chunk wie die Marketing-Seiten: wer /de/imprint aufrief, lud die
// Partner-Abrechnung und das Admin-Cockpit mit. Die Cockpit-Seiten liegen
// je Bereich in eigenen Chunks und bleiben damit ebenfalls aus
// dem Einstiegs-Chunk. Die Suspense-Grenze steht in main.tsx.
const AdminTodayPage = lazy(() => import("./pages/admin/cockpit/TodayPage").then((m) => ({ default: m.TodayPage })));
const AdminFinancePage = lazy(() => import("./pages/admin/cockpit/FinancePage").then((m) => ({ default: m.FinancePage })));
const AdminLeadsPage = lazy(() => import("./pages/admin/cockpit/LeadsPage").then((m) => ({ default: m.LeadsPage })));
const AdminDemandPage = lazy(() => import("./pages/admin/cockpit/DemandPage").then((m) => ({ default: m.DemandPage })));
const AdminSupplyPage = lazy(() => import("./pages/admin/cockpit/SupplyPage").then((m) => ({ default: m.SupplyPage })));
const AdminQualityPage = lazy(() => import("./pages/admin/cockpit/QualityPage").then((m) => ({ default: m.QualityPage })));
const AdminSystemPage = lazy(() => import("./pages/admin/cockpit/SystemPage").then((m) => ({ default: m.SystemPage })));
const AdminPrivacyPage = lazy(() => import("./pages/admin/cockpit/PrivacyPage").then((m) => ({ default: m.PrivacyPage })));
const AdminAuditPage = lazy(() => import("./pages/admin/cockpit/AuditPage").then((m) => ({ default: m.AuditPage })));
const ProviderMagicActionPage = lazy(() => import("./pages/provider/ProviderMagicActionPage").then((m) => ({ default: m.ProviderMagicActionPage })));
const ConfirmEmailPage = lazy(() => import("./pages/provider/ConfirmEmailPage").then((m) => ({ default: m.ConfirmEmailPage })));
const OverviewPage = lazy(() => import("./pages/provider/OverviewPage").then((m) => ({ default: m.OverviewPage })));
const LeadsPage = lazy(() => import("./pages/provider/LeadsPage").then((m) => ({ default: m.LeadsPage })));
const PerformancePage = lazy(() => import("./pages/provider/PerformancePage").then((m) => ({ default: m.PerformancePage })));
const CoveragePage = lazy(() => import("./pages/provider/CoveragePage").then((m) => ({ default: m.CoveragePage })));
const BillingPage = lazy(() => import("./pages/provider/BillingPage").then((m) => ({ default: m.BillingPage })));
const SubscriptionPage = lazy(() => import("./pages/provider/SubscriptionPage").then((m) => ({ default: m.SubscriptionPage })));
const SettingsPage = lazy(() => import("./pages/provider/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const NotificationsPage = lazy(() => import("./pages/provider/NotificationsPage").then((m) => ({ default: m.NotificationsPage })));
const ApplicationPage = lazy(() => import("./pages/provider/ApplicationPage").then((m) => ({ default: m.ApplicationPage })));
const VerificationPage = lazy(() => import("./pages/provider/VerificationPage").then((m) => ({ default: m.VerificationPage })));
const AdminProvidersPage = lazy(() => import("./pages/admin/AdminProvidersPage").then((m) => ({ default: m.AdminProvidersPage })));
const AdminProviderReviewPage = lazy(() => import("./pages/admin/AdminProviderReviewPage").then((m) => ({ default: m.AdminProviderReviewPage })));
const AdminApplicationsPage = lazy(() => import("./pages/admin/AdminApplicationsPage").then((m) => ({ default: m.AdminApplicationsPage })));
const ProviderInvitePage = lazy(() => import("./pages/onboarding/ProviderInvitePage").then((m) => ({ default: m.ProviderInvitePage })));
const AdminApiAccessPage = lazy(() => import("./pages/admin/AdminApiAccessPage").then((m) => ({ default: m.AdminApiAccessPage })));
// Canvas-Wahl L3-A (28.11.2026): Konten ohne Passwort bekommen im
// Unternehmens-Bereich das Angebot, eins festzulegen. Lazy, weil es fuer
// fast alle Besuche nichts zeigt.
const SetPasswordPrompt = lazy(() => import("./components/user/SetPasswordPrompt").then((m) => ({ default: m.SetPasswordPrompt })));
const UserHomePage = lazy(() => import("./pages/user/UserHomePage").then((m) => ({ default: m.UserHomePage })));
const SessionsPage = lazy(() => import("./pages/user/SessionsPage").then((m) => ({ default: m.SessionsPage })));
const TerminePage = lazy(() => import("./pages/user/TerminePage").then((m) => ({ default: m.TerminePage })));
const BookingConfirmedPage = lazy(() => import("./pages/user/BookingConfirmedPage").then((m) => ({ default: m.BookingConfirmedPage })));
import { ProviderDetailPage } from "./pages/ProviderDetailPage";
import { ProviderSchedulePage } from "./pages/ProviderSchedulePage";
const DomainPage = lazy(() => import("./pages/user/DomainPage").then((m) => ({ default: m.DomainPage })));
const UserNotificationsPage = lazy(() => import("./pages/user/UserNotificationsPage").then((m) => ({ default: m.UserNotificationsPage })));
const ComingSoonPage = lazy(() => import("./pages/user/ComingSoonPage").then((m) => ({ default: m.ComingSoonPage })));
const SavedProvidersPage = lazy(() => import("./pages/user/SavedProvidersPage").then((m) => ({ default: m.SavedProvidersPage })));
// Wizard Shell Steps
// Individualized Category Wizards
// Auth
const LoginPage = lazy(() => import("./pages/auth/LoginPage").then((m) => ({ default: m.LoginPage })));
const ProviderIntakePage = lazy(() => import("./pages/onboarding/ProviderIntakePage").then((m) => ({ default: m.ProviderIntakePage })));
const RegisterPage = lazy(() => import("./pages/auth/RegisterPage").then((m) => ({ default: m.RegisterPage })));
const PartnerApplyPage = lazy(() => import("./pages/PartnerApplyPage").then((m) => ({ default: m.PartnerApplyPage })));
const EmailVerificationPage = lazy(() => import("./pages/auth/EmailVerificationPage").then((m) => ({ default: m.EmailVerificationPage })));
const AuthCallbackPage = lazy(() => import("./pages/auth/AuthCallbackPage").then((m) => ({ default: m.AuthCallbackPage })));
const ResetPasswordPage = lazy(() => import("./pages/auth/ResetPasswordPage").then((m) => ({ default: m.ResetPasswordPage })));
import { AuthGuard } from "./components/auth/AuthGuard";
import { ResultsBetaGate } from "./components/auth/ResultsBetaGate";
import { AnimatedWizard } from "./components/home/AnimatedWizard";
import { domainStepsFor, enableTestCards } from "./components/home/wizardDomainCards";
import { useAuthStore as useAuthStoreForTestCards } from "./store/useAuthStore";
import { RULE_PREVIEW_BUILD, isTestAccount } from "./lib/rulePreview";

// Testfragen im Wizard (Fachpruefung 22.12.2026): nur in einem Test-Build und
// nur fuer ein gekennzeichnetes Testkonto — dieselbe Grenze wie das Matching.
enableTestCards(() => RULE_PREVIEW_BUILD && isTestAccount(useAuthStoreForTestCards.getState().user));
import { profileFromFreeText, type FreeTextRecord } from "./lib/freeTextIntent";
import { useAccountLanguage } from "./lib/accountLanguage";
import { WizardDrawerProvider } from "./components/user/WizardDrawer";

// Full-view assessment (/:locale/wizard, Figma 1705:262 light + · Dark): the
// hero CTA opens the SAME 4-step wizard as the Entry-Door section, but as a
// dedicated full page (own topbar, no marketing header). The old pre-gate /
// category flows stay retired.
function WizardRoutes() {
    const navigate = useNavigate();
    const location = useLocation();
    const { i18n } = useTranslation();
    const locale = i18n.resolvedLanguage || 'en';
    // C6 "Refine existing": ?refine=1 pre-fills from the last saved profile and
    // opens on the Review step (edit from there). Fresh run otherwise.
    const params = new URLSearchParams(location.search);
    const refine = params.get('refine') === '1';
    const savedProfile = (() => {
        if (!refine) return undefined;
        try { return JSON.parse(localStorage.getItem('ch360_last_profile') || 'null') ?? undefined; }
        catch { return undefined; }
    })();
    // ?add=<bereich> — "Bereich hinzufuegen" an der Risk Map: der Wizard oeffnet
    // mit dem Bereich in der Auswahl und dessen erster Fachfrage. Gespeichert
    // wird erst, wenn der Nutzer dort bestaetigt. Unbekannte Werte: ignoriert.
    const add = params.get('add');
    // EPR fragt vor der Leistungsfrage Produkte und Verpackung; dort beginnt
    // der Bereich, und der Wizard fuehrt von da regulaer weiter.
    const addStep = savedProfile && add && domainStepsFor(add, new Set()).length
        ? (add === 'product-packaging' ? 'eprProducts' : domainStepsFor(add, new Set())[0])
        : undefined;
    const initialProfile = savedProfile && addStep
        ? { ...savedProfile, categories: [...new Set([...(savedProfile.categories ?? []), add])] }
        : savedProfile;
    // ?market=DE — a market page's CTA already knows its market, so the wizard
    // must not reopen with the country question that page just answered. The
    // code is validated inside AnimatedWizard; unknown values start normally.
    const market = params.get('market');
    // Freitext-Einstieg (Fachpruefung, 18.12.2026): Die Antwortseite reicht die
    // Frage und das Verstandene herein. Der Wizard beginnt wie immer bei
    // Business; nur Felder, die es schon gibt (Bereich, Leistung, Land der
    // Unterstuetzung), stehen als aenderbare Vorschlaege drin. Die Frage reist
    // im Profil mit (`freeText`) in die Risk Map — auch bei "refine".
    const freeTextIn = (location.state as { freeText?: FreeTextRecord } | null)?.freeText;
    const freeText: FreeTextRecord | undefined = freeTextIn ?? savedProfile?.freeText;
    const freeTextProfile = freeTextIn && !savedProfile ? profileFromFreeText(freeTextIn.intent) : undefined;
    return (
        <AnimatedWizard
            spacious
            interactive
            initialProfile={initialProfile ?? freeTextProfile}
            initialMarkets={market ? market.split(',') : undefined}
            initialStep={addStep ?? params.get('step') ?? (freeTextProfile ? 'situation' : undefined)}
            freeTextSuggested={freeTextProfile ? freeTextIn!.intent : undefined}
            onComplete={(profile) => navigate(`/${locale}/results`, { state: { searchProfile: freeText ? { ...profile, freeText } : profile } })}
            className="min-h-screen !rounded-none !border-0"
        />
    );
}

// v2 cleanup: legacy v0 dashboard screens were removed — any unknown
// dashboard/* URL now redirects into the current shell instead of falling
// back to the old light-mode fixtures.
function LocaleRedirect({ to }: { to: string }) {
    const { locale } = useParams();
    const base = `/${locale || 'en'}`;
    return <Navigate to={to ? `${base}/${to}` : base} replace />;
}

// Anfragen → Termine-Reiter (Canvas-Wahl 1C, 2026-09-01). Bestehende
// Parameter (?thread=… aus Glocke und Suche) reisen mit.
function RequestsRedirect() {
    const { locale } = useParams();
    const params = new URLSearchParams(useLocation().search);
    params.set('tab', 'anfragen');
    return <Navigate to={`/${locale || 'en'}/dashboard/termine?${params.toString()}`} replace />;
}

function RootRedirect() {
    const { i18n } = useTranslation();
    return <Navigate to={`/${i18n.resolvedLanguage || 'en'}`} replace />;
}

function LocaleLayout() {
    const { locale } = useParams();
    const { i18n } = useTranslation();
    useAccountLanguage(locale && supportedLngs.includes(locale) ? locale : undefined);

    useEffect(() => {
        if (!locale || !supportedLngs.includes(locale)) return;
        if (i18n.resolvedLanguage !== locale) {
            i18n.changeLanguage(locale);
        }
        // index.html ships lang="en". Without this every locale claimed to be
        // English: screen readers spoke German legal copy with English phonetics
        // (WCAG 3.1.1), and MarketsDrawer reads this attribute to build the
        // magic-link return URL — so every signup returned to /en/results.
        document.documentElement.lang = locale;
    }, [locale, i18n]);

    if (!locale || !supportedLngs.includes(locale)) {
        return <Navigate to={`/${i18n.resolvedLanguage || 'en'}`} replace />;
    }

    return <Outlet />;
}

function SkipToContent() {
    const { t } = useTranslation('common');
    return (
        <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-xl focus:bg-action focus:px-4 focus:py-2 focus:text-[15px] focus:font-semibold focus:text-fg-on-action focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-stroke-focus"
        >
            {t('a11y.skipToContent', { defaultValue: 'Skip to content' })}
        </a>
    );
}

function AppContent() {
    const location = useLocation();

    // Titel, Description, Canonical, hreflang und Open Graph — zentral statt je
    // Seite, damit eine neue Route ihren Kopf aus lib/publicRoutes.ts bekommt.
    useSeo();

    // Page view per route change. We send it ourselves (index.html loads
    // script.manual.js) so the address never carries an identifier, a query or
    // a hash — see lib/analytics.ts. Deferred by a tick: a route that redirects
    // at once (<Navigate replace />) is cleaned up before the timer fires and
    // is not counted as a page.
    useEffect(() => {
        const timer = window.setTimeout(() => trackPageview(location.pathname), 0);
        return () => window.clearTimeout(timer);
    }, [location.pathname]);

    // Scroll depth per page view. Re-armed on every navigation so the milestones
    // are per page, not per session; a no-op unless Plausible is configured.
    useEffect(() => trackScrollDepth(location.pathname), [location.pathname]);

    return (
        <>
            {/* Bypass Blocks (WCAG 2.4.1). Bis 20.08. gab es auf KEINER Seite einen
                Weg an den ~10 Kopfzeilen-Links vorbei, und fuenf Seiten hatten
                nicht einmal ein <main>, an dem eine Landmark-Navigation greifen
                koennte. Das Ziel ist deshalb ein eigener Anker direkt vor den
                Routen — der funktioniert unabhaengig davon, was die Seite selbst
                fuer eine Struktur mitbringt. tabIndex={-1} macht ihn
                fokussierbar, ohne ihn in die Tab-Reihenfolge zu haengen. */}
            <SkipToContent />
            <SiteHeader />
            <BuildTag />
            <SessionExpiryWatcher />
            <div id="main-content" tabIndex={-1} className="outline-none">
            <Routes location={location}>
                <Route path="/:locale" element={<LocaleLayout />}>
                    {/* Public pages */}
                    {/* Index = User/Entrepreneur landing (HomePage). */}
                    <Route index element={<HomePage />} />
                    <Route path="countries" element={<LocaleRedirect to="markets" />} />  {/* /countries wurde 2026-08-18 in /markets zusammengeführt; Redirect erhält die Bestands-URL */}
                    <Route path="platform" element={<PlatformPage />} />
                    <Route path="solutions" element={<SolutionsPage />} />
                    <Route path="compliance" element={<ComplianceAreasPage />} />
                    <Route path="compliance/:area" element={<ComplianceAreaPage />} />
                    <Route path="how-it-works" element={<HowItWorksPage />} />
                    <Route path="pricing" element={<PricingPage />} />
                    <Route path="markets" element={<MarketsIndexPage />} />
                    <Route path="markets/:code" element={<MarketPage />} />
                    <Route path="resources" element={<ResourcesPage />} />
                    <Route path="about" element={<AboutPage />} />
                    <Route path="ai-governance" element={<AiGovernancePage />} />
                    {/* Kontakt UND Support: beide Footer-Eintraege zeigen hierher,
                        die Seite sortiert nach Anliegen statt nach Abteilung. */}
                    <Route path="contact" element={<ContactPage />} />
                    {/* Eingeloggt und ohne geltende Beta-Vereinbarung: erst der Schritt (1A, 23.11.2026). */}
                    <Route path="results" element={<ResultsBetaGate><ResultsRiskMap /></ResultsBetaGate>} />
                    {/* Station 1A: prose-search answers page (no risk map, no gating). */}
                    <Route path="search" element={<SearchResultPage />} />
                    <Route path="wizard/*" element={<WizardRoutes />} />
                    {/* Legal (launch requirement: Art. 13 GDPR + Impressumspflicht) */}
                    <Route path="privacy" element={<PrivacyPage />} />
                    <Route path="imprint" element={<ImprintPage />} />
                    <Route path="terms" element={<BetaAgreementPage />} />
                    {/* Schritt nach dem ersten Login; die Seite selbst verlangt den Login. */}
                    <Route path="beta-agreement" element={<BetaAgreementStepPage />} />
                    <Route path="cookies" element={<CookiePage />} />
                    {/* Magic-link target from provider e-mails — public by design,
                        the single-use token IS the credential. */}
                    <Route path="provider/action" element={<ProviderMagicActionPage />} />
                    <Route path="provider/confirm-email" element={<ConfirmEmailPage />} />
                    {/* User Dashboard Routes (Auth Guarded) */}
                    {/* Wizard-Schublade fuer den ganzen Arbeitsbereich (2026-09-05):
                        die Seiten rendern die Shell selbst, deshalb sitzt der
                        Kontext hier, eine Ebene ueber ihnen. */}
                    <Route element={<WizardDrawerProvider><AuthGuard requiredRole="user" /><Suspense fallback={null}><SetPasswordPrompt /></Suspense></WizardDrawerProvider>}>
                        <Route path="dashboard" element={<UserHomePage />} />
                        <Route path="dashboard/sessions" element={<SessionsPage />} />
                        {/* Anfragen ist seit 2026-09-01 ein Reiter der Termine-Seite
                            (Canvas-Wahl 1C). Alte Links — Glocke, Lesezeichen — laufen
                            hier auf und behalten ihre Parameter (?thread=…). */}
                        <Route path="dashboard/requests" element={<RequestsRedirect />} />
                        <Route path="dashboard/termine" element={<TerminePage />} />
                        {/* E3 (Canvas 09.10.2026): die Buchungsbestaetigung als eigene Seite. */}
                        <Route path="dashboard/booking/:id" element={<BookingConfirmedPage />} />
                        {/* Stage-2 detail + native scheduling. Seit Phase 3 (ADR-0004)
                            ueber den opaken public_ref — der Schluessel aus dem
                            Firmennamen erreicht den Browser nicht mehr. */}
                        <Route path="p/:ref" element={<ProviderDetailPage />} />
                        <Route path="p/:ref/schedule" element={<ProviderSchedulePage />} />
                        <Route path="dashboard/workbench/:domain" element={<DomainPage />} />
                        <Route path="dashboard/notifications" element={<UserNotificationsPage />} />
                        <Route path="dashboard/account" element={<AccountPage />} />
                        <Route path="dashboard/saved-providers" element={<SavedProvidersPage />} />
                        <Route path="dashboard/alerts" element={<ComingSoonPage page="alerts" />} />
                        <Route path="dashboard/calendar" element={<ComingSoonPage page="calendar" />} />
                        <Route path="dashboard/library" element={<ComingSoonPage page="library" />} />
                        <Route path="dashboard/*" element={<LocaleRedirect to="dashboard" />} />
                    </Route>
                    
                    {/* Provider Dashboard Routes (Auth Guarded) */}
                    <Route element={<AuthGuard requiredRole="partner" />}>
                        {/* Phase 6 (ADR-0009 Nr. 5): die Übersicht ist die Landung nach dem
                            Login. Die Anfragen-Seite der stillgelegten Pipeline ist abgehängt;
                            ihr alter Pfad landet ebenfalls auf der Übersicht. */}
                        <Route path="provider-dashboard" element={<Navigate to="overview" replace />} />
                        <Route path="provider-dashboard/overview" element={<OverviewPage />} />
                        <Route path="provider-dashboard/requests" element={<LocaleRedirect to="provider-dashboard/overview" />} />
                        <Route path="provider-dashboard/termine" element={<LeadsPage />} />
                        <Route path="provider-dashboard/performance" element={<PerformancePage />} />
                        <Route path="provider-dashboard/coverage" element={<CoveragePage />} />
                        <Route path="provider-dashboard/billing" element={<BillingPage />} />
                        <Route path="provider-dashboard/subscription" element={<SubscriptionPage />} />
                        <Route path="provider-dashboard/settings" element={<SettingsPage />} />
                        <Route path="provider-dashboard/notifications" element={<NotificationsPage />} />
                        {/* Phase 2 Onboarding: Dossier + Verification Center */}
                        <Route path="provider-dashboard/application" element={<ApplicationPage />} />
                        <Route path="provider-dashboard/verification" element={<VerificationPage />} />
                        <Route path="provider-dashboard/*" element={<LocaleRedirect to="provider-dashboard/overview" />} />
                    </Route>

                    {/* Admin Control Center (Auth Guarded · dev entry: /login?as=admin) */}
                    <Route element={<AuthGuard requiredRole="admin" />}>
                        {/* Admin-Cockpit (06.12.2026): "Heute" ersetzt Overview und Founder Cockpit */}
                        <Route path="admin" element={<AdminTodayPage />} />
                        <Route path="admin/finance" element={<AdminFinancePage />} />
                        <Route path="admin/leads" element={<AdminLeadsPage />} />
                        <Route path="admin/demand" element={<AdminDemandPage />} />
                        <Route path="admin/supply" element={<AdminSupplyPage />} />
                        <Route path="admin/quality" element={<AdminQualityPage />} />
                        <Route path="admin/system" element={<AdminSystemPage />} />
                        <Route path="admin/privacy" element={<AdminPrivacyPage />} />
                        <Route path="admin/audit" element={<AdminAuditPage />} />
                        <Route path="admin/cockpit" element={<LocaleRedirect to="admin" />} />
                        <Route path="admin/events" element={<LocaleRedirect to="admin/audit" />} />
                        <Route path="admin/security" element={<LocaleRedirect to="admin/privacy" />} />
                        <Route path="admin/alerts" element={<LocaleRedirect to="admin/system" />} />
                        <Route path="admin/status" element={<LocaleRedirect to="admin/system" />} />
                        {/* Phase 2: Pruef-Queue + Reviewer-Pruefung */}
                        <Route path="admin/providers" element={<AdminProvidersPage />} />
                        <Route path="admin/providers/:key" element={<AdminProviderReviewPage />} />
                        <Route path="admin/applications" element={<AdminApplicationsPage />} />
                        <Route path="admin/api-access" element={<AdminApiAccessPage />} />
                    </Route>

                    {/* Auth */}
                    <Route path="login" element={<LoginPage />} />
                    {/* v2 (D7): providers onboard via the token-gated intake link —
                        the old self-registration wizard is retired. */}
                    <Route path="provider-intake" element={<ProviderIntakePage />} />
                    <Route path="provider-invite" element={<ProviderInvitePage />} />
                    <Route path="partner-onboarding" element={<LegacyPartnerRedirect from="partner-onboarding" to="provider-intake" />} />
                    <Route path="register" element={<RegisterPage />} />
                    {/* Oeffentliche Partner-Bewerbung — fuehrt in die manuelle
                        Pruefung; der token-gesicherte Intake bleibt der Weg fuer
                        eingeladene Partner. */}
                    <Route path="provider-apply" element={<PartnerApplyPage />} />
                    <Route path="partner-apply" element={<LegacyPartnerRedirect from="partner-apply" to="provider-apply" />} />
                    <Route path="partner-dashboard/*" element={<LegacyPartnerRedirect from="partner-dashboard" to="provider-dashboard" />} />
                    <Route path="verify-email" element={<EmailVerificationPage />} />
                    <Route path="auth/callback" element={<AuthCallbackPage />} />
                    <Route path="reset-password" element={<ResetPasswordPage />} />
                    {/* Anything unknown below a locale stays in that locale. Without
                        this it falls to the top-level "*", which redirects to the
                        i18n default — a German visitor on a retired URL landed on
                        the English home. */}
                    <Route path="*" element={<LocaleRedirect to="" />} />
                </Route>
                <Route path="/" element={<RootRedirect />} />
                <Route path="*" element={<RootRedirect />} />
            </Routes>
            </div>
            {/* Staging-Werkzeug: rendert ausserhalb von Staging nichts. */}
            <AccountSwitcher />
        </>
    );
}

function App() {
    return (
        <Router>
            <AppContent />
        </Router>
    );
}

export default App;
