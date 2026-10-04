import React from 'react';
import { Button } from './Button';
import { Card } from './Card';

export interface QueryErrorProps {
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export const QueryError: React.FC<QueryErrorProps> = ({
  message = 'Failed to load data. Please check your network connection and try again.',
  onRetry,
  className = '',
}) => {
  return (
    <Card className={`border-rose-200 bg-rose-50/50 p-6 ${className}`} padding="none">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3 text-rose-800">
          <svg className="w-6 h-6 shrink-0 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <h4 className="text-sm font-semibold text-rose-900">Error Loading Data</h4>
            <p className="text-xs text-rose-700 mt-0.5">{message}</p>
          </div>
        </div>
        {onRetry && (
          <Button variant="danger" size="sm" onClick={onRetry} className="shrink-0">
            Retry
          </Button>
        )}
      </div>
    </Card>
  );
};

export default QueryError;
