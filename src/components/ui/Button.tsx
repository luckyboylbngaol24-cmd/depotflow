import { Loader2 } from 'lucide-react';
import React from 'react';
import { cn } from '../../lib/cn';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-[14px] font-semibold transition-all duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 disabled:pointer-events-none disabled:opacity-45 active:scale-[0.97]',
        variant === 'primary' &&
          'bg-teal-600 text-white shadow-[0_8px_20px_-6px_rgba(13,148,136,0.48)] hover:bg-teal-500 dark:bg-teal-500 dark:text-[#04211E] dark:shadow-[0_8px_22px_-6px_rgba(45,212,191,0.38)] dark:hover:bg-teal-400',
        variant === 'secondary' &&
          'bg-teal-500/12 text-teal-700 hover:bg-teal-500/18 dark:bg-teal-400/15 dark:text-teal-300 dark:hover:bg-teal-400/22',
        variant === 'outline' &&
          'border border-black/[0.08] bg-white text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-slate-50 dark:border-white/[0.12] dark:bg-[#2C2C2E] dark:text-[#F5F5F7] dark:hover:bg-[#3A3A3C]',
        variant === 'ghost' &&
          'bg-transparent text-slate-600 hover:bg-black/[0.05] dark:text-[#98989D] dark:hover:bg-white/[0.08] dark:hover:text-white',
        variant === 'danger' &&
          'bg-rose-600 text-white shadow-[0_6px_16px_-6px_rgba(225,29,72,0.45)] hover:bg-rose-500 dark:bg-rose-500 dark:hover:bg-rose-400',
        size === 'sm' && 'min-h-[38px] px-3 py-1.5 text-[12.5px]',
        size === 'md' && 'min-h-[46px] px-4 py-2.5 text-[14px]',
        size === 'lg' && 'min-h-[52px] px-5 py-3 text-[15px]',
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
};
