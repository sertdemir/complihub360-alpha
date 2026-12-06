import React from 'react';
import { cn } from '../../lib/utils';

// ─── TableMobileRow ───────────────────────────────────────────────────────────
// Mirrors the Compass "Table Mobile Row" (1442:777): compact 44px list row for
// mobile — Title + Sub on the left, Value + status pill on the right. The status
// drives the pill (Wahl 1A: Flaeche color/bg/{status}-light, Kontur
// color/border/{status}, Text normal, der Punkt traegt den Ton). For richer rows
// (multi-field) use <TableMobileCard>. Light + dark.

export type MobileRowStatus = 'success' | 'error' | 'warning' | 'info' | 'neutral';

const PILL: Record<MobileRowStatus, { pill: string; dot: string }> = {
  success: { pill: 'bg-success-bg border-stroke-success text-fg', dot: 'bg-icon-success' },
  error: { pill: 'bg-error-bg border-stroke-error text-fg', dot: 'bg-icon-error' },
  warning: { pill: 'bg-warning-bg border-stroke-warning text-fg', dot: 'bg-icon-warning' },
  info: { pill: 'bg-info-bg border-stroke-info text-fg', dot: 'bg-icon-info' },
  neutral: { pill: 'bg-surface-secondary border-stroke text-fg-secondary', dot: 'bg-fg-tertiary' },
};

export interface TableMobileRowProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode;
  /** Secondary line under the title (period, date, owner …). */
  sub?: React.ReactNode;
  /** Right-aligned value (amount, count …). */
  value?: React.ReactNode;
  /** Status pill label; hidden when omitted. */
  status?: React.ReactNode;
  statusTone?: MobileRowStatus;
}

export function TableMobileRow({ title, sub, value, status, statusTone = 'neutral', className, ...rest }: TableMobileRowProps) {
  return (
    <div className={cn('flex min-h-[44px] items-center justify-between gap-2.5 py-2', className)} {...rest}>
      <div className="min-w-0">
        <p className="truncate text-[12px] font-semibold text-fg">{title}</p>
        {sub && <p className="truncate text-[10px] text-fg-tertiary">{sub}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        {value != null && <span className="text-[14px] font-medium text-fg">{value}</span>}
        {status != null && (
          <span className={cn('flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium', PILL[statusTone].pill)}>
            <span className={cn('h-[5px] w-[5px] rounded-full', PILL[statusTone].dot)} aria-hidden="true" />
            {status}
          </span>
        )}
      </div>
    </div>
  );
}
