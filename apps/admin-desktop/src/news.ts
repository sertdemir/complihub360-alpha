import type { InboxKind, TodayArea } from '@ui/api/adminCockpit';

// Was seit dem letzten Blick dazugekommen ist. Ein Banner bekommt nur, was
// Handeln braucht (Wahl 13A); alles andere steht als Zahl am Symbol.

export const BANNER_KINDS: InboxKind[] = ['system_failing', 'watchers_silent', 'invoices_overdue'];
export type Counts = Partial<Record<InboxKind, number>>;
export const countsOf = (d: TodayArea): Counts => Object.fromEntries(d.inbox.map((i) => [i.kind, i.count]));

/** Ohne früheren Stand gibt es nichts Neues: der erste Start meldet nicht den ganzen Bestand. */
export function newItems(before: Counts | null, d: TodayArea): TodayArea['inbox'] {
  if (!before) return [];
  return d.inbox.filter((i) => BANNER_KINDS.includes(i.kind) && i.count > (before[i.kind] ?? 0));
}

/** Der eine nächste Schritt: Ausfälle zuerst, sonst die Reihenfolge des Eingangs. */
export const nextStep = (d: TodayArea): TodayArea['inbox'][number] | null =>
  BANNER_KINDS.map((k) => d.inbox.find((i) => i.kind === k)).find(Boolean) ?? d.inbox[0] ?? null;
