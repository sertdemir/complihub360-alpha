import React from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

// ─── Tag ──────────────────────────────────────────────────────────────────────
// Compass "Tag" (Badge page). A pill label — like Badge but always rounded-full,
// optional leading node + removable ✕. Light + dark.

export type TagTone = 'neutral' | 'brand' | 'success' | 'warning' | 'error' | 'info';
const TONE: Record<TagTone, string> = {
  neutral: 'bg-neutral-100 text-neutral-700 dark:bg-white/10 dark:text-neutral-200',
  brand: 'bg-primary-50 text-primary-700 dark:bg-primary-500/25 dark:text-primary-200',
  // Status-Toene, Wahl 1A (06.12.2026), wie Badge: Statusflaeche, Kontur in
  // color/border/{status}, Text in der normalen Textfarbe. Kein dark:-Rezept.
  success: 'bg-success-bg text-fg ring-1 ring-inset ring-stroke-success',
  warning: 'bg-warning-bg text-fg ring-1 ring-inset ring-stroke-warning',
  error: 'bg-error-bg text-fg ring-1 ring-inset ring-stroke-error',
  info: 'bg-info-bg text-fg ring-1 ring-inset ring-stroke-info',
};

export interface TagProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: TagTone;
  leading?: React.ReactNode;
  onRemove?: () => void;
}

export function Tag({ tone = 'neutral', leading, onRemove, className, children, ...rest }: TagProps) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium', TONE[tone], className)} {...rest}>
      {leading}
      {children}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label="Remove" className="-mr-0.5 rounded-full opacity-70 hover:opacity-100">
          <X size={12} strokeWidth={2.5} />
        </button>
      )}
    </span>
  );
}
