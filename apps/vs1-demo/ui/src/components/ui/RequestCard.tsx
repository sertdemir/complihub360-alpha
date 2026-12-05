import React from 'react';
import { cn } from '../../lib/utils';

// ─── RequestCard ──────────────────────────────────────────────────────────────
// Mirrors the Compass "Request Card" (1444:605), Canvas-Wahl 1 V3 (2026-10-01):
// Titel + Status-Pille in einer Zeile, darunter die Kontextzeile (Bereich ·
// Markt · Eingang · ID, siehe lib/requestContext), dann das Anliegen; rechts
// Frist und Aktion. Die linke ID-Spalte und der Slug-Chip sind entfallen.
// Status drives the pill: awaiting-confirm = gold · awaiting-reply = neutral ·
// active = teal. Surface = petrol wash on dark (bg/card-translucent), white card
// in light. Used on /requests and its OOO / RESPONDED states.
//
// Unter 600 px (Tailwind `sm`) gilt der Compass-Aufbau Layout=Mobile, Canvas-
// Wahl B (2026-12-05): Status-Pille links und Frist rechts in der ersten Zeile,
// darunter Titel (bricht um, wird nicht gekuerzt), Kontext, Anliegen und die
// Aktion ueber die volle Breite. Es bleibt EIN DOM: die beiden inneren Huellen
// sind auf dem Telefon `display: contents`, die Reihenfolge kommt aus `order`.
// So steht jeder Knopf genau einmal im Baum, fuer Tastatur und Screenreader.

export type RequestStatus = 'awaiting-confirm' | 'awaiting-reply' | 'active' | 'closed';

// The pill label is 11px, so it owes the full 4.5:1 against its own tint - not
// the 3:1 a large heading would. Both accents used to be hardcoded one stop too
// light for that: gold-700 measured 3.62 on the 10% gold wash and #1d7a67 4.39
// on the 10% petrol one. Both now read tokens that already carry the correct
// stop per theme, so DARK is unchanged (gold-500 5.72, #2cc0ad 6.37) and light
// lifts to 6.27 / 8.28.
// Seit 2026-09-27 ohne Hex: Palette gold-500/petrol-500 und stroke-brand-soft
// (Figma: color/border/brand-soft) — optisch unveraendert.
const PILL: Record<RequestStatus, string> = {
  'awaiting-confirm': 'bg-gold-500/10 border-gold-500/35 text-fg-accent-strong dark:text-gold-300 dark:bg-gold-500/15 dark:border-gold-500/40',
  'awaiting-reply': 'bg-surface-secondary border-stroke text-fg-secondary',
  active: 'bg-petrol-500/10 border-stroke-brand-soft/35 text-fg-brand dark:bg-petrol-500/25 dark:border-stroke-brand-soft/40',
  // Abgeschlossen (abgelehnt, zurueckgezogen): neutral — kein Teal, das nach
  // "aktiv" aussieht (Matrix-Befund 7, 2026-09-05).
  closed: 'bg-surface-secondary border-stroke text-fg-tertiary',
};

const STATUS_LABEL: Record<RequestStatus, string> = {
  'awaiting-confirm': 'Awaiting confirm',
  'awaiting-reply': 'Awaiting reply',
  active: 'Active',
  closed: 'Closed',
};

export interface RequestCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** "Verpackung & EPR · Deutschland · vor 12 Min. · RQ-7C41" */
  context?: React.ReactNode;
  status?: RequestStatus;
  /** Override the pill label (defaults per status). */
  statusLabel?: React.ReactNode;
  company: React.ReactNode;
  /** Kleine Marke hinter der Pille. Nicht in Figma. Die Nutzerseite setzt sie
   *  seit 28.11.2026 nicht mehr: "PARTNER" war der falsche Begriff, und das
   *  Label der Zeile sagt schon "Verified Provider". */
  tag?: React.ReactNode;
  /** Anliegen unter der Kontextzeile. */
  meta?: React.ReactNode;
  slaValue?: React.ReactNode;
  /** Label der Frist (Figma: SLA Label). Die Frist steht nie ohne Label: ohne
   *  liest sich die Restzeit, als liefe sie gegen den Nutzer. */
  slaLabel?: React.ReactNode;
  /** Aktion (Figma: Action + Show Menu). Primary nur, wenn der Nutzer am Zug
   *  ist, sonst Secondary; nie eine Gold-Flaeche. Unter 600 px liegt der Slot
   *  ueber der vollen Breite — der Aufrufer gibt Knopf und Menue dort 44 px
   *  Hoehe (siehe AnfragenTab). */
  action?: React.ReactNode;
}

export function RequestCard({
  context, status = 'awaiting-confirm', statusLabel, company, tag, meta,
  slaValue, slaLabel = 'SLA Timer', action, className, ...rest
}: RequestCardProps) {
  return (
    <div
      className={cn(
        // flex-wrap + justify-between statt fester Spalten: passt die Pille einer
        // langen Sprache nicht neben die Frist, rutscht die Frist in die naechste
        // Zeile und steht dort links, statt in die Pille zu laufen.
        'flex flex-wrap items-start justify-between gap-2 rounded-xl border border-stroke bg-white p-4',
        'sm:flex-nowrap sm:items-center sm:justify-start sm:gap-7 sm:px-[18px]',
        'dark:border-transparent dark:bg-[#001c16]/40',
        className,
      )}
      data-slot="request-card"
      {...rest}
    >
      <div className="contents sm:block sm:min-w-0 sm:flex-1">
        <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-x-2.5 sm:gap-y-1">
          <p data-slot="title" className="order-2 w-full min-w-0 break-words text-[14px] font-semibold leading-[1.4] text-fg sm:order-none sm:w-auto sm:truncate sm:leading-[inherit]">{company}</p>
          <span data-slot="status" className="order-1 flex items-center gap-2 sm:order-none sm:contents">
            {/* Einzeilig-Regel (Nutzer-Vorgabe 2026-09-01): die Status-Pille darf
                in KEINER Sprache umbrechen — whitespace-nowrap, und die Zeile
                darf als Ganzes umbrechen statt die Pille zu falten. */}
            <span className={cn('flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium sm:py-[3px]', PILL[status])}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {statusLabel ?? STATUS_LABEL[status]}
            </span>
            {tag && <span className="shrink-0 rounded bg-[#004d40]/10 px-1.5 py-0.5 text-[10px] font-medium text-fg-secondary dark:bg-[#003b31]/50">{tag}</span>}
          </span>
        </div>
        {context && <p className="order-3 w-full text-[12px] leading-[1.45] text-fg-tertiary sm:order-none sm:mt-1 sm:w-auto sm:leading-[inherit]">{context}</p>}
        {meta && <p className="order-4 w-full text-[12px] leading-[1.45] text-fg-secondary sm:order-none sm:mt-1 sm:w-auto sm:leading-relaxed">{meta}</p>}
      </div>
      {slaValue != null && (
        <div data-slot="sla" className="order-1 min-w-[96px] sm:order-none sm:w-[110px] sm:min-w-0 sm:shrink-0">
          <p className="text-[11px] leading-[1.45] text-fg-tertiary sm:text-[9px] sm:font-medium sm:uppercase sm:leading-[inherit] sm:tracking-[0.08em]">{slaLabel}</p>
          <p className="mt-0.5 text-[12px] font-medium leading-[1.4] text-fg-brand sm:text-[15px] sm:leading-[inherit]">{slaValue}</p>
        </div>
      )}
      {action && <div className="order-5 w-full sm:order-none sm:w-auto sm:shrink-0">{action}</div>}
    </div>
  );
}
