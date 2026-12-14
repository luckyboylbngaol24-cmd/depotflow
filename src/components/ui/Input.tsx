import React from 'react';
import { cn } from '../../lib/cn';

interface FieldWrapperProps {
  label?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}

const INPUT_CLASS =
  'min-h-[46px] w-full rounded-[14px] border border-black/[0.08] bg-[#F2F2F7]/75 px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-55 dark:border-white/[0.1] dark:bg-[#2C2C2E] dark:text-[#F5F5F7] dark:placeholder:text-[#8E8E93] dark:focus:border-indigo-400 dark:focus:bg-[#1C1C1E]';

export const FieldWrapper: React.FC<FieldWrapperProps> = ({
  label,
  error,
  hint,
  required,
  children,
}) => (
  <div className="space-y-1.5">
    {label && (
      <label className="block text-[12px] font-semibold text-slate-600 dark:text-[#AEAEB2]">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
    )}
    {children}
    {hint && !error && <p className="text-[11.5px] text-slate-500 dark:text-[#8E8E93]">{hint}</p>}
    {error && <p className="text-[11.5px] font-medium text-rose-600 dark:text-rose-400">{error}</p>}
  </div>
);

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input: React.FC<InputProps> = ({ label, error, hint, className, required, ...props }) => (
  <FieldWrapper label={label} error={error} hint={hint} required={required}>
    <input
      required={required}
      className={cn(
        INPUT_CLASS,
        error && 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20',
        className,
      )}
      {...props}
    />
  </FieldWrapper>
);

export interface CurrencyInputProps {
  label?: string;
  value: number;
  onChange: (val: number) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  label,
  value,
  onChange,
  placeholder = '0',
  error,
  hint,
  required,
  disabled,
  id,
}) => {
  const displayValue = value === 0 ? '' : Math.round(value).toLocaleString('id-ID');

  return (
    <FieldWrapper label={label} error={error} hint={hint} required={required}>
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 dark:text-[#8E8E93]">
          Rp
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          disabled={disabled}
          value={displayValue}
          placeholder={placeholder}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '');
            onChange(digits ? Number.parseInt(digits, 10) : 0);
          }}
          className={cn(
            INPUT_CLASS,
            'tabular-nums pl-10 font-semibold placeholder:font-normal',
            error && 'border-rose-500',
          )}
        />
      </div>
    </FieldWrapper>
  );
};

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Select: React.FC<SelectProps> = ({
  label,
  error,
  hint,
  className,
  required,
  children,
  ...props
}) => (
  <FieldWrapper label={label} error={error} hint={hint} required={required}>
    <select
      required={required}
      className={cn(INPUT_CLASS, error && 'border-rose-500', className)}
      {...props}
    >
      {children}
    </select>
  </FieldWrapper>
);

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea: React.FC<TextareaProps> = ({
  label,
  error,
  hint,
  className,
  required,
  ...props
}) => (
  <FieldWrapper label={label} error={error} hint={hint} required={required}>
    <textarea
      required={required}
      className={cn(
        'w-full rounded-[14px] border border-black/[0.08] bg-[#F2F2F7]/75 px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-white/[0.1] dark:bg-[#2C2C2E] dark:text-[#F5F5F7] dark:placeholder:text-[#8E8E93] dark:focus:border-indigo-400 dark:focus:bg-[#1C1C1E]',
        error && 'border-rose-500',
        className,
      )}
      {...props}
    />
  </FieldWrapper>
);
