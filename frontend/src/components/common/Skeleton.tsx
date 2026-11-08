import React from 'react';

export interface SkeletonProps {
  className?: string;
  variant?: 'line' | 'card' | 'circle' | 'table' | 'stat';
  lines?: number; // for 'line' variant
  rows?: number;  // for 'table' variant
  height?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  variant = 'line',
  lines = 1,
  rows = 5,
  height,
}) => {
  const shimmerBase =
    'bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 bg-[length:200%_100%] animate-shimmer rounded';

  if (variant === 'circle') {
    return (
      <div className={`${shimmerBase} rounded-full w-10 h-10 ${className}`} />
    );
  }

  if (variant === 'stat') {
    return (
      <div className={`bg-white rounded-2xl border border-slate-100 p-5 shadow-card ${className}`}>
        <div className={`h-3 w-1/2 mb-3 rounded-md ${shimmerBase}`} />
        <div className={`h-8 w-3/4 mb-2.5 rounded-lg ${shimmerBase}`} />
        <div className={`h-2.5 w-1/3 rounded-md ${shimmerBase}`} />
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div className={`rounded-2xl p-5 ${shimmerBase} ${height || 'h-32'} ${className}`} />
    );
  }

  if (variant === 'table') {
    return (
      <div className={`w-full bg-white rounded-2xl border border-slate-100 p-3 shadow-card ${className}`}>
        {/* Header */}
        <div className={`h-11 rounded-xl mb-2 ${shimmerBase}`} />
        {/* Rows */}
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className={`h-14 rounded-xl mb-1.5 ${shimmerBase}`}
          />
        ))}
      </div>
    );
  }

  // Line variant
  return (
    <>
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className={`${shimmerBase} ${height || 'h-4'} mb-2.5 ${className} ${
            i === lines - 1 && lines > 1 ? 'w-3/4' : 'w-full'
          }`}
        />
      ))}
    </>
  );
};

export default Skeleton;
