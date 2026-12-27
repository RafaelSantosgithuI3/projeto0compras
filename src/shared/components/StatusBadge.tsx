import { type ReactNode } from 'react';
import { cn } from '../utils/cn';

export type BadgeVariant = 'emerald' | 'amber' | 'rose' | 'sky' | 'slate';

export interface StatusBadgeProps {
  variant?: BadgeVariant;
  dot?: boolean;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

const badgeStyles: Record<BadgeVariant, string> = {
  emerald: 'bg-[#10b981]/15 text-[#34d399] border-[#10b981]/35',
  amber: 'bg-[#f59e0b]/15 text-[#fbbf24] border-[#f59e0b]/35',
  rose: 'bg-[#ef4444]/15 text-[#f87171] border-[#ef4444]/35',
  sky: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
  slate: 'bg-[#3c3c3c] text-[#b0b0b0] border-[#4a4a4a]',
};

const dotStyles: Record<BadgeVariant, string> = {
  emerald: 'bg-[#10b981]',
  amber: 'bg-[#f59e0b]',
  rose: 'bg-[#ef4444]',
  sky: 'bg-sky-400',
  slate: 'bg-[#b0b0b0]',
};

export function StatusBadge({
  variant = 'slate',
  dot = false,
  icon,
  children,
  className,
}: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap',
        badgeStyles[variant],
        className,
      )}
    >
      {dot ? <span className={cn('h-1.5 w-1.5 rounded-full', dotStyles[variant])} /> : null}
      {icon}
      {children}
    </span>
  );
}
