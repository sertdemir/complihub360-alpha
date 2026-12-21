// ─── Sperre fuer Live-Schluessel (07.12.2026) ────────────────────────────────
//
// Belastungen laufen off-session: die Lead-Gebuehr bei jeder Buchung, der
// Rechnungseinzug nach Faelligkeit. Der Text, der sie erlaubt (Abrechnungs-
// ermaechtigung, Fassung 2026-10), ist ungeprueft, und der Vertragspartner
// steht nicht fest (docs/legal/uebergabe-demet-2026-12.md, L3 und L11).
// Bis dahin darf kein echtes Geld fliessen. Ob Test oder Live, entscheidet
// allein der Schluessel in der .env — ein Tausch dort waere sofort scharf.
// Deshalb steht die Freigabe hier im Code: Sie zu erteilen ist ein Commit mit
// Review, kein stiller Eingriff auf dem Server.
//
// Gesperrt ist jeder Schluessel, der nicht ausdruecklich ein Testschluessel
// ist (sk_test_/rk_test_), auch einer mit unbekanntem Praefix. Mit einem
// gesperrten Schluessel gilt Stripe als nicht verbunden, und kein Aufruf
// verlaesst den Server.
//
// Erst auf true setzen, wenn Demet den Vertragspartner bestaetigt und die
// Rechtspruefung den Mandatstext freigegeben hat; beides im PR verlinken.
export const STRIPE_LIVE_APPROVED = false;

/** Testschluessel duerfen immer; alles andere nur mit Freigabe. */
export function isStripeKeyAllowed(key: string | undefined, liveApproved: boolean = STRIPE_LIVE_APPROVED): boolean {
    const k = key?.trim();
    if (!k) return false;
    return /^(sk|rk)_test_/.test(k) || liveApproved;
}
