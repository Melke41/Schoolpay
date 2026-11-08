import React from 'react';

export interface BadgeProps {
  variant?: 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'telebirr' | 'cbe';
  size?: 'sm' | 'md';
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  size = 'sm',
  dot = false,
  children,
  className = '',
}) => {
  const variantStyles = {
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    warning: 'bg-amber-50 text-amber-700 border-amber-200/70',
    error: 'bg-rose-50 text-rose-700 border-rose-200/70',
    info: 'bg-electric-50 text-electric-700 border-electric-200/70',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200/70',
    telebirr: 'bg-telebirr-light text-telebirr border-telebirr-border',
    cbe: 'bg-cbe-light text-cbe border-cbe-border',
  };

  const dotColorStyles = {
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    error: 'bg-rose-500',
    info: 'bg-electric-500',
    neutral: 'bg-slate-400',
    telebirr: 'bg-telebirr',
    cbe: 'bg-cbe',
  };

  const sizeStyles = {
    sm: 'text-xs px-2.5 py-0.5 gap-1.5',
    md: 'text-sm px-3 py-1 gap-2',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full font-medium border ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColorStyles[variant]}`}
          aria-hidden="true"
        />
      )}
      <span>{children}</span>
    </span>
  );
};

export default Badge;
