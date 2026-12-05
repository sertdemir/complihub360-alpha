// Testansicht fuer Regelentwuerfe (VAT-Regeln A, B, C vor der Freigabe).
//
// Zwei Bedingungen, beide muessen gelten:
//  1. Der Build ist ein Test-Build: `VITE_RULE_PREVIEW=1` setzen nur die
//     Workflows fuer Staging und Beta (und die lokale Entwicklung).
//  2. Der Browser hat die Ansicht eingeschaltet: `?rulepreview=1` merkt sie,
//     `?rulepreview=0` schaltet sie wieder ab.
// Ohne beides stellt der Wizard keine Entwurfsfrage und die Risk Map bittet
// die API nicht um Entwurfszeilen. Die API prueft ihren eigenen Schalter.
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
