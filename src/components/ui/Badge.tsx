import React from 'react';
import { cn } from '../../lib/cn';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'teal' | 'success' | 'warning' | 'danger' | 'neutral';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'neutral', className }) => {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
        variant === 'teal' && 'bg-[#DDF2ED] text-[#176B61]',
        variant === 'success' && 'bg-emerald-100 text-[#168A5B]',
        variant === 'warning' && 'bg-amber-100 text-[#9A5B06]',
        variant === 'danger' && 'bg-red-100 text-[#C83A3A]',
        variant === 'neutral' && 'bg-[#EDF2F0] text-[#4E5E5B]',
        className,
      )}
    >
      {children}
    </span>
  );
};
