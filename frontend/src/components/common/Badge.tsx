import React from 'react';

export interface BadgeProps {
  variant?: 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'telebirr' | 'cbe' | 'orange';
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
    info: 'bg-[#F3F2F9] text-[#46319B] border-[#CBBEFF]',
    neutral: 'bg-[#F3F2F9] text-[#15151B] border-[#E1E7EC]',
    telebirr: 'bg-telebirr-light text-telebirr border-telebirr-border',
    cbe: 'bg-cbe-light text-cbe border-cbe-border',
    orange: 'bg-[#FFF0EB] text-[#FF4800] border-[#FFD0C0]',
  };

  const dotColorStyles = {
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    error: 'bg-rose-500',
    info: 'bg-[#46319B]',
    neutral: 'bg-[#878787]',
    telebirr: 'bg-telebirr',
    cbe: 'bg-cbe',
    orange: 'bg-[#FF4800]',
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
