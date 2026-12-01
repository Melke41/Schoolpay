import React from 'react';
import { Button } from './Button';

export interface EmptyStateProps {
  icon: string | React.ReactNode;
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-12 px-4 ${className}`}
      style={{ animation: 'fade-in-up 300ms cubic-bezier(0.23, 1, 0.32, 1)' }}
    >
      {/* FinTech Icon Framing */}
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-electric-50 via-blue-50 to-emerald-50 border border-electric-100/80 flex items-center justify-center shadow-subtle mb-4 text-3xl select-none motion-reduce:transform-none">
        {typeof icon === 'string' ? (
          <span role="img" aria-label={title}>
            {icon}
          </span>
        ) : (
          icon
        )}
      </div>

      <h3 className="text-[20px] md:text-[18px] font-bold text-slate-900 tracking-tight mb-1.5">{title}</h3>
      <p className="text-[18px] md:text-[16px] text-slate-600 max-w-sm mb-6 leading-relaxed">{description}</p>

      {action && (
        <Button variant="primary" size="md" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
};

export default EmptyState;
