import React from 'react';
import { cn } from '../../lib/cn';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'teal' | 'indigo' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'neutral', className }) => {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold',
        (variant === 'teal' || variant === 'indigo') &&
          'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300',
        variant === 'success' && 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
        variant === 'warning' && 'bg-amber-500/15 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
        variant === 'danger' && 'bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
        variant === 'info' && 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
        variant === 'neutral' && 'bg-black/[0.06] text-slate-600 dark:bg-white/[0.1] dark:text-[#AEAEB2]',
        className,
      )}
    >
      {children}
    </span>
  );
};
