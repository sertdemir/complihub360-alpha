// ─── Geldbetrag aus einer Eingabe ────────────────────────────────────────────
// Gilt für beide Schreibweisen: 12,50 und 12.50, 1.250,00 und 1,250.00. Bis
// 24.12.2026 strich das Formular jeden Punkt, aus „12.50" wurden 1.250,00 EUR.
//
// „1.250" oder „1,250" ist nicht zu entscheiden (1250 oder 1,25?). Dann wird
// nachgefragt statt geraten.

export type AmountResult = { ok: true; cents: number } | { ok: false; reason: 'empty' | 'ambiguous' | 'invalid' };

export function parseAmount(raw: string): AmountResult {
  const s = raw.replace(/[\s\u00a0\u202f'’]/g, '').replace(/^(EUR|€)|(EUR|€)$/gi, '');
  if (!s) return { ok: false, reason: 'empty' };
  const cents = (whole: string, frac = ''): AmountResult => {
    const c = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
    return Number.isSafeInteger(c) && c > 0 ? { ok: true, cents: c } : { ok: false, reason: 'invalid' };
  };
  let m: RegExpMatchArray | null;
  if (/^\d+$/.test(s)) return cents(s);
  // Ein Trennzeichen mit ein oder zwei Stellen dahinter: Nachkommastellen.
  if ((m = s.match(/^(\d+)[.,](\d{1,2})$/))) return cents(m[1], m[2]);
  // Tausendergruppen mit dem einen Zeichen, Nachkommastellen mit dem anderen.
  if ((m = s.match(/^(\d{1,3}(?:\.\d{3})+),(\d{1,2})$/)) || (m = s.match(/^(\d{1,3}(?:,\d{3})+)\.(\d{1,2})$/))) return cents(m[1].replace(/[.,]/g, ''), m[2]);
  // Zwei oder mehr gleiche Trennzeichen sind immer Tausendergruppen.
  if (/^\d{1,3}(?:\.\d{3}){2,}$/.test(s) || /^\d{1,3}(?:,\d{3}){2,}$/.test(s)) return cents(s.replace(/[.,]/g, ''));
  if (/^\d{1,3}[.,]\d{3}$/.test(s)) return { ok: false, reason: 'ambiguous' };
  return { ok: false, reason: 'invalid' };
}
