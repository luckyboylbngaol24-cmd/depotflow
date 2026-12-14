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
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#176B61] disabled:pointer-events-none disabled:opacity-50 active:scale-[0.99]',
        variant === 'primary' && 'bg-[#176B61] text-white hover:bg-[#12564E] shadow-xs',
        variant === 'secondary' && 'bg-[#DDF2ED] text-[#176B61] hover:bg-[#CBEBE3]',
        variant === 'outline' && 'border border-[#D5E0DD] bg-white text-[#202B29] hover:bg-[#F2F6F5]',
        variant === 'ghost' && 'bg-transparent text-[#202B29] hover:bg-[#EDF2F0]',
        variant === 'danger' && 'bg-[#C83A3A] text-white hover:bg-[#AE2F2F]',
        size === 'sm' && 'min-h-[38px] px-3 py-1.5 text-xs',
        size === 'md' && 'min-h-[46px] px-4 py-2.5 text-sm',
        size === 'lg' && 'min-h-[52px] px-5 py-3 text-base',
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
