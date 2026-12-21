// ─── Risk Map · eine Abschnittsstruktur fuer alle Flaechen ───────────────────
// Gastansicht, angemeldete Ansicht und PDF ordnen dieselben Zeilen in
// dieselben fuenf Abschnitte, in derselben Reihenfolge (Beta-Feedback EPR,
// 05.12.2026, Punkt A1). Vorher gruppierte die Gastansicht nach Beleg, die
// angemeldete Ansicht nach Prioritaet und das PDF gar nicht — dieselbe Karte
// las sich dreimal anders.
//
//   current   gewaehlte Bereiche, heutige Taetigkeit
//   planned   gewaehlte Bereiche, geplante Taetigkeit: Voraussetzung vor dem
//             Start, keine Frist
//   outside   Bereiche, die der Nutzer nicht gewaehlt hat
//   radar     beschlossen, Geltungsbeginn hinter dem Fristhorizont
//   open      ob die Pflicht greift, ist offen — der letzte fachliche Abschnitt
//
// Die Einordnung ist ausschliessend, und die Reihenfolge der Pruefung zaehlt:
// eine offene Zeile steht unter "open", auch wenn sie geplant oder ausserhalb
// der Auswahl ist. Sonst draengten ungeklaerte Zeilen die gewaehlten
// Massnahmen vom Einstieg.

export type SectionKey = 'current' | 'planned' | 'outside' | 'radar' | 'open';

export const SECTION_ORDER: readonly SectionKey[] = ['current', 'planned', 'outside', 'radar', 'open'];

export type Sectionable = {
  evidence: 'confirmed' | 'likely' | 'open';
  radar?: boolean;
  outside?: boolean;
  phase?: 'current' | 'planned';
  area?: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  rowKey?: string;
};

/** "Unternehmen gruenden" ist der erste geplante Schritt: ohne Unternehmen
 *  gibt es die uebrigen nicht (Beta-Feedback 11.12.2026). Die Engine kennzeichnet
 *  die Zeile im Schluessel. */
const isFormation = (r: Sectionable) => !!r.rowKey?.endsWith(':formation');

export function sectionOf(r: Sectionable): SectionKey {
  if (r.evidence === 'open') return 'open';
  if (r.radar) return 'radar';
  if (r.outside) return 'outside';
  return r.phase === 'planned' ? 'planned' : 'current';
}

const RANK = { critical: 0, high: 1, medium: 2, low: 3 } as const;

/** Innerhalb eines Abschnitts.
 *
 *  Gewaehlte Leistungen (heute, geplant): nach Prioritaet, darin nach
 *  Leistung (Bereich) — der Nutzer liest von oben, was zuerst zaehlt
 *  (Redesign nach Beta-Feedback, 12.12.2026). Die Gruendung bleibt der erste
 *  geplante Schritt.
 *
 *  Uebrige Abschnitte: nach Leistung, darin nach Prioritaet.
 *
 *  Die Bereiche behalten die Reihenfolge, in der die Engine sie zuerst nennt;
 *  Zeilen ohne Bereich stehen am Ende. Stabil — gleiche Zeilen bleiben, wie
 *  die Engine sie sortiert hat. */
export function sortInSection<T extends Sectionable>(rows: T[], section?: SectionKey): T[] {
  const areaPos = new Map<string, number>();
  for (const r of [...rows.filter(isFormation), ...rows]) if (r.area && !areaPos.has(r.area)) areaPos.set(r.area, areaPos.size);
  const pos = (r: T) => (r.area ? areaPos.get(r.area)! : areaPos.size);
  const byPriority = section === 'current' || section === 'planned';
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => Number(isFormation(b.r)) - Number(isFormation(a.r))
      || (byPriority
        ? RANK[a.r.severity] - RANK[b.r.severity] || pos(a.r) - pos(b.r)
        : pos(a.r) - pos(b.r) || RANK[a.r.severity] - RANK[b.r.severity])
      || a.i - b.i)
    .map((x) => x.r);
}

/** Die Zeilen je Abschnitt, in Abschnittsreihenfolge; leere Abschnitte fehlen. */
export function bySection<T extends Sectionable>(rows: T[]): Array<{ key: SectionKey; items: T[] }> {
  return SECTION_ORDER
    .map((key) => ({ key, items: sortInSection(rows.filter((r) => sectionOf(r) === key), key) }))
    .filter((s) => s.items.length > 0);
}
