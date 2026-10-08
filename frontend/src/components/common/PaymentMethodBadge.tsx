import React from 'react';

export interface PaymentMethodBadgeProps {
  method: string | null | undefined;
  className?: string;
}

export const PaymentMethodBadge: React.FC<PaymentMethodBadgeProps> = ({ method, className = '' }) => {
  switch (method?.toUpperCase()) {
    case 'TELEBIRR':
      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700 ${className}`}
        >
          Telebirr
        </span>
      );
    case 'CBE':
      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700 ${className}`}
        >
          CBE Birr
        </span>
      );
    case 'CASH':
      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600 ${className}`}
        >
          Cash
        </span>
      );
    default:
      return method ? (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600 ${className}`}
        >
          {method}
        </span>
      ) : null;
  }
};

export default PaymentMethodBadge;
