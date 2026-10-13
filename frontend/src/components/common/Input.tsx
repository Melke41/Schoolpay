import React, { forwardRef } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, className = '', id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-gray-700 mb-1">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={`w-full border rounded-lg px-3 py-2 text-sm outline-none transition-colors ${
            error
              ? 'border-red-500 focus:ring-2 focus:ring-red-500 focus:border-red-500'
              : 'border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'
          } ${className}`}
          {...props}
        />
        {error && <p className="text-red-600 text-xs mt-1">{error}</p>}
        {hint && !error && <p className="text-gray-500 text-xs mt-1">{hint}</p>}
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

