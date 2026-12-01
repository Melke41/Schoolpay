import React from 'react';

export interface PaymentMethodBadgeProps {
  method: string | null | undefined;
  className?: string;
}

export const PaymentMethodBadge: React.FC<PaymentMethodBadgeProps> = ({ method, className = '' }) => {
  switch (method?.toUpperCase()) {
    case 'CHAPA':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[18px] md:text-[16px] leading-snug font-semibold bg-[#F3F2F9] text-[#46319B] border border-[#46319B]/25 ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#46319B] shrink-0" aria-hidden="true"></span>
          Chapa
        </span>
      );
    case 'TELEBIRR':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[18px] md:text-[16px] leading-snug font-semibold bg-[#F3F2F9] text-[#46319B] border border-[#46319B]/25 ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#46319B] shrink-0" aria-hidden="true"></span>
          Telebirr
        </span>
      );
    case 'CBE':
    case 'CBE_BIRR':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[18px] md:text-[16px] leading-snug font-semibold bg-[#FFF0EB] text-[#9A3412] border border-[#C2410C]/30 ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#C2410C] shrink-0" aria-hidden="true"></span>
          CBE Birr
        </span>
      );
    case 'CASH':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[18px] md:text-[16px] leading-snug font-semibold bg-[#F4F6F8] text-[#15151B] border border-[#E1E7EC] ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#15151B] shrink-0" aria-hidden="true"></span>
          Cash
        </span>
      );
    default:
      return method ? (
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[18px] md:text-[16px] leading-snug font-semibold bg-[#F4F6F8] text-[#15151B] border border-[#E1E7EC] ${className}`}
        >
          {method}
        </span>
      ) : null;
  }
};

export default PaymentMethodBadge;
