import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import { getParentPayments, downloadParentReceipt } from '../../api/parent';
import type { PaymentResponse } from '../../types';
import { Button, Badge, Skeleton, EmptyState, PaymentMethodBadge } from '../../components/common';
import { ReceiptViewer } from '../../components/parent/ReceiptViewer';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const ParentHistoryPage = () => {
  const { linkedStudents } = useAuthStore();
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [downloadingPaymentId, setDownloadingPaymentId] = useState<number | null>(null);
  const [selectedPaymentForReceipt, setSelectedPaymentForReceipt] = useState<PaymentResponse | null>(null);

  // TanStack Query v5 object syntax
  const {
    data: paymentsResponse,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['parent-payments', selectedStudentId],
    queryFn: () => getParentPayments(selectedStudentId || undefined),
  });

  const payments = useMemo(() => paymentsResponse?.data || [], [paymentsResponse]);

  // Group payments by Month and Year (e.g. "October 2026")
  const groupedPayments = useMemo(() => {
    const groups: { [key: string]: { label: string; year: number; month: number; items: PaymentResponse[] } } = {};

    payments.forEach((p) => {
      const year = p.year || new Date(p.createdAt).getFullYear();
      const month = p.month || new Date(p.createdAt).getMonth() + 1;
      const key = `${year}-${String(month).padStart(2, '0')}`;
      const monthName = MONTH_NAMES[month - 1] || `Month ${month}`;
      const label = `${monthName} ${year}`;

      if (!groups[key]) {
        groups[key] = { label, year, month, items: [] };
      }
      groups[key].items.push(p);
    });

    // Sort groups descending by year and month
    return Object.values(groups).sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return b.month - a.month;
    });
  }, [payments]);

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const handleDownloadReceipt = async (paymentId: number) => {
    setDownloadingPaymentId(paymentId);
    try {
      await downloadParentReceipt(paymentId);
    } catch (err) {
      console.error('Failed to download receipt:', err);
    } finally {
      setDownloadingPaymentId(null);
    }
  };

  return (
    <div className="space-y-4 max-w-lg mx-auto pb-6">
      {/* Page Title */}
      <div className="pt-1">
        <h1 className="text-lg font-bold text-gray-900 tracking-tight">Payment History</h1>
        <p className="text-xs text-gray-500">Track receipts and payments for your children</p>
      </div>

      {/* Filter by Child */}
      {linkedStudents && linkedStudents.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedStudentId(null)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition cursor-pointer ${
              selectedStudentId === null
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            All Children
          </button>
          {linkedStudents.map((child) => (
            <button
              key={child.studentId}
              type="button"
              onClick={() => setSelectedStudentId(child.studentId)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                selectedStudentId === child.studentId
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {child.studentName}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3 py-2">
          <Skeleton variant="line" height="h-6" className="w-1/3" />
          <Skeleton variant="card" height="h-24" />
          <Skeleton variant="card" height="h-24" />
        </div>
      ) : isError ? (
        <div className="py-8 text-center space-y-3">
          <p className="text-xs text-red-600 font-medium">Could not load payment history</p>
          <Button variant="primary" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : groupedPayments.length === 0 ? (
        <EmptyState
          icon="💳"
          title="No payments recorded"
          description={
            selectedStudentId
              ? 'No payments found for this student.'
              : 'You have not made any payments yet.'
          }
        />
      ) : (
        <div className="space-y-5">
          {groupedPayments.map((group) => (
            <div key={`${group.year}-${group.month}`} className="space-y-2.5">
              {/* Group Month Heading */}
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  {group.label}
                </h2>
                <span className="text-[11px] text-gray-400">
                  {group.items.length} {group.items.length === 1 ? 'payment' : 'payments'}
                </span>
              </div>

              {/* Payments within Month */}
              <div className="space-y-2">
                {group.items.map((payment) => (
                  <div
                    key={payment.id}
                    className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-xs hover:border-gray-300 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="font-bold text-gray-900 text-sm">{payment.studentName}</p>
                          {payment.studentGrade && (
                            <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                              {payment.studentGrade}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-gray-700 mt-0.5">
                          {payment.feeTypeName}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-[11px] text-gray-400">
                            {payment.paidAt
                              ? new Date(payment.paidAt).toLocaleDateString(undefined, {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : 'Paid'}
                          </span>
                          <span>·</span>
                          <PaymentMethodBadge method={payment.paymentMethod} />
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-extrabold text-gray-900">
                          ETB {formatCurrency(payment.amount)}
                        </p>
                        <div className="mt-1 flex justify-end">
                          <Badge variant="success">PAID</Badge>
                        </div>
                      </div>
                    </div>

                    {/* Receipt Actions */}
                    <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between">
                      <span className="text-[10px] text-gray-400 font-mono">
                        Ref: SP-{payment.year}-{String(payment.id).padStart(6, '0')}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedPaymentForReceipt(payment)}
                          className="text-xs text-gray-700 hover:text-gray-900 hover:bg-gray-100 py-1 px-2.5"
                        >
                          <svg className="w-3.5 h-3.5 mr-1 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                          View
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDownloadReceipt(payment.id)}
                          disabled={downloadingPaymentId === payment.id}
                          loading={downloadingPaymentId === payment.id}
                          className="text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-50 py-1 px-2.5"
                        >
                          <svg
                            className="w-3.5 h-3.5 mr-1"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                            />
                          </svg>
                          PDF
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Digital Receipt Modal */}
      {selectedPaymentForReceipt && (
        <ReceiptViewer
          payment={selectedPaymentForReceipt}
          isOpen={selectedPaymentForReceipt !== null}
          onClose={() => setSelectedPaymentForReceipt(null)}
        />
      )}
    </div>
  );
};

export default ParentHistoryPage;
