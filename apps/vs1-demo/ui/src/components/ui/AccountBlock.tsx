import React from 'react';
import { Avatar } from './Avatar';
import { cn } from '../../lib/utils';

// ─── AccountBlock ─────────────────────────────────────────────────────────────
// Mirrors the Compass "AppShell / Account Block" (2503:2354). Der Kontoblock am
// Fuss der Seitenleiste, gleich in Nutzer-, Anbieter- und Admin-Bereich
// (Canvas-Wahl 2B, 06.12.2026): Avatar, Name, darunter "Abmelden".
//
// Bis dahin stand das Konto in der Kopfleiste (Nutzer, Anbieter) bzw. gab es
// im Admin gar kein "Abmelden". Die Kopfleiste traegt jetzt nur noch die
// Werkzeuge der Rolle.

/** Initialen aus einem Namen: die Anfangsbuchstaben der ersten zwei Woerter. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/[\s&·-]+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  return words.slice(0, 2).map((w) => Array.from(w)[0]).join('').toUpperCase();
}

export interface AccountBlockProps {
  /** Firmen- oder Rollenname. Fehlt er, steht nur "Abmelden" neben dem Platzhalter-Avatar — kein erfundener Name. */
  name?: string | null;
  /** Ueberschreibt die aus dem Namen abgeleiteten Initialen. */
  initials?: string;
  signOutLabel: string;
  onSignOut: () => void;
  className?: string;
}

export function AccountBlock({ name, initials, signOutLabel, onSignOut, className }: AccountBlockProps) {
  const ini = initials ?? (name ? initialsOf(name) : undefined);
  return (
    <div className={cn('flex items-center gap-2.5', className)} data-account-block>
      <Avatar size="sm" initials={ini || undefined} tone="accent" className="shrink-0" />
      <div className="min-w-0 flex-1 leading-tight">
        {name && <p className="truncate text-[12px] font-semibold text-fg" title={name}>{name}</p>}
        {/* 24 px Zielhoehe (WCAG 2.2, 2.5.8); -mx-1 haelt den Text buendig mit dem Namen. */}
        <button
          type="button"
          onClick={onSignOut}
          className="-mx-1 inline-flex min-h-6 items-center rounded px-1 text-[12px] text-fg-secondary transition-colors hover:text-fg"
        >
          {signOutLabel}
        </button>
      </div>
    </div>
  );
}

/** Rollenname unter dem Logo (Anbieter, Admin): steht darunter, nicht daneben —
 *  neben dem Lockup lief er bei laengeren Sprachen ueber die 240-px-Spur.
 *  accent-STRONG: Kleintext braucht 4,5:1, Gold-500 misst 2,10 auf der hellen
 *  Seitenleiste. */
export const ROLE_TAG = 'text-[11px] font-bold uppercase leading-4 tracking-[0.08em] text-fg-accent-strong';
