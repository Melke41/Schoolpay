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
      className: 'bg-[#F3F2F9] text-[#46319B] border border-[#46319B]/15',
    },
    PENDING: {
      label: '⏳ Pending',
      className: 'bg-[#FFF0EB] text-[#9A3412] border border-[#C2410C]/15',
    },
    FAILED: {
      label: '✗ Failed',
      className: 'bg-[#FFF0EB] text-[#9A3412] border border-[#C2410C]/20',
    },
  };
  
  const currentConfig = config[status as 'PAID' | 'PENDING' | 'FAILED'] || {
    label: status || 'Pending',
    className: 'bg-[#FFF0EB] text-[#9A3412] border border-[#C2410C]/15',
  };
  
  const { label, className } = currentConfig;
  const sizeClass = size === 'sm' 
    ? 'px-2.5 py-0.5 text-[18px] md:text-[16px]' 
    : 'px-3 py-1 text-[18px] md:text-[16px]';
  
  return (
    <span className={`inline-flex items-center rounded-full font-medium ${className} ${sizeClass}`}>
      {label}
    </span>
  );
};

export default PaymentStatusBadge;
