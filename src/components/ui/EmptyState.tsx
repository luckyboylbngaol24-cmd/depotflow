import React from 'react';
import { cn } from '../../lib/cn';

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D5E0DD] bg-white px-6 py-10 text-center">
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#DDF2ED] text-[#176B61]">
      {icon}
    </div>
    <h3 className="text-sm font-bold text-[#202B29]">{title}</h3>
    <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#5B6B68]">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse rounded-xl bg-[#E6ECEA]', className)} />
);
