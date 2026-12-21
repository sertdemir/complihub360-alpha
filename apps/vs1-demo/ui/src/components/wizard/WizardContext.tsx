import type { FreeTextRecord } from '../../lib/freeTextIntent';
import { createContext, useContext, useReducer, ReactNode } from "react";

// Canonical nine domains (lib/domains.ts): the final eight of 2026-08-04 —
// Full Support removed; Product Compliance, Logistics & Customs, Legal Advisory
// added — plus Environment (2026-09-18). Same set as service_categories and
// SLUG_TO_ENGINE (Wizard-Audit B13).
export type WizardCategory =
    | "tax-vat"
    | "product-packaging"
    | "data-privacy"
    | "marketing-seo"
    | "corporate-structure"
    | "product-compliance"
    | "logistics-customs"
    | "legal-advisory"
    | "environment"
    | "";

export type BusinessType =
    | "ecommerce"
    | "marketplace"
    | "saas"
    | "agency"
    | "other"
    | "";

export type RevenueBand =
    | "lt-10k"
    | "10k-100k"
    | "100k-1m"
    | "gt-1m"
    | "";

export type Intent = "self-check" | "expert" | "full-service" | "";
export type Urgency = "today" | "week" | "month" | "researching" | "";

// Wizard v1a (Canvas-Wahl 23.10.2026): die Antworten der neuen Fragen. Sie
// liegen nur in sessions.answers — die Engine liest sie noch nicht (D1), und
// welche Antwort welche Pflicht bestaetigt, entscheidet der Mensch vorher.
// "not-sure" ist eine eigene Antwort, nie ein stilles Nein.
export interface WizardDetails {
    situation: "existing" | "starting" | "self-employed" | "not-sure" | "";
    /** Ziele (CW02), Mehrfachwahl; "other" darf neben bekannten Zielen stehen. */
    goals?: string[];
    /** Vorgaenger von `goals` (Deck S02) — nur noch in aelteren Sitzungen. */
    reason?: string[];
    offering: string[];
    /** Kundschaft (S05): consumers | businesses | both | deciding | not-sure. */
    customers?: string;
    /** Vertriebsweg (S06), Mehrfachwahl. */
    channels?: string[];
    /** CW04 ohne Land: noch kein Verkauf oder unbekannt. Leer, wenn `markets` Laender traegt. */
    marketsStatus?: "not-yet" | "not-sure" | "";
    /** Laendercodes wie in markets, dazu "not-yet" | "not-sure". */
    establishment: string[];
    /** Geplanter Sitz, wenn "not-yet": Laendercodes, dazu "deciding". */
    plannedEstablishment?: string[];
    /** CW05: Laendercodes, dazu "undecided" | "not-planned"; leer, wenn nicht gefragt. */
    plannedMarkets?: string[];
    /** CW06: Laendercodes, dazu "none" | "not-applicable" | "not-sure"; leer, wenn nicht gefragt. */
    stock: string[];
    /** CW07: Laendercodes, dazu "no-other" | "undecided" | "not-sure"; leer, wenn nicht gefragt. */
    plannedStock?: string[];
    /** Bestaetigungsstand je Lagerland (Folgeauftrag Lagerung, 20.11.2026):
     *  "confirmed" = der Standort steht fest, "unconfirmed" = benannt, aber
     *  noch zu bestaetigen. Fehlt das Feld (aeltere Sitzungen), ist der Stand
     *  nicht angegeben — nie rueckwirkend "bestaetigt". */
    stockStatus?: Record<string, 'confirmed' | 'unconfirmed'>;
    plannedStockStatus?: Record<string, 'confirmed' | 'unconfirmed'>;
    /** Antworten auf Zusatzfragen einer Lagerregel: `<regel-id>.<key>` → Wert.
     *  Der Wizard stellt sie im Lagerschritt, nur fuer freigegebene Regeln. */
    ruleInputs?: Record<string, string>;
    /** Fachfragen je Bereich (Question Bank): Frage-ID → gewaehlte Antworten.
     *  Nur gestellte und beantwortete Fragen. Die Antworten beschreiben das
     *  Anliegen; sie entscheiden nicht, ob eine Pflicht gilt. */
    domainAnswers?: Record<string, string[]>;
    /** In der Risk Map gewaehlt: "Also review my existing business". Nimmt die
     *  heutigen Maerkte und den Sitz zusaetzlich in die Pruefung. */
    reviewExisting?: boolean;
    /** CW08; fehlt, wenn nicht gefragt. "all-current" verweist auf `markets`. */
    checkScope?: { mode: "all-current" | "countries" | "unknown" | ""; countries: string[] };
    /** "I am not sure what I need" — unabhaengig von den gewaehlten Bereichen. */
    helpIdentify?: boolean;
    eprProducts: string[];
    packaging: string[];
    /** "Befuellen Sie die Verkaufsverpackung selbst?" Fehlt, wenn nicht gefragt. */
    salesPackaging?: "fill" | "shipping-only" | "both" | "neither" | "not-sure";
    /** Folgefrage: dient dieselbe Verpackung auch fuer den Versand? */
    salesPackagingAlsoShipping?: "yes" | "no" | "not-sure";
}

