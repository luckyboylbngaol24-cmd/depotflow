import React from 'react';
import { cn } from '../../lib/cn';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className,
  ...props
}) => {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[#E3EAE8] bg-white p-4 shadow-[0_1px_3px_rgba(23,107,97,0.04)]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="mb-3 flex items-center justify-between gap-2">
    <div>
      <h2 className="text-sm font-bold tracking-tight text-[#202B29]">{title}</h2>
      {subtitle && <p className="text-xs text-[#5B6B68]">{subtitle}</p>}
    </div>
    {action}
  </div>
);
