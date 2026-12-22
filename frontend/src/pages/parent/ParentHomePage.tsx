import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  getParentDashboard,
  getParentStudentFeeStatus,
  type StudentSummaryCard,
} from '../../api/parent';
import type { FeeStatusItem, PaymentResponse } from '../../types';
import { Button, Badge, Modal, Skeleton, EmptyState, PaymentMethodBadge, SchoolIcon } from '../../components/common';
import { ReceiptViewer } from '../../components/parent/ReceiptViewer';
import { PaymentStatusBadge } from '../../components/parent/PaymentStatusBadge';
import { useLanguage } from '../../i18n/LanguageContext';
import { formatBillingPeriod } from '../../utils/calendar';

export const ParentHomePage = () => {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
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
    return formatBillingPeriod(m, y, 'ETHIOPIAN', language);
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
      <div className="space-y-4 max-w-lg mx-auto">
        <Skeleton variant="card" height="h-36" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton variant="stat" />
          <Skeleton variant="stat" />
        </div>
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <Skeleton key={i} variant="card" height="h-28" />
          ))}
        </div>
      </div>
    );
  }

  if (isDashboardError || !dashboard) {
    return (
      <div className="max-w-lg mx-auto py-10 text-center space-y-4">
        <div className="w-14 h-14 bg-[#FFF0EB] text-[#9A3412] rounded-2xl flex items-center justify-center mx-auto text-2xl border border-[#C2410C]/20">
          ⚠️
        </div>
        <div>
          <h2 className="text-lg font-bold text-[#15151B]">Could not load dashboard</h2>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">Please check your internet connection and try again.</p>
        </div>
        <Button variant="primary" size="sm" onClick={() => refetchDashboard()}>
          {t('retry')}
        </Button>
      </div>
    );
  }

  const { students } = dashboard;
  const selectedStudentCard = students.find((s) => s.studentId === selectedStudentId);
  const hasTotalOutstanding = dashboard.totalOutstandingAllStudents > 0;

  return (
    <div className="space-y-5 max-w-lg mx-auto pb-6">
      {/* Payoneer Mobile Wallet Summary Banner (Royal Violet Gradient) */}
      <div className="bg-gradient-to-br from-[#46319B] via-[#3E2A8B] to-[#312070] text-white rounded-3xl p-5 shadow-floating border border-white/20 relative overflow-hidden space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-white"></span>
            <span className="text-[18px] md:text-[16px] font-semibold text-white">
              {dashboard.currentMonthName} {dashboard.currentYear} Overview
            </span>
          </div>
          <span className="text-[18px] md:text-[16px] font-bold px-3 py-0.5 rounded-full bg-[#2A1B66] text-white border border-white/30">
            {dashboard.currentMonthName.slice(0, 3)} {dashboard.currentYear}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 border-y border-white/20 py-3.5">
          <div>
            <p className="text-[18px] md:text-[16px] font-semibold uppercase tracking-wider text-white">
              {t('totalDue')}
            </p>
            <p
              className={`text-2xl font-extrabold mt-1 fintech-num tracking-tight ${
                hasTotalOutstanding ? 'text-[#FFD5C5]' : 'text-white'
              }`}
            >
              ETB {formatCurrency(dashboard.totalOutstandingAllStudents)}
            </p>
          </div>

          <div className="pl-3 border-l border-white/20">
            <p className="text-[18px] md:text-[16px] font-semibold uppercase tracking-wider text-white">
              {t('currentMonth')}
            </p>
            <p className="text-2xl font-extrabold text-white mt-1 fintech-num tracking-tight">
              ETB {formatCurrency(dashboard.totalPaidThisMonthAllStudents)}
            </p>
          </div>
        </div>

        {hasTotalOutstanding && (
          <Button
            variant="orange"
            size="md"
            iconArrow
            onClick={() => navigate('/parent/pay')}
            className="w-full justify-center font-bold shadow-btn-orange rounded-full"
          >
            {t('payNow')}
          </Button>
        )}
      </div>

      {/* Linked Children Section */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] md:text-[16px] font-bold text-[#15151B] uppercase tracking-wider">
            {t('myStudents')} ({students.length})
          </h2>
          <span className="text-[18px] md:text-[16px] text-[#4B4B53] font-medium">Tap for details</span>
        </div>

        {students.length === 0 ? (
          <EmptyState
            icon={<SchoolIcon className="w-8 h-8 text-[#46319B]" />}
            title="No children linked yet"
            description="Visit your school with proof of guardianship. A director must confirm your account before you can see student records."
          />
        ) : (
          students.map((student: StudentSummaryCard) => {
            const hasOutstanding = student.totalOutstanding > 0;
            return (
              <div
                key={student.studentId}
                onClick={() => setSelectedStudentId(student.studentId)}
                className="bg-white rounded-2xl border border-[#E1E7EC] p-4 shadow-card hover:shadow-card-hover hover:border-[#46319B]/30 transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out cursor-pointer active:scale-[0.98] motion-reduce:transform-none space-y-3"
              >
                {/* Child Name & Badges */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[#15151B] text-xl md:text-lg tracking-tight">
                      {student.studentName}
                    </h3>
                    <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                      {student.grade} · {student.schoolName || 'School'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {student.hasBus && <Badge variant="info" size="sm">Bus</Badge>}
                    <Badge variant={getStatusBadgeVariant(student.statusColor)} size="sm" dot>
                      {student.statusLabel}
                    </Badge>
                  </div>
                </div>

                {/* Monthly Fee Breakdown Summary */}
                <div className="pt-2.5 border-t border-[#E1E7EC] grid grid-cols-1 sm:grid-cols-3 gap-2 text-center text-[18px] md:text-[16px]">
                  <div className="p-2 rounded-xl bg-[#F4F6F8]">
                    <span className="text-[18px] md:text-[16px] text-[#4B4B53] uppercase font-semibold">Owed</span>
                    <p className="font-bold text-[#15151B] mt-0.5 fintech-num">
                      ETB {formatCurrency(student.totalOwed)}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-[#F3F2F9]">
                    <span className="text-[18px] md:text-[16px] text-[#46319B] uppercase font-semibold">Paid</span>
                    <p className="font-bold text-[#46319B] mt-0.5 fintech-num">
                      ETB {formatCurrency(student.totalPaid)}
                    </p>
                  </div>
                  <div className={`p-2 rounded-xl ${hasOutstanding ? 'bg-[#FFF0EB]' : 'bg-[#F4F6F8]'}`}>
                    <span className={`text-[18px] md:text-[16px] uppercase font-semibold ${hasOutstanding ? 'text-[#9A3412]' : 'text-[#4B4B53]'}`}>
                      Outstanding
                    </span>
                    <p className={`font-bold mt-0.5 fintech-num ${hasOutstanding ? 'text-[#9A3412]' : 'text-[#4B4B53]'}`}>
                      ETB {formatCurrency(student.totalOutstanding)}
                    </p>
                  </div>
                </div>

                {/* Action hint row */}
                <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[18px] md:text-[16px] text-[#46319B] font-semibold">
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
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-[18px] md:text-[16px]">
              <span className="text-[#4B4B53] font-medium">
                {selectedStudentCard.grade} · {selectedStudentCard.schoolName}
              </span>
              <div className="flex items-center gap-1.5">
                {selectedStudentCard.hasBus && <Badge variant="info" size="sm">Bus</Badge>}
                <Badge variant={getStatusBadgeVariant(selectedStudentCard.statusColor)} size="sm" dot>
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
            <div className="py-6 text-center text-[18px] md:text-[16px] text-[#9A3412] font-medium">
              Could not load fee details. Please try again.
            </div>
          ) : (
            <>
              {/* Fully Paid Banner */}
              {selectedFeeStatus.fullyPaidThisMonth && (
                <div className="p-3.5 bg-[#F3F2F9] border border-[#46319B]/20 rounded-2xl text-[#2A1B66] text-[18px] md:text-[16px] font-semibold flex items-center gap-2">
                  <span className="w-6 h-6 bg-[#46319B] text-white rounded-full flex items-center justify-center text-[18px] md:text-[16px] shrink-0">
                    ✓
                  </span>
                  <span>
                    {t('allPaid')} ({selectedFeeStatus.currentMonthName} {selectedFeeStatus.currentYear})
                  </span>
                </div>
              )}

              {/* Current Month Fees List */}
              <div>
                <h4 className="text-[18px] md:text-[16px] font-bold text-[#15151B] uppercase tracking-wider mb-2">
                  {selectedFeeStatus.currentMonthName} {selectedFeeStatus.currentYear} Fees
                </h4>
                <div className="bg-[#F4F6F8] rounded-2xl border border-[#E1E7EC] divide-y divide-[#E1E7EC] overflow-hidden">
                  {selectedFeeStatus.currentMonthFees.length === 0 ? (
                    <div className="p-4 text-center text-[18px] md:text-[16px] text-[#4B4B53]">
                      No fees configured for this student.
                    </div>
                  ) : (
                    selectedFeeStatus.currentMonthFees.map((fee: FeeStatusItem) => (
                      <div
                        key={fee.feeTypeId}
                        className="p-3 flex items-center justify-between bg-white hover:bg-[#F3F2F9] transition gap-2"
                      >
                        <div>
                          <p className="text-[18px] md:text-[16px] font-bold text-[#15151B]">{fee.feeTypeName}</p>
                          <span className="text-[18px] md:text-[16px] uppercase font-semibold text-[#4B4B53]">
                            {fee.feeTypeCategory}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[18px] md:text-[16px] font-bold text-[#15151B] fintech-num">
                            ETB {formatCurrency(fee.amount)}
                          </span>
                          {fee.status === 'PAID' ? (
                            <Badge variant="success" size="sm">{t('paid')}</Badge>
                          ) : (
                            <Badge variant="error" size="sm">{t('unpaid')}</Badge>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Summary Box */}
                <div className="mt-2.5 p-3 bg-[#F4F6F8] rounded-2xl border border-[#E1E7EC] flex flex-wrap items-center justify-between gap-2 text-[18px] md:text-[16px]">
                  <span className="text-[#4B4B53]">
                    Owed: <strong className="fintech-num text-[#15151B]">ETB {formatCurrency(selectedFeeStatus.totalOwedThisMonth)}</strong> · Paid:{' '}
                    <strong className="fintech-num text-[#46319B]">ETB {formatCurrency(selectedFeeStatus.totalPaidThisMonth)}</strong>
                  </span>
                  <Badge
                    variant={selectedFeeStatus.totalOwedThisMonth - selectedFeeStatus.totalPaidThisMonth > 0 ? 'error' : 'success'}
                    size="sm"
                  >
                    Outstanding: ETB {formatCurrency(Math.max(0, selectedFeeStatus.totalOwedThisMonth - selectedFeeStatus.totalPaidThisMonth))}
                  </Badge>
                </div>
              </div>

              {/* Pay Now Button (if outstanding fees exist) */}
              {!selectedFeeStatus.fullyPaidThisMonth && selectedFeeStatus.totalOwedThisMonth > selectedFeeStatus.totalPaidThisMonth && (
                <div className="pt-1">
                  <Button
                    variant="orange"
                    size="md"
                    className="w-full justify-center font-bold shadow-btn-orange rounded-full"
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
              <div className="pt-2 border-t border-slate-100">
                <h4 className="text-[18px] md:text-[16px] font-bold text-[#15151B] uppercase tracking-wider mb-2">
                  Payment History ({selectedFeeStatus.paymentHistory?.length || 0})
                </h4>
                {selectedFeeStatus.paymentHistory && selectedFeeStatus.paymentHistory.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {selectedFeeStatus.paymentHistory.map((p: PaymentResponse) => (
                      <div
                        key={p.id}
                        className="p-3 bg-[#F4F6F8] rounded-xl border border-[#E1E7EC] text-[18px] md:text-[16px] flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-bold text-[#15151B]">{p.feeTypeName}</p>
                          <div className="flex flex-wrap items-center gap-1.5 text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                            <span>{formatHistoryMonth(p.month, p.year)}</span>
                            <span>·</span>
                            <PaymentMethodBadge method={p.paymentMethod} />
                            {p.paidAt && <span>· {new Date(p.paidAt).toLocaleDateString()}</span>}
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-[#15151B] fintech-num">ETB {formatCurrency(p.amount)}</p>
                          <div className="flex items-center justify-end gap-2 mt-0.5">
                            <PaymentStatusBadge status={p.status || 'PAID'} size="sm" />
                            <button
                              type="button"
                              onClick={() => setSelectedPaymentForReceipt(p)}
                              className="text-[18px] md:text-[16px] text-[#46319B] hover:text-[#382580] font-bold underline cursor-pointer transition-[transform,color] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none"
                            >
                              {t('viewReceipt')}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] italic py-2 text-center">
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
