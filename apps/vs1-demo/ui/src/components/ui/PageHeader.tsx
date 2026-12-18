import React from 'react';
import { cn } from '../../lib/utils';

// ─── PageHeader ───────────────────────────────────────────────────────────────
// Mirrors the Compass "Workspace / Page Header" (2504:771). Ein Seitenkopf fuer
// Nutzer, Anbieter und Admin (Canvas-Wahl 1A, 06.12.2026). Vorher gab es sieben:
// 22, 23, 26, 28, 30, 32 und 36 px, mal Serif, mal Sans, mal fett.
//
// Zwei Stufen:
//  - start: die Startseite begruesst in Inclusive Sans 24 px, Gewicht 600
//    (Compass heading/h2). Genau ein Wort (der Name) traegt das Gold.
//  - page:  jede andere Seite. Titel in Young Serif 32 px, darunter eine
//    Unterzeile in Inclusive Sans 14 px, hoechstens 68 Zeichen breit. Aktionen
//    rechts auf der Grundlinie.
//
// Seiten ohne Begruessung sind Unterseiten, auch die Admin-Startseite "Heute".
//
// Seiten mit eigenem Kopfaufbau (Symbol links, Zaehler neben dem Titel) setzen
// nur die Klassen; der Waechter lib/pageHeader.guard.test.ts haelt, dass keine
// Arbeitsbereichs-Seite ihre h1 wieder von Hand setzt.

/** 28 px unter sm: "Benachrichtigungen" lief in 32 px bei 360 px ueber den Rand. */
export const PAGE_TITLE = 'font-title text-[28px] leading-tight text-fg sm:text-[32px]';
export const PAGE_SUB = 'mt-1.5 max-w-[68ch] font-copy text-[14px] leading-normal text-fg-secondary';
export const START_TITLE = 'font-copy text-[24px] font-semibold leading-tight text-fg';
/** Abschnittstitel innerhalb einer Seite: Compass heading/h5, Inclusive Sans 16 px, Gewicht 600.
 *  Titel unter 32 px sind nie fett und nie Serif (Typo-Konzept 7, 29.11.2026). */
export const SECTION_TITLE = 'font-copy text-h5 font-semibold text-fg';
/** Inhaltsbreite der Arbeitsbereiche. */
export const WORKSPACE_WIDTH = 'mx-auto max-w-[1140px]';

export interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Sekundaer- oder Ghost-Knoepfe; die Hauptaktion des Arbeitsbereichs sitzt in der Kopfleiste. */
  actions?: React.ReactNode;
  variant?: 'page' | 'start';
  className?: string;
}

export function PageHeader({ title, subtitle, actions, variant = 'page', className }: PageHeaderProps) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-x-6 gap-y-3', className)}>
      <div className="min-w-0">
        <h1 className={variant === 'start' ? START_TITLE : PAGE_TITLE}>{title}</h1>
        {subtitle && <p className={PAGE_SUB}>{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}
