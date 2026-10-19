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
  const base = 'animate-pulse bg-gray-200 rounded';

  if (variant === 'circle') {
    return (
      <div className={`${base} rounded-full w-10 h-10 ${className}`} />
    );
  }

  if (variant === 'stat') {
    return (
      <div className={`${base} rounded-xl p-4 ${className}`}>
        <div className="h-3 bg-gray-300 rounded w-1/2 mb-3" />
        <div className="h-7 bg-gray-300 rounded w-3/4 mb-2" />
        <div className="h-2 bg-gray-300 rounded w-1/3" />
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div className={`${base} rounded-xl p-4 ${height || 'h-32'} ${className}`} />
    );
  }

  if (variant === 'table') {
    return (
      <div className={`w-full bg-white rounded-xl border border-gray-100 p-2 ${className}`}>
        {/* Header */}
        <div className="h-10 bg-gray-100 rounded-lg mb-1 animate-pulse" />
        {/* Rows */}
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className={`h-14 rounded-lg mb-1 animate-pulse ${
              i % 2 === 0 ? 'bg-gray-100' : 'bg-gray-50'
            }`}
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
          className={`${base} ${height || 'h-4'} mb-2 ${className} ${
            i === lines - 1 && lines > 1 ? 'w-3/4' : 'w-full'
          }`}
        />
      ))}
    </>
  );
};

export default Skeleton;
