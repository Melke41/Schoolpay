import React from 'react';

export interface ButtonProps {
  id?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'gradient';
  size?: 'sm' | 'md' | 'lg';
  rounded?: 'full' | 'xl' | 'lg' | 'default';
  pill?: boolean;
  glow?: boolean;
  loading?: boolean;
  disabled?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'button' | 'submit' | 'reset';
  children: React.ReactNode;
  className?: string;
  title?: string;
  iconArrow?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  id,
  variant = 'primary',
  size = 'md',
  rounded = 'full',
  pill,
  glow = false,
  loading = false,
  disabled = false,
  onClick,
  type = 'button',
  children,
  className = '',
  title,
  iconArrow = false,
}) => {
  // Pill prop overrides rounded prop if explicitly passed
  const effectiveRounded = pill ? 'full' : rounded;

  const roundedStyles = {
    full: 'rounded-full',
    xl: 'rounded-xl',
    lg: 'rounded-lg',
    default: 'rounded-lg',
  };

  const baseStyles =
    'inline-flex items-center justify-center font-semibold transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none select-none';

  // Metrics: sm (36px), md (44px), lg (52px)
  const sizeStyles = {
    sm: 'min-h-[36px] text-xs px-3.5 py-1.5 gap-1.5',
    md: 'min-h-[44px] text-sm px-5 py-2.5 gap-2',
    lg: 'min-h-[52px] text-base px-7 py-3 gap-2.5',
  };

  const variantStyles = {
    primary:
      'bg-[#0075E1] text-white hover:bg-[#0060BA] hover:-translate-y-0.5 active:translate-y-0 shadow-btn-primary hover:shadow-btn-primary-hover focus:ring-electric-500',
    secondary:
      'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-electric-500 hover:text-electric-600 hover:-translate-y-0.5 active:translate-y-0 shadow-xs focus:ring-electric-500',
    danger:
      'bg-red-600 text-white hover:bg-red-700 hover:-translate-y-0.5 active:translate-y-0 shadow-sm hover:shadow-md focus:ring-red-500',
    ghost:
      'text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:translate-y-0 shadow-none focus:ring-slate-400',
    gradient:
      'bg-fintech-gradient text-white hover:-translate-y-0.5 active:translate-y-0 shadow-btn-primary hover:shadow-glow-blue focus:ring-electric-500',
  };

  const glowStyle = glow ? 'shadow-glow-blue' : '';

  return (
    <button
      id={id}
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      title={title}
      className={`${baseStyles} ${roundedStyles[effectiveRounded]} ${sizeStyles[size]} ${variantStyles[variant]} ${glowStyle} ${className}`}
    >
      {loading ? (
        <>
          <svg className="animate-spin -ml-1 mr-2 h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          <span>Loading...</span>
        </>
      ) : (
        <>
          {children}
          {iconArrow && (
            <svg
              className="w-4 h-4 ml-1 transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          )}
        </>
      )}
    </button>
  );
};

export default Button;
