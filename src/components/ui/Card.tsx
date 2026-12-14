import React from 'react';
import { cn } from '../../lib/cn';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className,
  ...props
}) => {
  return (
    <div
      className={cn('ios-card rounded-[22px] p-4 text-slate-900 dark:text-[#F5F5F7]', className)}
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
  <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
    <div>
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.05em] text-slate-500 dark:text-[#98989D]">
        {title}
      </h2>
      {subtitle && <p className="mt-0.5 text-[12px] text-slate-500 dark:text-[#8E8E93]">{subtitle}</p>}
    </div>
    {action}
  </div>
);
