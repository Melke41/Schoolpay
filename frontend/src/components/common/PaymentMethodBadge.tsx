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
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0"></span>
          Chapa
        </span>
      );
    case 'TELEBIRR':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-telebirr-light text-telebirr border border-telebirr-border ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-telebirr shrink-0"></span>
          Telebirr
        </span>
      );
    case 'CBE':
    case 'CBE_BIRR':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cbe-light text-cbe border border-cbe-border ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-cbe shrink-0"></span>
          CBE Birr
        </span>
      );
    case 'CASH':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
          Cash
        </span>
      );
    default:
      return method ? (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200/70 ${className}`}
        >
          {method}
        </span>
      ) : null;
  }
};

export default PaymentMethodBadge;
