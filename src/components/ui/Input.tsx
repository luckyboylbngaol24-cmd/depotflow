import React from 'react';
import { cn } from '../../lib/cn';

interface FieldWrapperProps {
  label?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}

export const FieldWrapper: React.FC<FieldWrapperProps> = ({
  label,
  error,
  hint,
  required,
  children,
}) => (
  <div className="space-y-1.5">
    {label && (
      <label className="block text-xs font-semibold text-[#3C4B48]">
        {label}
        {required && <span className="ml-0.5 text-[#C83A3A]">*</span>}
      </label>
    )}
    {children}
    {hint && !error && <p className="text-xs text-[#5B6B68]">{hint}</p>}
    {error && <p className="text-xs font-medium text-[#C83A3A]">{error}</p>}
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
        'min-h-[46px] w-full rounded-xl border border-[#D5E0DD] bg-white px-3.5 py-2.5 text-[#202B29] placeholder:text-[#8E9E9B] focus:border-[#176B61] focus:outline-none focus:ring-2 focus:ring-[#DDF2ED] disabled:bg-[#F3F6F5]',
        error && 'border-[#C83A3A] focus:border-[#C83A3A] focus:ring-red-100',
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
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#5B6B68]">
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
            'tabular-nums min-h-[46px] w-full rounded-xl border border-[#D5E0DD] bg-white pl-10 pr-3.5 py-2.5 font-semibold text-[#202B29] placeholder:font-normal placeholder:text-[#8E9E9B] focus:border-[#176B61] focus:outline-none focus:ring-2 focus:ring-[#DDF2ED] disabled:bg-[#F3F6F5]',
            error && 'border-[#C83A3A]',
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
      className={cn(
        'min-h-[46px] w-full rounded-xl border border-[#D5E0DD] bg-white px-3.5 py-2.5 text-[#202B29] focus:border-[#176B61] focus:outline-none focus:ring-2 focus:ring-[#DDF2ED] disabled:bg-[#F3F6F5]',
        error && 'border-[#C83A3A]',
        className,
      )}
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
        'w-full rounded-xl border border-[#D5E0DD] bg-white px-3.5 py-2.5 text-[#202B29] placeholder:text-[#8E9E9B] focus:border-[#176B61] focus:outline-none focus:ring-2 focus:ring-[#DDF2ED]',
        error && 'border-[#C83A3A]',
        className,
      )}
      {...props}
    />
  </FieldWrapper>
);
