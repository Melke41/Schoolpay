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

    const baseInputStyles =
      'w-full bg-white text-slate-900 text-sm outline-none transition-[border-color,box-shadow,color,background-color] duration-150 ease-out placeholder:text-slate-400';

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
              className={`${baseInputStyles} h-[46px] rounded-[10px] px-3.5 pt-4 pb-1 text-sm ${stateStyles} ${className}`}
              {...props}
            />
            <label
              htmlFor={inputId}
              className={`absolute left-3.5 transition-[top,font-size,color] duration-150 ease-out pointer-events-none ${
                isFloating
                  ? 'top-1.5 text-[10px] font-semibold ' +
                    (error ? 'text-red-600' : isFocused ? 'text-[#46319B]' : 'text-slate-500')
                  : 'top-3 text-sm text-slate-400'
              }`}
            >
              {label}
            </label>
          </div>
          {error && <p className="text-red-600 text-xs mt-1.5 font-medium transition-opacity duration-150" style={{ animation: 'modal-backdrop-in 150ms ease-out' }}>{error}</p>}
          {hint && !error && <p className="text-slate-500 text-xs mt-1.5">{hint}</p>}
        </div>
      );
    }

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-semibold text-slate-700 mb-1.5">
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
          className={`${baseInputStyles} h-[46px] rounded-[10px] px-3.5 py-2.5 ${stateStyles} ${className}`}
          {...props}
        />
        {error && <p className="text-red-600 text-xs mt-1.5 font-medium transition-opacity duration-150" style={{ animation: 'modal-backdrop-in 150ms ease-out' }}>{error}</p>}
        {hint && !error && <p className="text-slate-500 text-xs mt-1.5">{hint}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';

export const validateEthiopianPhone = (
  phone: string
): string | undefined => {
  if (!phone) return 'Phone number is required';
  const cleaned = phone.replace(/[\s\-]/g, '');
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
