import React from 'react';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  variant?: 'default' | 'glass' | 'dark' | 'bento';
  hoverable?: boolean;
  onClick?: () => void;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  padding = 'md',
  variant = 'default',
  hoverable = false,
  onClick,
}) => {
  const paddingStyles = {
    none: '',
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
  };

  const variantStyles = {
    default: 'bg-white border border-[#E1E7EC] shadow-[0_2px_8px_rgba(21,21,27,0.04)] rounded-2xl',
    glass: 'glass-card border border-[#E1E7EC]/80 shadow-[0_4px_16px_rgba(21,21,27,0.06)] rounded-2xl',
    dark: 'bg-[#15151B] border border-[#252526] text-white shadow-xl rounded-2xl',
    bento: 'bg-white border border-[#E1E7EC] shadow-[0_2px_8px_rgba(21,21,27,0.04)] rounded-3xl',
  };

  const hoverStyles = hoverable
    ? 'cursor-pointer transition-[transform,box-shadow,border-color] duration-150 ease-out [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:shadow-payoneer-hover [@media(hover:hover)]:hover:border-slate-300 motion-reduce:transform-none'
    : 'transition-[box-shadow,border-color] duration-150 ease-out';

  return (
    <div
      onClick={onClick}
      className={`${variantStyles[variant]} ${paddingStyles[padding]} ${hoverStyles} ${className}`}
    >
      {children}
    </div>
  );
};

export default Card;
