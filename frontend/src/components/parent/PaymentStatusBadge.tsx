import React from 'react';

export interface PaymentStatusBadgeProps {
  status: 'PAID' | 'PENDING' | 'FAILED' | string;
  size?: 'sm' | 'md';
}

export const PaymentStatusBadge: React.FC<PaymentStatusBadgeProps> = ({ 
  status, 
  size = 'sm' 
}) => {
  const config: Record<'PAID' | 'PENDING' | 'FAILED', { label: string; className: string }> = {
    PAID: {
      label: '✓ Paid',
      className: 'bg-green-100 text-green-700',
    },
    PENDING: {
      label: '⏳ Pending',
      className: 'bg-amber-100 text-amber-700',
    },
    FAILED: {
      label: '✗ Failed',
      className: 'bg-red-100 text-red-700',
    },
  };
  
  const currentConfig = config[status as 'PAID' | 'PENDING' | 'FAILED'] || {
    label: status || 'Pending',
    className: 'bg-amber-100 text-amber-700',
  };
  
  const { label, className } = currentConfig;
  const sizeClass = size === 'sm' 
    ? 'px-2 py-0.5 text-xs' 
    : 'px-3 py-1 text-sm';
  
  return (
    <span className={`inline-flex items-center rounded-full font-medium ${className} ${sizeClass}`}>
      {label}
    </span>
  );
};

export default PaymentStatusBadge;
