import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getStudentFeeStatus, type StudentFeeStatusResponse, type FeeStatusItem } from '../../api/students';
import { downloadReceipt } from '../../api/payments';
import type { PaymentResponse } from '../../types';

interface StudentFeeStatusModalProps {
  studentId: number | null;
  onClose: () => void;
  onQuickPay: (studentId: number, feeTypeId: number) => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const StudentFeeStatusModal = ({
  studentId,
  onClose,
  onQuickPay,
}: StudentFeeStatusModalProps) => {
  const [downloadingPaymentId, setDownloadingPaymentId] = useState<number | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['student-fee-status', studentId],
    queryFn: () => getStudentFeeStatus(studentId!),
    enabled: studentId !== null,
  });

  if (studentId === null) return null;

  const statusData: StudentFeeStatusResponse | undefined = data?.data;

  const handleDownload = async (paymentId: number) => {
    setDownloadingPaymentId(paymentId);
    try {
      await downloadReceipt(paymentId);
    } catch (err) {
      console.error('Failed to download receipt:', err);
    } finally {
      setDownloadingPaymentId(null);
    }
  };

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const formatHistoryMonth = (m: number | null, y: number | null) => {
    if (!m) return '-';
    const name = MONTH_NAMES[m - 1] || `Month ${m}`;
    return `${name.slice(0, 3)} ${y || ''}`;
  };

  const totalOwed = statusData?.totalOwedThisMonth ?? 0;
  const totalPaid = statusData?.totalPaidThisMonth ?? 0;
  const outstanding = Math.max(0, totalOwed - totalPaid);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-gray-100 flex items-start justify-between bg-gradient-to-r from-blue-50/50 via-white to-white">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-gray-900">
                {statusData?.studentName || 'Student Fee Status'}
              </h2>
              {statusData?.grade && (
                <span className="text-xs font-semibold px-2 py-0.5 bg-blue-100 text-blue-700 rounded-md">
                  {statusData.grade}
                </span>
              )}
            </div>
            {statusData && (
              <p className="text-xs text-gray-500 mt-1">
                Parent: <span className="text-gray-700 font-medium">{statusData.parentName}</span> ·{' '}
                <span className="font-mono text-gray-600">{statusData.parentPhone}</span>
                {statusData.hasBus && (
                  <span className="ml-2 text-emerald-600 font-medium bg-emerald-50 px-1.5 py-0.5 rounded text-[11px]">
                    Bus Enabled
                  </span>
                )}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full w-8 h-8 flex items-center justify-center transition cursor-pointer text-lg font-medium"
          >
            ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-xs text-gray-500 font-medium">Loading fee status...</p>
            </div>
          ) : error || !statusData ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-red-600 font-medium">
                Could not load fee status. Please try again.
              </p>
              <button
                onClick={onClose}
                className="px-4 py-2 bg-gray-100 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-200 transition"
              >
                Close
              </button>
            </div>
          ) : (
            <>
              {/* Fully Paid Banner */}
              {statusData.fullyPaidThisMonth && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-500 text-white rounded-full flex items-center justify-center text-xs">
                    ✓
                  </span>
                  <span>
                    All fees paid for {statusData.currentMonthName} {statusData.currentYear}
                  </span>
                </div>
              )}

              {/* Current Month Fee Status */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    {statusData.currentMonthName} {statusData.currentYear} Fee Status
                  </h3>
                </div>

                <div className="bg-gray-50/80 rounded-xl border border-gray-200 divide-y divide-gray-200/80 overflow-hidden">
                  {statusData.currentMonthFees.length === 0 ? (
                    <div className="p-4 text-center text-xs text-gray-400">
                      No active fees applicable for this student.
                    </div>
                  ) : (
                    statusData.currentMonthFees.map((fee: FeeStatusItem) => (
                      <div
                        key={fee.feeTypeId}
                        className="p-3.5 flex items-center justify-between hover:bg-white transition"
                      >
                        <div className="space-y-0.5">
                          <p className="text-sm font-semibold text-gray-900">{fee.feeTypeName}</p>
                          <span className="text-[10px] uppercase font-semibold text-gray-500 tracking-wider">
                            {fee.feeTypeCategory}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-sm font-bold text-gray-900">
                            ETB {formatCurrency(fee.amount)}
                          </span>

                          {fee.status === 'PAID' ? (
                            <div className="flex items-center gap-2">
                              <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                <span>✓</span> PAID
                              </span>
                              {fee.paymentId && (
                                <button
                                  onClick={() => handleDownload(fee.paymentId!)}
                                  disabled={downloadingPaymentId === fee.paymentId}
                                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-50 cursor-pointer underline ml-1"
                                >
                                  {downloadingPaymentId === fee.paymentId ? '...' : 'Receipt'}
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="flex items-center gap-1 text-xs font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded-full border border-red-200">
                                <span>✗</span> UNPAID
                              </span>
                              <button
                                onClick={() => onQuickPay(studentId, fee.feeTypeId)}
                                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition shadow-xs cursor-pointer"
                              >
                                Pay Now
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Summary Row */}
                <div className="mt-3 p-3.5 bg-gray-50 rounded-xl border border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-x-4 text-gray-600">
                    <span>
                      Total Owed: <strong className="text-gray-900">ETB {formatCurrency(totalOwed)}</strong>
                    </span>
                    <span>
                      Total Paid: <strong className="text-gray-900">ETB {formatCurrency(totalPaid)}</strong>
                    </span>
                  </div>
                  <div>
                    <span
                      className={`font-bold px-2 py-1 rounded-md ${
                        outstanding > 0
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      Outstanding: ETB {formatCurrency(outstanding)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment History */}
              <div className="pt-2">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Payment History (All Time)
                  </h3>
                  <span className="text-[11px] text-gray-500 font-medium">
                    {statusData.totalPaymentsCount} payment(s) · ETB {formatCurrency(statusData.totalPaidAllTime)} total
                  </span>
                </div>

                <div className="max-h-[200px] overflow-y-auto border border-gray-200 rounded-xl divide-y divide-gray-100 bg-white">
                  {statusData.paymentHistory.length === 0 ? (
                    <div className="py-8 text-center text-xs text-gray-400">
                      No payment history recorded yet
                    </div>
                  ) : (
                    statusData.paymentHistory.slice(0, 12).map((p: PaymentResponse) => (
                      <div
                        key={p.id}
                        className="p-3 text-xs flex items-center justify-between hover:bg-gray-50/70 transition"
                      >
                        <div className="space-y-0.5">
                          <p className="font-semibold text-gray-900">
                            {formatHistoryMonth(p.month, p.year)} · {p.feeTypeName}
                          </p>
                          <span className="text-[10px] font-medium text-gray-500 uppercase bg-gray-100 px-1.5 py-0.5 rounded">
                            {p.paymentMethod}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-bold text-gray-900">
                            ETB {formatCurrency(p.amount)}
                          </span>
                          <button
                            onClick={() => handleDownload(p.id)}
                            disabled={downloadingPaymentId === p.id}
                            className="text-blue-600 hover:text-blue-800 font-semibold disabled:opacity-50 cursor-pointer flex items-center gap-0.5"
                          >
                            <span>Receipt</span>
                            <span>{downloadingPaymentId === p.id ? '...' : '↓'}</span>
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 font-medium text-xs rounded-lg transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
