import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getStudentFeeStatus, type StudentFeeStatusResponse, type FeeStatusItem } from '../../api/students';
import { downloadReceipt } from '../../api/payments';
import type { PaymentResponse } from '../../types';
import { Modal, Button, Badge, Skeleton, EmptyState } from '../common';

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
    <Modal
      isOpen={studentId !== null}
      onClose={onClose}
      title={statusData?.studentName || 'Student Fee Status'}
      size="lg"
    >
      <div className="space-y-5">
        {/* Student Subheader */}
        {statusData && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
            <div className="text-xs text-gray-500">
              Parent: <span className="text-gray-700 font-medium">{statusData.parentName}</span> ·{' '}
              <span className="font-mono text-gray-600">{statusData.parentPhone}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {statusData.grade && (
                <Badge variant="info">{statusData.grade}</Badge>
              )}
              {statusData.hasBus && (
                <Badge variant="success">Bus</Badge>
              )}
            </div>
          </div>
        )}

        {/* Content Body */}
        {isLoading ? (
          <div className="space-y-4 py-4">
            <Skeleton variant="line" height="h-10" />
            <Skeleton variant="line" height="h-20" />
            <Skeleton variant="line" height="h-20" />
          </div>
        ) : error || !statusData ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-red-600 font-medium">
              Could not load fee status. Please try again.
            </p>
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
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
              <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                {statusData.currentMonthName} {statusData.currentYear} Fee Status
              </h3>

              <div className="bg-gray-50/80 rounded-xl border border-gray-200 divide-y divide-gray-200/80 overflow-hidden">
                {statusData.currentMonthFees.length === 0 ? (
                  <EmptyState
                    icon="✅"
                    title="All fees paid"
                    description="No outstanding fees applicable for this student."
                  />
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
                            <Badge variant="success">PAID</Badge>
                            {fee.paymentId && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDownload(fee.paymentId!)}
                                disabled={downloadingPaymentId === fee.paymentId}
                                loading={downloadingPaymentId === fee.paymentId}
                                className="text-blue-600 hover:text-blue-800"
                              >
                                Receipt
                              </Button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Badge variant="error">UNPAID</Badge>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => onQuickPay(studentId, fee.feeTypeId)}
                            >
                              Pay Now
                            </Button>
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
                  <Badge variant={outstanding > 0 ? 'error' : 'success'}>
                    Outstanding: ETB {formatCurrency(outstanding)}
                  </Badge>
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
                  <EmptyState
                    icon="📋"
                    title="No payment history"
                    description="No previous payments recorded."
                  />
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
                        <Badge variant="neutral" className="uppercase text-[10px]">
                          {p.paymentMethod}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-bold text-gray-900">
                          ETB {formatCurrency(p.amount)}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDownload(p.id)}
                          disabled={downloadingPaymentId === p.id}
                          loading={downloadingPaymentId === p.id}
                          className="text-blue-600 hover:text-blue-800"
                        >
                          Receipt
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {/* Footer */}
        <div className="pt-3 border-t border-gray-100 flex justify-end">
          <Button variant="ghost" size="md" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default StudentFeeStatusModal;
