import React from 'react';
import { cn } from '@ui/lib/utils';

// Ersetzt components/ui/Card.tsx des Webs (Tausch in vite.config.ts): gleiche
// Namen und Props, aber keine Karte. Der Inhalt liegt direkt auf dem
// Hintergrund, eine feine Linie trennt die Bereiche (Festlegung 21.12.2026).

export type CardStyleVariant = 'outlined' | 'filled' | 'elevated' | 'workspace';
export const WORKSPACE_CARD = 'holo-card';
export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean; selected?: boolean; styleVariant?: CardStyleVariant; disabled?: boolean;
}
export const Card = React.forwardRef<HTMLDivElement, CardProps>(({ className, interactive, selected, styleVariant: _style, disabled, ...props }, ref) => (
  <div ref={ref} aria-disabled={disabled || undefined}
    className={cn('holo-panel', interactive && !disabled && 'cursor-pointer hover:bg-surface-hover', selected && 'bg-surface-secondary', disabled && 'pointer-events-none opacity-60', className)} {...props} />
));
Card.displayName = 'Card';

const part = (name: string, base: string) => {
  const C = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => <div ref={ref} className={cn(base, className)} {...props} />);
  C.displayName = name;
  return C;
};
export const CardHeader = part('CardHeader', 'flex flex-col space-y-1.5 py-3');
export const CardContent = part('CardContent', 'pb-3');
export const CardFooter = part('CardFooter', 'flex items-center pb-3');
export const CardDescription = part('CardDescription', 'text-body-sm text-fg-secondary');
export const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(({ className, ...props }, ref) => (
  <h3 ref={ref} className={cn('text-[15px] font-semibold text-fg', className)} {...props} />
));
CardTitle.displayName = 'CardTitle';