export interface SearchProfile {
    country: string;
    markets: string[];
    categories: WizardCategory[];
    businessType: BusinessType;
    businessTypeNote: string;
    marketScope: "local" | "eu" | "global" | "";
    riskSignals: string[];
    revenueBand: RevenueBand;
    intent: Intent;
    urgency: Urgency;
    note: string;
    /** null = nicht gefragt / unbekannt — nie stillschweigend "nein". */
    existingProvider: boolean | null;
    /** Fehlt bei Profilen vor Wizard v1a und bei Teil-Profilen. */
    details?: WizardDetails;
    /** Die Freitext-Frage samt Verstandenem, wenn der Einstieg ueber die
     *  Antwortseite kam (Fachpruefung, 18.12.2026). Nur Anzeige in der Risk
     *  Map — das Matching rechnet mit den bestaetigten Antworten. */
    freeText?: FreeTextRecord;
}

const DEFAULT_PROFILE: SearchProfile = {
    country: "",
    markets: [],
    categories: [],
    businessType: "",
    businessTypeNote: "",
    marketScope: "",
    riskSignals: [],
    revenueBand: "",
    intent: "",
    urgency: "",
    note: "",
    existingProvider: null,
};

type WizardAction =
    | { type: "SET_COUNTRY"; payload: string }
    | { type: "SET_MARKETS"; payload: string[] }
    | { type: "SET_CATEGORIES"; payload: WizardCategory[] }
    | { type: "SET_BUSINESS_TYPE"; payload: BusinessType }
    | { type: "SET_BUSINESS_TYPE_NOTE"; payload: string }
    | { type: "SET_MARKET_SCOPE"; payload: "local" | "eu" | "global" }
    | { type: "SET_RISK_SIGNALS"; payload: string[] }
    | { type: "SET_REVENUE_BAND"; payload: RevenueBand }
    | { type: "SET_INTENT"; payload: Intent }
    | { type: "SET_URGENCY"; payload: Urgency }
    | { type: "SET_NOTE"; payload: string }
    | { type: "SET_EXISTING_PROVIDER"; payload: boolean }
    | { type: "RESET" };

function wizardReducer(state: SearchProfile, action: WizardAction): SearchProfile {
    switch (action.type) {
        case "SET_COUNTRY": return { ...state, country: action.payload };
        case "SET_MARKETS": return { ...state, markets: action.payload };
        case "SET_CATEGORIES": return { ...state, categories: action.payload, riskSignals: [] };
        case "SET_BUSINESS_TYPE": return { ...state, businessType: action.payload };
        case "SET_BUSINESS_TYPE_NOTE": return { ...state, businessTypeNote: action.payload };
        case "SET_MARKET_SCOPE": return { ...state, marketScope: action.payload };
        case "SET_RISK_SIGNALS": return { ...state, riskSignals: action.payload };
        case "SET_REVENUE_BAND": return { ...state, revenueBand: action.payload };
        case "SET_INTENT": return { ...state, intent: action.payload };
        case "SET_URGENCY": return { ...state, urgency: action.payload };
        case "SET_NOTE": return { ...state, note: action.payload };
        case "SET_EXISTING_PROVIDER": return { ...state, existingProvider: action.payload };
        case "RESET": return DEFAULT_PROFILE;
        default: return state;
    }
}

interface WizardContextValue {
    profile: SearchProfile;
    dispatch: React.Dispatch<WizardAction>;
}

const WizardContext = createContext<WizardContextValue | null>(null);

export function WizardProvider({ children }: { children: ReactNode }) {
    const [profile, dispatch] = useReducer(wizardReducer, DEFAULT_PROFILE);
    return (
        <WizardContext.Provider value={{ profile, dispatch }}>
            {children}
        </WizardContext.Provider>
    );
}

export function useWizard(): WizardContextValue {
    const ctx = useContext(WizardContext);
    if (!ctx) throw new Error("useWizard must be used inside WizardProvider");
    return ctx;
}
