import React, { forwardRef, useState } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  floatingLabel?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      hint,
      className = '',
      id,
      floatingLabel = false,
      value,
      defaultValue,
      onChange,
      onFocus,
      onBlur,
      placeholder,
      ...props
    },
    ref
  ) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
    const [isFocused, setIsFocused] = useState(false);
    const [hasContent, setHasContent] = useState(
      Boolean(value !== undefined ? value : defaultValue)
    );

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(true);
      onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(false);
      setHasContent(Boolean(e.target.value));
      onBlur?.(e);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setHasContent(Boolean(e.target.value));
      onChange?.(e);
    };

    const feedbackId = inputId && (error || hint) ? `${inputId}-feedback` : undefined;

    const baseInputStyles =
      'w-full bg-white text-slate-900 text-[18px] md:text-[16px] outline-none transition-[border-color,box-shadow,color,background-color] duration-150 ease-out placeholder:text-[18px] md:placeholder:text-[16px] placeholder:text-slate-600';

    const stateStyles = error
      ? 'border-[1.5px] border-red-500 focus:border-red-500 focus:ring-4 focus:ring-red-500/15'
      : 'border-[1.5px] border-slate-300 focus:border-[#46319B] focus:ring-4 focus:ring-[#46319B]/15 hover:border-slate-400';

    if (floatingLabel && label) {
      const isFloating = isFocused || hasContent || Boolean(value);

      return (
        <div className="w-full">
          <div className="relative">
            <input
              ref={ref}
              id={inputId}
              value={value}
              defaultValue={defaultValue}
              onChange={handleChange}
              onFocus={handleFocus}
              onBlur={handleBlur}
              placeholder={isFloating ? placeholder : ' '}
              aria-invalid={error ? true : undefined}
              aria-describedby={feedbackId}
              className={`${baseInputStyles} h-[52px] md:h-[48px] rounded-[10px] px-3.5 py-2.5 ${stateStyles} ${className}`}
              {...props}
            />
            <label
              htmlFor={inputId}
              className={`absolute left-3 transition-[top,transform,font-size,color] duration-150 ease-out pointer-events-none text-[18px] md:text-[16px] ${
                isFloating
                  ? '-top-3 bg-white px-1.5 font-semibold ' +
                    (error ? 'text-red-600' : isFocused ? 'text-[#46319B]' : 'text-slate-600')
                  : 'top-1/2 -translate-y-1/2 px-0.5 text-slate-600'
              }`}
            >
              {label}
            </label>
          </div>
          {error && <p id={feedbackId} className="text-red-600 text-[18px] md:text-[16px] mt-1.5 font-medium transition-opacity duration-150" style={{ animation: 'modal-backdrop-in 150ms ease-out' }}>{error}</p>}
          {hint && !error && <p id={feedbackId} className="text-slate-600 text-[18px] md:text-[16px] mt-1.5">{hint}</p>}
        </div>
      );
    }

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-[18px] md:text-[16px] font-semibold text-slate-700 mb-1.5">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          value={value}
          defaultValue={defaultValue}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={feedbackId}
          className={`${baseInputStyles} h-[52px] md:h-[48px] rounded-[10px] px-3.5 py-2.5 ${stateStyles} ${className}`}
          {...props}
        />
        {error && <p id={feedbackId} className="text-red-600 text-[18px] md:text-[16px] mt-1.5 font-medium transition-opacity duration-150" style={{ animation: 'modal-backdrop-in 150ms ease-out' }}>{error}</p>}
        {hint && !error && <p id={feedbackId} className="text-slate-600 text-[18px] md:text-[16px] mt-1.5">{hint}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';

export const validateEthiopianPhone = (
  phone: string
): string | undefined => {
  if (!phone) return 'Phone number is required';
  const cleaned = phone.replace(/[\s-]/g, '');
  if (!/^(\+251|251|0)[79]\d{8}$/.test(cleaned)) {
    return 'Invalid phone. Use format: 09XXXXXXXX or 07XXXXXXXX';
  }
  return undefined;
};

export const validateEmail = (
  email: string
): string | undefined => {
  if (!email || !email.trim()) {
    return 'Contact email is required';
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    return 'Please enter a valid email address';
  }
  return undefined;
};

export const validateAmount = (
  value: string | number
): string | undefined => {
  const num = typeof value === 'number' ? value : parseFloat(String(value));
  if (isNaN(num) || num <= 0) {
    return 'Amount must be greater than 0';
  }
  if (num > 100000) {
    return 'Amount exceeds maximum allowed (100,000 ETB)';
  }
  return undefined;
};

export const validateName = (
  name: string
): string | undefined => {
  if (!name || name.trim().length < 2) {
    return 'Name must be at least 2 characters';
  }
  if (name.length > 100) {
    return 'Name must be under 100 characters';
  }
  if (/<script|javascript:|on\w+=/i.test(name)) {
    return 'Name contains invalid characters';
  }
  return undefined;
};

export default Input;
