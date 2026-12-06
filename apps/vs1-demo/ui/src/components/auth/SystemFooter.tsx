import { useNavigate, useLocation, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supportedLngs } from "../../i18n/config";

// ─── Die Auth-Fussleiste (Login L5 · Variante B) ─────────────────────────────
// Extrahiert aus der LoginPage am 2026-08-28, als die Register-Seite dieselbe
// Leiste brauchte — die Regel der geteilten FaqList: eine Komponente, kein
// Nachbau. Dreigeteilt: Betriebsstatus links, Sprachen mittig, Rechtslinks
// rechts — der Betriebsstatus ist seit 2026-10-18 leer (siehe unten).
// Compass: Auth-Fußleiste 2476:315, Layout=Horizontal (ab sm) | Gestapelt
// (Telefon).
//
// Die Sprachen kommen aus supportedLngs und fuehren als echte Links auf
// denselben Pfad in der anderen Sprache, wie im SiteFooter — die Leiste hatte
// vorher den festen, toten Text "EN / DE".
// Eigennamen der Sprachen, nicht uebersetzt: wer die Seite nicht lesen kann,
// erkennt die eigene Sprache am eigenen Namen. Dieselbe Liste wie im
// LanguageMenu der Kopfzeile.
const LANGUAGE_NAMES: Record<string, string> = {
    en: "English",
    de: "Deutsch",
    es: "Español",
    tr: "Türkçe",
};

// Auf dem Telefon 44 px Tippflaeche, ab sm die ruhige Textzeile.
const LEGAL_LINK = "inline-flex min-h-[44px] items-center transition-colors hover:text-fg sm:min-h-0";

export function SystemFooter({ className = "" }: { className?: string }) {
    const { t, i18n } = useTranslation("auth");
    const { locale = "en" } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const current = i18n.resolvedLanguage || locale;

    const languagePath = (lng: string) => {
        const parts = location.pathname.split("/").filter(Boolean);
        const rest = supportedLngs.includes(parts[0]) ? parts.slice(1) : parts;
        const tail = rest.join("/");
        return `/${lng}${tail ? `/${tail}` : ""}${location.search}${location.hash}`;
    };

    return (
        <div className={"flex flex-col gap-1 border-t border-stroke-subtle pt-4 text-body-2xs text-fg-tertiary sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:pt-5 " + className}>
            {/* Bis 2026-10-18 stand hier ein gruener Punkt mit "All systems
                operational" — ohne jeden Check dahinter. Eine Beruhigung, die
                niemand einloesen konnte (DNA-Copy-Durchgang). Der Platz bleibt,
                bis eine Statusseite den Punkt tragen kann — auf dem Telefon
                nimmt er keinen Raum ein. */}
            <span aria-hidden="true" className="hidden sm:block" />
            {/* Telefon (Wahl 2C, 2026-12-06): ein Segment mit ausgeschriebenen
                Sprachnamen, jede Zelle 44 px hoch, die gewaehlte in
                bg-selected. Ab sm die Kuerzel-Zeile "DE · EN · ES · TR".
                Dieselben Links in beiden Faellen, nur das Etikett wechselt. */}
            <span className="flex overflow-hidden rounded-xl border border-stroke font-semibold sm:items-center sm:gap-2 sm:overflow-visible sm:rounded-none sm:border-0">
                {supportedLngs.map((lng, i) => (
                    <span key={lng} className={"flex flex-1 sm:flex-none sm:items-center sm:gap-2 " + (i > 0 ? "border-l border-stroke sm:border-l-0" : "")}>
                        {i > 0 && <span aria-hidden="true" className="hidden text-stroke sm:inline">·</span>}
                        <a
                            href={languagePath(lng)}
                            hrefLang={lng}
                            aria-current={lng === current ? "true" : undefined}
                            onClick={(e) => {
                                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                e.preventDefault();
                                navigate(languagePath(lng));
                            }}
                            className={
                                // Der Fokusring sitzt innen und in der Schriftfarbe: das Segment
                                // schneidet aussen ab, und auf der gewaehlten Zelle waere ein
                                // Ring in der Fokusfarbe (Tinte auf Tinte) unsichtbar.
                                "flex min-h-[44px] flex-1 items-center justify-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current sm:min-h-0 sm:flex-none sm:bg-transparent sm:focus-visible:outline-offset-2 " +
                                (lng === current ? "bg-selected text-fg-on-selected sm:text-fg" : "hover:text-fg")
                            }
                        >
                            <span lang={lng} className="sm:hidden">{LANGUAGE_NAMES[lng] ?? lng.toUpperCase()}</span>
                            <span className="hidden sm:inline">{lng.toUpperCase()}</span>
                        </a>
                    </span>
                ))}
            </span>
            <span className="flex flex-wrap items-center justify-between gap-x-5 sm:justify-start sm:gap-y-1">
                <a href={`/${locale}/privacy`} className={LEGAL_LINK}>{t("login.footer.privacy")}</a>
                <a href={`/${locale}/terms`} className={LEGAL_LINK}>{t("login.footer.terms")}</a>
                <a href={`/${locale}/imprint`} className={LEGAL_LINK}>{t("login.footer.imprint")}</a>
            </span>
        </div>
    );
}
