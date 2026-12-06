import type { ReactNode } from 'react';

// ─── SessionListRow ───────────────────────────────────────────────────────────
// Code-Gegenstück zur Compass-Komponente „Session Row“ (Set 2188:13682, Cards-
// Seite; Canvas S3, Nutzer-Wahl 2026-09-27). Eine gespeicherte Sitzung als
// Listenzeile im Dashboard: Name (Titel + Bereiche) · Märkte · Pflichten
// (Kästchen + „x von y erledigt“) · Bearbeitet · Aktion.
//
// Die ganze Zeile ist ein Button. Hover-Fläche `bg-surface-hover` (Figma
// Variante State=Hover, Token color/bg/hover); „Öffnen →“ unterstreicht dazu.
// -mx-3/px-3 lässt die Fläche je 12 px über die Inhaltskante ragen, die
// Spalten bleiben mit dem Kopf bündig.
//
// Die ältere Komponente `ui/SessionRow` spiegelt das archivierte Set 1450:693.

/** Spaltenraster der Liste; der Spaltenkopf nutzt dasselbe. */
export const SESSION_LIST_GRID =
  'grid grid-cols-[minmax(0,1.5fr)_104px_minmax(172px,1.3fr)_92px_auto] items-center gap-4';

/** Markt-Chip (Ländercode) in Zeile und Karte. */
export const SESSION_MARKET_CHIP =
  'rounded-full border border-stroke px-[7px] py-[1px] text-[10.5px] font-bold text-fg';

export interface SessionListRowProps {
  /** Name der Sitzung (Figma „Title“). */
  title: ReactNode;
  /** Bereiche darunter (Figma „Subtitle“). */
  subtitle: ReactNode;
  /** Ländercodes der Märkte, alle statt nur Heimatland. */
  markets: string[];
  /** Kästchen der Pflichten, in der Regel ein `UnitGrid`. */
  progress: ReactNode;
  /** Zeile unter den Kästchen, z. B. „1 von 14 erledigt“. */
  done: ReactNode;
  /** Zuletzt bearbeitet (Figma „Edited“). */
  edited: ReactNode;
  /** Aktionstext ohne Pfeil (Figma „Action“), z. B. „Öffnen“. */
  actionLabel: ReactNode;
  onOpen: () => void;
}

export function SessionListRow({ title, subtitle, markets, progress, done, edited, actionLabel, onOpen }: SessionListRowProps) {
  return (
    <button type="button" onClick={onOpen} className={SESSION_LIST_GRID + ' group -mx-3 w-[calc(100%+1.5rem)] rounded-lg px-3 py-3.5 text-left transition-colors hover:bg-surface-hover'}>
      <span className="min-w-0">
        <span className="block truncate text-body-xs font-bold text-fg">{title}</span>
        <span className="block truncate text-body-3xs text-fg-tertiary">{subtitle}</span>
      </span>
      <span className="flex flex-wrap gap-1">{markets.map((m) => <span key={m} className={SESSION_MARKET_CHIP}>{m}</span>)}</span>
      <span className="min-w-0">
        {progress}
        <span className="mt-1 block text-body-3xs text-fg-tertiary">{done}</span>
      </span>
      <span className="text-body-3xs text-fg-tertiary">{edited}</span>
      <span className="whitespace-nowrap text-body-2xs font-bold text-brand group-hover:underline group-hover:underline-offset-[3px]">{actionLabel} →</span>
    </button>
  );
}
