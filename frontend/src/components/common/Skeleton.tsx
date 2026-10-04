import React from 'react';

export interface SkeletonProps {
  variant?: 'line' | 'card' | 'table';
  rows?: number;
  height?: string;
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  variant = 'line',
  rows = 5,
  height,
  className = '',
}) => {
  if (variant === 'line') {
    return (
      <div
        className={`bg-gray-200 rounded animate-pulse ${height || 'h-4'} w-full ${className}`}
      />
    );
  }

  if (variant === 'card') {
    return (
      <div
        className={`bg-gray-200 rounded-xl animate-pulse ${height || 'h-32'} w-full ${className}`}
      />
    );
  }

  if (variant === 'table') {
    return (
      <div className={`w-full bg-white rounded-xl border border-gray-200 overflow-hidden shadow-xs ${className}`}>
        {/* Table Header Skeleton */}
        <div className="bg-gray-50 border-b border-gray-200 px-6 py-4 flex gap-4 animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/4"></div>
          <div className="h-4 bg-gray-200 rounded w-1/4"></div>
          <div className="h-4 bg-gray-200 rounded w-1/4"></div>
          <div className="h-4 bg-gray-200 rounded w-1/4"></div>
        </div>
        {/* Table Rows Skeleton */}
        <div className="divide-y divide-gray-100 p-2">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="px-4 py-4 flex items-center gap-4 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-1/4"></div>
              <div className="h-4 bg-gray-200 rounded w-1/3"></div>
              <div className="h-4 bg-gray-200 rounded w-1/6"></div>
              <div className="h-4 bg-gray-200 rounded w-1/4"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
};

export default Skeleton;
