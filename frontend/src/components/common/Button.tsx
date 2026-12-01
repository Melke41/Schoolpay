import React from 'react';

export interface ButtonProps {
  id?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'gradient' | 'orange' | 'payo';
  size?: 'sm' | 'md' | 'lg';
  rounded?: 'full' | 'xl' | 'lg' | 'default';
  pill?: boolean;
  glow?: boolean;
  loading?: boolean;
  disabled?: boolean;
  static?: boolean;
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
  static: isStatic = false,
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

  // Emil Kowalski & better-ui: 150ms ease-out, scale to 0.96 on press, explicit properties only
  const tapScale = isStatic ? '' : 'enabled:active:scale-[0.96] motion-reduce:transform-none';

  const baseStyles =
    `inline-flex items-center justify-center font-semibold transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-150 ease-out focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none select-none ${tapScale}`;

  // Optical alignment: 2px less padding on trailing side when icon is present
  const sizeStyles = {
    sm: iconArrow ? 'min-h-[40px] text-[18px] md:text-[16px] ps-4 pe-3.5 py-2 gap-1.5' : 'min-h-[40px] text-[18px] md:text-[16px] px-4 py-2 gap-1.5',
    md: iconArrow ? 'min-h-[46px] text-[18px] md:text-[16px] ps-5 pe-4 py-2.5 gap-2' : 'min-h-[46px] text-[18px] md:text-[16px] px-5 py-2.5 gap-2',
    lg: iconArrow ? 'min-h-[54px] text-lg ps-7 pe-6 py-3 gap-2.5' : 'min-h-[54px] text-lg px-7 py-3 gap-2.5',
  };

  const variantStyles = {
    primary:
      'bg-[#46319B] text-white [@media(hover:hover)]:hover:bg-[#382580] [@media(hover:hover)]:hover:shadow-md shadow-sm focus:ring-[#46319B]',
    secondary:
      'border border-[#E1E7EC] bg-white text-[#15151B] [@media(hover:hover)]:hover:bg-[#F3F2F9] [@media(hover:hover)]:hover:border-slate-400 shadow-xs focus:ring-[#46319B]',
    danger:
      'bg-[#C2410C] text-white [@media(hover:hover)]:hover:bg-[#9A2B00] shadow-sm [@media(hover:hover)]:hover:shadow-md focus:ring-[#C2410C]',
    ghost:
      'text-[#15151B] [@media(hover:hover)]:hover:text-[#46319B] [@media(hover:hover)]:hover:bg-[#F3F2F9] shadow-none focus:ring-[#46319B]',
    gradient:
      'bg-gradient-to-r from-[#46319B] to-[#C2410C] text-white shadow-md focus:ring-[#46319B]',
    orange:
      'bg-[#C2410C] text-white [@media(hover:hover)]:hover:bg-[#9A2B00] shadow-md focus:ring-[#C2410C]',
    payo:
      'bg-[#46319B] text-white [@media(hover:hover)]:hover:bg-[#382580] shadow-md focus:ring-[#46319B]',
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
              className="w-4 h-4 ml-1 transition-transform duration-150 ease-out group-hover:translate-x-1 rtl:-scale-x-100 motion-reduce:transform-none"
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
