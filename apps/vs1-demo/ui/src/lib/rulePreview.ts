// Testansicht fuer Regelentwuerfe (VAT-Regeln A, B, C vor der Freigabe).
//
// Drei Bedingungen, alle muessen gelten:
//  1. Der Build ist ein Test-Build: `VITE_RULE_PREVIEW=1` setzen nur die
//     Workflows fuer Staging und Beta (und die lokale Entwicklung).
//  2. Der Browser hat die Ansicht eingeschaltet: `?rulepreview=1` merkt sie,
//     `?rulepreview=0` schaltet sie wieder ab.
//  3. Das angemeldete Konto ist als Testkonto gekennzeichnet
//     (app_metadata.test_account, setzt nur der Server). Der Schalter im
//     Browser allein genuegt nicht: Er gaelte sonst fuer jedes Konto in
//     diesem Browser und fuer Gaeste (Befund 14.12.2026).
// Fehlt eine davon, stellt der Wizard keine Entwurfsfrage. Die API prueft
// Schalter und Konto selbst und liefert sonst keine Entwurfszeilen.
const FLAG_KEY = 'ch360_rule_preview';

export const RULE_PREVIEW_BUILD = import.meta.env.VITE_RULE_PREVIEW === '1';

export function rulePreviewEnabled(): boolean {
  if (!RULE_PREVIEW_BUILD || typeof window === 'undefined') return false;
  try {
    const param = new URLSearchParams(window.location.search).get('rulepreview');
    if (param === '1') localStorage.setItem(FLAG_KEY, '1');
    if (param === '0') localStorage.removeItem(FLAG_KEY);
    return localStorage.getItem(FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

/** Ob ein Nutzerobjekt ein gekennzeichnetes Testkonto ist. Nur app_metadata:
 *  user_metadata schreibt der Nutzer selbst. */
export function isTestAccount(user: { app_metadata?: Record<string, unknown> } | null | undefined): boolean {
  return user?.app_metadata?.test_account === true;
}
