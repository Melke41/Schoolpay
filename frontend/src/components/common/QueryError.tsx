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
    <Card className={`border-[#C2410C]/30 bg-[#FFF0EB] p-6 ${className}`} padding="none">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3 text-[#9A3412]">
          <svg className="w-6 h-6 shrink-0 text-[#C2410C]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <h4 className="text-[20px] md:text-[18px] font-semibold text-[#15151B]">Error Loading Data</h4>
            <p className="text-[18px] md:text-[16px] text-[#9A3412] mt-0.5">{message}</p>
          </div>
        </div>
        {onRetry && (
          <Button
            variant="primary"
            size="sm"
            onClick={onRetry}
            className="shrink-0 bg-[#C2410C] hover:bg-[#9A2B00] text-white border-transparent"
          >
            Retry
          </Button>
        )}
      </div>
    </Card>
  );
};

export default QueryError;
