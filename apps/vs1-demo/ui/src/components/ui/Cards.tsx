import React from 'react';
import { cn } from '../../lib/utils';
import { Card } from './Card';
import { Stat, type StatTrend } from './Stat';
import { RiskBadge, type RiskLevel } from './RiskBadge';
import { Badge, type BadgeTone } from './Badge';
import { Skeleton } from './Skeleton';

// ─── Card variants ────────────────────────────────────────────────────────────
// Compass "Cards" page (663:2): KPI Card · Audit Card · Entity Card. Compositions
// over the base Card + Stat / RiskBadge / Avatar / Badge. All light + dark.

// KPI Card (Trend) — a metric tile. Trend axis: Up/Down/Neutral/Loading (668:114).
export interface KPICardProps {
  label: React.ReactNode;
  value: React.ReactNode;
  trend?: StatTrend;
  /** Loading state — renders a skeleton placeholder instead of the value/trend. */
  loading?: boolean;
  className?: string;
}
export function KPICard({ label, value, trend, loading, className }: KPICardProps) {
  return (
    <Card className={cn('p-5', className)}>
      {loading ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton variant="rect" width="40%" height={12} />
          <Skeleton variant="rect" width="60%" height={28} />
          <Skeleton variant="rect" width="50%" height={12} />
        </div>
      ) : (
        <Stat label={label} value={value} trend={trend} />
      )}
    </Card>
  );
}

// Audit Card (Risk × Status) — a compliance item.
export interface AuditCardProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  risk: RiskLevel;
  riskLabel?: React.ReactNode;
  status?: React.ReactNode;
  statusTone?: BadgeTone;
  date?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}
export function AuditCard({ title, description, risk, riskLabel, status, statusTone = 'neutral', date, action, className }: AuditCardProps) {
  return (
    <Card className={cn('p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <RiskBadge level={risk} size="sm">
          {riskLabel ?? risk}
        </RiskBadge>
        {status && (
          <Badge tone={statusTone} appearance="soft" size="sm">
            {status}
          </Badge>
        )}
      </div>
      <p className="mt-3 text-[15px] font-semibold leading-snug text-fg">{title}</p>
      {description && <p className="mt-1 text-body-sm leading-relaxed text-fg-secondary">{description}</p>}
      {(date || action) && (
        <div className="mt-4 flex items-center justify-between gap-3">
          {date ? <span className="text-[12px] text-fg-tertiary">{date}</span> : <span />}
          {action}
        </div>
      )}
    </Card>
  );
}

// Entity Card — provider / company row. Type Client/Activity/Person/Notification/
// Mention × State Default/Unread × Layout Desktop/Mobile (672:176). Type presets
// stay caller-driven via avatar/badge/trailing; State is the `unread` flag
// (petrol accent + bold title).
//
// Layout (Canvas-Wahl A, 2026-12-05): 'desktop' ist die bisherige Zeile, Titel
// und Meta einzeilig gekuerzt. 'mobile' ist der Compass-Aufbau Layout=Mobile:
// Titel und Meta brechen um, `footer` steht als letzte Zeile ("Art · Zeit"),
// badge und trailing entfallen — nichts wird abgeschnitten, die Karte waechst.
// 'responsive' schaltet bei 600 px (Tailwind `sm`) zwischen beiden um.
export type EntityCardLayout = 'desktop' | 'mobile' | 'responsive';

// Je Layout die Klassen der sechs Stellen, ausgeschrieben statt zusammengesetzt:
// Tailwind findet nur Klassennamen, die woertlich im Quelltext stehen.
const ENTITY_LAYOUT: Record<EntityCardLayout, {
  row: string; content: string; title: string; titleDefault: string; titleUnread: string;
  meta: string; aside: string; footer: string; unreadPad: string;
}> = {
  desktop: {
    row: 'items-center',
    content: '',
    title: 'truncate',
    titleDefault: 'font-semibold',
    titleUnread: 'font-bold',
    meta: 'truncate text-body-sm',
    aside: '',
    footer: 'hidden',
    unreadPad: 'pl-5',
  },
  mobile: {
    row: 'items-start',
    content: 'flex flex-col gap-1',
    title: 'break-words text-[14px] leading-[1.4]',
    titleDefault: 'font-medium',
    titleUnread: 'font-semibold',
    meta: 'break-words text-[13px] leading-[1.45]',
    aside: 'hidden',
    footer: '',
    unreadPad: '',
  },
  responsive: {
    row: 'items-start sm:items-center',
    content: 'flex flex-col gap-1 sm:block',
    title: 'break-words text-[14px] leading-[1.4] sm:truncate sm:text-[length:inherit] sm:leading-[inherit]',
    titleDefault: 'font-medium sm:font-semibold',
    titleUnread: 'font-semibold sm:font-bold',
    meta: 'break-words text-[13px] leading-[1.45] sm:truncate sm:text-body-sm',
    aside: 'hidden sm:block',
    footer: 'sm:hidden',
    unreadPad: 'sm:pl-5',
  },
};

export interface EntityCardProps {
  avatar?: React.ReactNode;
  name: React.ReactNode;
  meta?: React.ReactNode;
  badge?: React.ReactNode;
  trailing?: React.ReactNode;
  /** Fusszeile im Mobile-Aufbau ("Art · Zeit"). Sagt dort, was badge und
   *  trailing im Desktop-Aufbau sagen; im Desktop-Aufbau unsichtbar. */
  footer?: React.ReactNode;
  /** Siehe Kommentar oben. Standard 'desktop' — bestehende Aufrufer bleiben, wie sie sind. */
  layout?: EntityCardLayout;
  interactive?: boolean;
  selected?: boolean;
  /** Unread state — petrol left-accent strip + bolder title. */
  unread?: boolean;
  /** Text fuer Screenreader vor dem Titel, wenn `unread` gesetzt ist. Der
   *  Zustand ist sonst nur Streifen und Schriftstaerke. */
  unreadLabel?: string;
  onClick?: () => void;
  className?: string;
}
export function EntityCard({
  avatar, name, meta, badge, trailing, footer, layout = 'desktop',
  interactive, selected, unread, unreadLabel, onClick, className,
}: EntityCardProps) {
  const l = ENTITY_LAYOUT[layout];
  return (
    <Card
      interactive={interactive}
      selected={selected}
      onClick={onClick}
      className={cn('relative p-4', unread && l.unreadPad, className)}
      data-slot="entity-card"
    >
      {unread && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-brand" />}
      <div className={cn('flex gap-3', l.row)}>
        {avatar}
        <div className={cn('min-w-0 flex-1', l.content)}>
          <div className="flex min-w-0 items-center gap-2">
            <p data-slot="title" className={cn('min-w-0 text-fg', l.title, unread ? l.titleUnread : l.titleDefault)}>
              {unread && unreadLabel && <span className="sr-only">{unreadLabel}: </span>}
              {name}
            </p>
            {badge && <span className={cn('shrink-0', l.aside)}>{badge}</span>}
          </div>
          {meta && <p data-slot="meta" className={cn('text-fg-secondary', l.meta)}>{meta}</p>}
          {footer && <p data-slot="footer" className={cn('text-[12px] leading-[1.45] text-fg-tertiary', l.footer)}>{footer}</p>}
        </div>
        {trailing && <div className={cn('shrink-0', l.aside)}>{trailing}</div>}
      </div>
    </Card>
  );
}
