import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import {
  getParentDashboard,
  getParentStudentFeeStatus,
  type StudentSummaryCard,
} from '../../api/parent';
import type { FeeStatusItem, PaymentResponse } from '../../types';
import { Card, Button, Badge, Modal, Skeleton, EmptyState, PaymentMethodBadge } from '../../components/common';
import { ReceiptViewer } from '../../components/parent/ReceiptViewer';
import { PaymentStatusBadge } from '../../components/parent/PaymentStatusBadge';
import { useLanguage } from '../../i18n/LanguageContext';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const ParentHomePage = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { t } = useLanguage();
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [selectedPaymentForReceipt, setSelectedPaymentForReceipt] = useState<PaymentResponse | null>(null);

  // TanStack Query v5 object syntax
  const {
    data: dashboardResponse,
    isLoading: isDashboardLoading,
    isError: isDashboardError,
    refetch: refetchDashboard,
  } = useQuery({
    queryKey: ['parent-dashboard'],
    queryFn: getParentDashboard,
  });

  const {
    data: feeStatusResponse,
    isLoading: isLoadingFeeStatus,
    isError: isFeeStatusError,
  } = useQuery({
    queryKey: ['parent-student-fee-status', selectedStudentId],
    queryFn: () => getParentStudentFeeStatus(selectedStudentId!),
    enabled: selectedStudentId !== null,
  });

  const dashboard = dashboardResponse?.data;
  const selectedFeeStatus = feeStatusResponse?.data;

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

  const getStatusBadgeVariant = (statusColor: 'green' | 'amber' | 'red') => {
    switch (statusColor) {
      case 'green':
        return 'success';
      case 'amber':
        return 'warning';
      case 'red':
      default:
        return 'error';
    }
  };

  if (isDashboardLoading) {
    return (
      <div className="p-4 space-y-4 max-w-lg mx-auto">
        {/* Greeting skeleton */}
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/3 mb-2" />
          <div className="h-7 bg-gray-200 rounded w-2/3" />
        </div>

        {/* Stats bar skeleton */}
        <div className="grid grid-cols-2 gap-3">
          <Skeleton variant="stat" />
          <Skeleton variant="stat" />
        </div>

        {/* Student cards skeleton */}
        <div className="space-y-3">
          {[1, 2].map(i => (
            <div key={i} className="bg-white rounded-xl p-4 border border-gray-100 animate-pulse">
              <div className="flex justify-between mb-3">
                <div>
                  <div className="h-4 bg-gray-200 rounded w-32 mb-2" />
                  <div className="h-3 bg-gray-100 rounded w-20" />
                </div>
                <div className="h-6 bg-gray-200 rounded-full w-16" />
              </div>
              {/* Fee rows */}
              {[1, 2].map(j => (
                <div key={j} className="flex justify-between py-2 border-t border-gray-50">
                  <div className="h-3 bg-gray-100 rounded w-28" />
                  <div className="h-3 bg-gray-100 rounded w-16" />
                </div>
              ))}
              <div className="mt-3 h-9 bg-gray-200 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (isDashboardError || !dashboard) {
    return (
      <div className="max-w-lg mx-auto py-8 text-center space-y-4">
        <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto text-xl">
          ⚠️
        </div>
        <div>
          <h2 className="text-base font-bold text-gray-900">Could not load dashboard</h2>
          <p className="text-xs text-gray-500 mt-1">Please check your internet connection and try again.</p>
        </div>
        <Button variant="primary" size="sm" onClick={() => refetchDashboard()}>
          {t('retry')}
        </Button>
      </div>
    );
  }

  const { students } = dashboard;
  const selectedStudentCard = students.find((s) => s.studentId === selectedStudentId);

  return (
    <div className="space-y-4 max-w-lg mx-auto pb-6">
      {/* Greeting & Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-lg font-bold text-gray-900 tracking-tight">
            {t('welcomeBack')}, {dashboard.parentName || user?.name || t('parent')} 👋
          </h1>
          <p className="text-xs text-gray-500">
            {dashboard.currentMonthName} {dashboard.currentYear} Overview
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 bg-blue-50 text-blue-700 rounded-full border border-blue-200">
          {dashboard.currentMonthName.slice(0, 3)} {dashboard.currentYear}
        </span>
      </div>

      {/* Monthly Overview Summary Card */}
      <Card className="border-gray-200 bg-linear-to-br from-white to-gray-50 shadow-xs" padding="md">
        <div className="grid grid-cols-2 gap-3 divide-x divide-gray-100">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500">
              {t('totalDue')}
            </p>
            <p
              className={`text-lg font-extrabold mt-0.5 ${
                dashboard.totalOutstandingAllStudents > 0 ? 'text-red-600' : 'text-emerald-600'
              }`}
            >
              ETB {formatCurrency(dashboard.totalOutstandingAllStudents)}
            </p>
            <p className="text-[10px] text-gray-400 mt-0.5">Across all children</p>
          </div>
          <div className="pl-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500">
              {t('currentMonth')}
            </p>
            <p className="text-lg font-extrabold text-gray-900 mt-0.5">
              ETB {formatCurrency(dashboard.totalPaidThisMonthAllStudents)}
            </p>
            <p className="text-[10px] text-gray-400 mt-0.5">Current month</p>
          </div>
        </div>
      </Card>

      {/* Linked Children Section */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
            {t('myStudents')} ({students.length})
          </h2>
          <span className="text-[11px] text-gray-400">Tap to view details</span>
        </div>

        {students.length === 0 ? (
          <EmptyState
            icon="🎒"
            title="No children linked yet"
            description="No student accounts are currently linked to your phone number. Contact your school administrator to link your child."
          />
        ) : (
          students.map((student: StudentSummaryCard) => {
            const hasOutstanding = student.totalOutstanding > 0;
            return (
              <div
                key={student.studentId}
                onClick={() => setSelectedStudentId(student.studentId)}
                className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs hover:border-blue-400 hover:shadow-sm transition cursor-pointer active:scale-[0.99]"
              >
                {/* Child Name & Badges */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-gray-900 text-sm tracking-tight">
                      {student.studentName}
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {student.grade} · {student.schoolName || 'School'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {student.hasBus && <Badge variant="info">Bus</Badge>}
                    <Badge variant={getStatusBadgeVariant(student.statusColor)}>
                      {student.statusLabel}
                    </Badge>
                  </div>
                </div>

                {/* Monthly Fee Breakdown Summary */}
                <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-3 gap-2 text-center text-xs">
                  <div>
                    <span className="text-[10px] text-gray-400 uppercase">Owed</span>
                    <p className="font-semibold text-gray-800 mt-0.5">
                      ETB {formatCurrency(student.totalOwed)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 uppercase">Paid</span>
                    <p className="font-semibold text-emerald-700 mt-0.5">
                      ETB {formatCurrency(student.totalPaid)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 uppercase">Outstanding</span>
                    <p
                      className={`font-bold mt-0.5 ${
                        hasOutstanding ? 'text-red-600' : 'text-gray-500'
                      }`}
                    >
                      ETB {formatCurrency(student.totalOutstanding)}
                    </p>
                  </div>
                </div>

                {/* Action hint row */}
                <div className="mt-2.5 pt-2 border-t border-gray-50 flex items-center justify-between text-[11px] text-blue-600 font-medium">
                  <span>{t('viewDetails')}</span>
                  <span>→</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Student Fee Status & History Modal */}
      <Modal
        isOpen={selectedStudentId !== null}
        onClose={() => setSelectedStudentId(null)}
        title={selectedFeeStatus?.studentName || selectedStudentCard?.studentName || 'Student Fee Details'}
        size="md"
      >
        <div className="space-y-4">
          {/* Subheader */}
          {selectedStudentCard && (
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 text-xs">
              <span className="text-gray-600">
                {selectedStudentCard.grade} · {selectedStudentCard.schoolName}
              </span>
              <div className="flex items-center gap-1.5">
                {selectedStudentCard.hasBus && <Badge variant="info">Bus</Badge>}
                <Badge variant={getStatusBadgeVariant(selectedStudentCard.statusColor)}>
                  {selectedStudentCard.statusLabel}
                </Badge>
              </div>
            </div>
          )}

          {isLoadingFeeStatus ? (
            <div className="space-y-3 py-3">
              <Skeleton variant="line" height="h-8" />
              <Skeleton variant="card" height="h-20" />
              <Skeleton variant="card" height="h-20" />
            </div>
          ) : isFeeStatusError || !selectedFeeStatus ? (
            <div className="py-6 text-center text-xs text-red-600 font-medium">
              Could not load fee details. Please try again.
            </div>
          ) : (
            <>
              {/* Fully Paid Banner */}
              {selectedFeeStatus.fullyPaidThisMonth && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-500 text-white rounded-full flex items-center justify-center text-xs">
                    ✓
                  </span>
                  <span>
                    {t('allPaid')} ({selectedFeeStatus.currentMonthName} {selectedFeeStatus.currentYear})
                  </span>
                </div>
              )}

              {/* Current Month Fees List */}
              <div>
                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  {selectedFeeStatus.currentMonthName} {selectedFeeStatus.currentYear} Fees
                </h4>
                <div className="bg-gray-50 rounded-xl border border-gray-200 divide-y divide-gray-200 overflow-hidden">
                  {selectedFeeStatus.currentMonthFees.length === 0 ? (
                    <div className="p-4 text-center text-xs text-gray-500">
                      No fees configured for this student.
                    </div>
                  ) : (
                    selectedFeeStatus.currentMonthFees.map((fee: FeeStatusItem) => (
                      <div
                        key={fee.feeTypeId}
                        className="p-3 flex items-center justify-between bg-white hover:bg-gray-50 transition"
                      >
                        <div>
                          <p className="text-xs font-semibold text-gray-900">{fee.feeTypeName}</p>
                          <span className="text-[10px] uppercase font-semibold text-gray-400">
                            {fee.feeTypeCategory}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-gray-900">
                            ETB {formatCurrency(fee.amount)}
                          </span>
                          {fee.status === 'PAID' ? (
                            <Badge variant="success">{t('paid')}</Badge>
                          ) : (
                            <Badge variant="error">{t('unpaid')}</Badge>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Summary Box */}
                <div className="mt-2.5 p-3 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between text-xs">
                  <span className="text-gray-600">
                    Owed: <strong>ETB {formatCurrency(selectedFeeStatus.totalOwedThisMonth)}</strong> · Paid:{' '}
                    <strong>ETB {formatCurrency(selectedFeeStatus.totalPaidThisMonth)}</strong>
                  </span>
                  <Badge variant={selectedFeeStatus.totalOwedThisMonth - selectedFeeStatus.totalPaidThisMonth > 0 ? 'error' : 'success'}>
                    Outstanding: ETB {formatCurrency(Math.max(0, selectedFeeStatus.totalOwedThisMonth - selectedFeeStatus.totalPaidThisMonth))}
                  </Badge>
                </div>
              </div>

              {/* Pay Now Button (if outstanding fees exist) */}
              {!selectedFeeStatus.fullyPaidThisMonth && selectedFeeStatus.totalOwedThisMonth > selectedFeeStatus.totalPaidThisMonth && (
                <div className="pt-1">
                  <Button
                    variant="primary"
                    size="md"
                    className="w-full justify-center"
                    onClick={() => {
                      setSelectedStudentId(null);
                      navigate(`/parent/pay?studentId=${selectedFeeStatus.studentId}`);
                    }}
                  >
                    {t('payNow')}
                  </Button>
                </div>
              )}

              {/* Payment History */}
              <div className="pt-2 border-t border-gray-100">
                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  Payment History ({selectedFeeStatus.paymentHistory?.length || 0})
                </h4>
                {selectedFeeStatus.paymentHistory && selectedFeeStatus.paymentHistory.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {selectedFeeStatus.paymentHistory.map((p: PaymentResponse) => (
                      <div
                        key={p.id}
                        className="p-2.5 bg-gray-50 rounded-lg border border-gray-200 text-xs flex items-center justify-between"
                      >
                        <div>
                          <p className="font-semibold text-gray-900">{p.feeTypeName}</p>
                          <div className="flex items-center gap-1 text-[10px] text-gray-500 mt-0.5">
                            <span>{formatHistoryMonth(p.month, p.year)}</span>
                            <span>·</span>
                            <PaymentMethodBadge method={p.paymentMethod} />
                            {p.paidAt && <span>· {new Date(p.paidAt).toLocaleDateString()}</span>}
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-gray-900">ETB {formatCurrency(p.amount)}</p>
                          <div className="flex items-center justify-end gap-1.5 mt-0.5">
                            <PaymentStatusBadge status={p.status || 'PAID'} size="sm" />
                            <button
                              type="button"
                              onClick={() => setSelectedPaymentForReceipt(p)}
                              className="text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
                            >
                              {t('viewReceipt')}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic py-2 text-center">
                    No payment history recorded yet.
                  </p>
                )}
              </div>
            </>
          )}

          <div className="pt-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-center"
              onClick={() => setSelectedStudentId(null)}
            >
              {t('close')}
            </Button>
          </div>
        </div>
      </Modal>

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

export default ParentHomePage;
