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
    success: 'bg-[#F3F2F9] text-[#46319B] border-[#46319B]/25',
    warning: 'bg-[#FFF0EB] text-[#9A3412] border-[#C2410C]/30',
    error: 'bg-[#FFF0EB] text-[#9A3412] border-[#C2410C]/40',
    info: 'bg-[#F3F2F9] text-[#46319B] border-[#46319B]/25',
    neutral: 'bg-[#F4F6F8] text-[#15151B] border-[#E1E7EC]',
    telebirr: 'bg-[#F3F2F9] text-[#46319B] border-[#46319B]/25',
    cbe: 'bg-[#FFF0EB] text-[#9A3412] border-[#C2410C]/30',
    orange: 'bg-[#FFF0EB] text-[#9A3412] border-[#C2410C]/30',
  };

  const dotColorStyles = {
    success: 'bg-[#46319B]',
    warning: 'bg-[#C2410C]',
    error: 'bg-[#C2410C]',
    info: 'bg-[#46319B]',
    neutral: 'bg-[#4B4B53]',
    telebirr: 'bg-[#46319B]',
    cbe: 'bg-[#C2410C]',
    orange: 'bg-[#C2410C]',
  };

  const sizeStyles = {
    sm: 'text-[18px] md:text-[16px] leading-snug px-3 py-1 gap-1.5',
    md: 'text-[18px] md:text-[16px] leading-snug px-3.5 py-1.5 gap-2',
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
