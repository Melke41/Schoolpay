import React, { useId } from 'react';

export interface SchoolPayLogoProps {
  variant?: 'dark' | 'light' | 'icon-only';
  size?: 'sm' | 'md' | 'lg';
  showBadge?: boolean;
  badgeText?: string;
  className?: string;
}

export const SchoolPayLogo: React.FC<SchoolPayLogoProps> = ({
  variant = 'dark',
  size = 'md',
  showBadge = false,
  badgeText = 'ETHIOPIA',
  className = '',
}) => {
  const uniqueId = useId().replace(/:/g, '');
  const gradId = `sp-logo-grad-${uniqueId}`;
  const accentGradId = `sp-accent-grad-${uniqueId}`;

  // Dimensions based on size
  const iconSizeMap = {
    sm: { w: 26, h: 26, text: 'text-lg', subtext: 'text-[9px]' },
    md: { w: 34, h: 34, text: 'text-xl', subtext: 'text-[10px]' },
    lg: { w: 42, h: 42, text: 'text-2xl', subtext: 'text-[11px]' },
  };

  const { w, h, text: textSize, subtext: subtextSize } = iconSizeMap[size];

  const isLight = variant === 'light'; // Light text for dark backgrounds
  const isIconOnly = variant === 'icon-only';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* SVG Emblem: Shield + Graduation Crest + Payment Wave */}
      <svg
        width={w}
        height={h}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform duration-300 hover:scale-105"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0075E1" />
            <stop offset="52%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
          <linearGradient id={accentGradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0075E1" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>

        {/* Outer Shield Backing */}
        <path
          d="M20 3L6 8.5V20.2C6 28.8 12 36.3 20 38.5C28 36.3 34 28.8 34 20.2V8.5L20 3Z"
          fill={isLight ? '#1C2541' : '#F1F5F9'}
        />

        {/* Graduation Crest Geometry (Top Diamond Cap) */}
        <path
          d="M20 7L30 11.8L20 16.6L10 11.8L20 7Z"
          fill={`url(#${gradId})`}
        />

        {/* Kinetic Payment Wave Bar 1 */}
        <path
          d="M12 21.5C12 21.5 15.5 24.5 19.5 24.5C23.5 24.5 27 21 27 21"
          stroke={`url(#${gradId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Kinetic Payment Wave Bar 2 / Forward Arrow */}
        <path
          d="M15 27.5C17 29 18.5 29.5 20.2 29.5C23.2 29.5 26 27 26 27"
          stroke={`url(#${accentGradId})`}
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Central Core Spark / Node */}
        <circle cx="20" cy="20.5" r="2.2" fill="#FFFFFF" />
      </svg>

      {/* Wordmark */}
      {!isIconOnly && (
        <div className="flex flex-col justify-center leading-none">
          <div className="flex items-center gap-1.5">
            <span
              className={`font-display font-extrabold tracking-tight ${textSize} ${
                isLight ? 'text-white' : 'text-navy-900'
              }`}
            >
              School
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-electric-500 via-emerald-500 to-amber-500">
                Pay
              </span>
            </span>

            {showBadge && (
              <span
                className={`ml-1 px-1.5 py-0.5 rounded-full font-bold uppercase tracking-widest ${subtextSize} ${
                  isLight
                    ? 'bg-navy-800 text-electric-100 border border-navy-700'
                    : 'bg-electric-50 text-electric-600 border border-electric-100'
                }`}
              >
                {badgeText}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SchoolPayLogo;
