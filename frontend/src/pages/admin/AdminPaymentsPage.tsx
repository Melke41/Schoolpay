import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { getPayments, getPaymentSummary, recordCashPayment, downloadReceipt, downloadMonthlyReport, downloadOutstandingReport, downloadFeeSummary } from '../../api/payments';
import { sendBulkReminders, type ReminderResult } from '../../api/reminders';
import { getActiveStudents } from '../../api/students';
import { getActiveFees } from '../../api/fees';
import { getSchoolBranding } from '../../api/branding';
import { getAcademicMonthOptions, formatBillingPeriod, getCurrentAcademicPeriod } from '../../utils/calendar';
import type { RecordCashPaymentRequest } from '../../types';
import { Button, Card, Input, Modal, Skeleton, EmptyState, QueryError, PaymentMethodBadge, Pagination } from '../../components/common';
import { showSuccess, showError, toastMessages, getErrorMessage } from '../../utils/toast';

export const AdminPaymentsPage = () => {
  const queryClient = useQueryClient();

  const { data: brandingData } = useQuery({
    queryKey: ['school-branding'],
    queryFn: getSchoolBranding,
  });
  const calendarType = brandingData?.data?.data?.calendarType || 'ETHIOPIAN';

  const initialPeriod = getCurrentAcademicPeriod(calendarType);
  const [month, setMonth] = useState(initialPeriod.billingMonth);
  const [year, setYear] = useState(initialPeriod.year);

  useEffect(() => {
    if (brandingData?.data?.data?.calendarType) {
      const p = getCurrentAcademicPeriod(brandingData.data.data.calendarType);
      setMonth(p.billingMonth);
      setYear(p.year);
    }
  }, [brandingData?.data?.data?.calendarType]);

  const [modalOpen, setModalOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const [showReminderModal, setShowReminderModal] = useState(false);
  const [reminderResult, setReminderResult] = useState<ReminderResult | null>(null);

  const reminderMutation = useMutation({
    mutationFn: () => sendBulkReminders(month, year),
    onSuccess: (response) => {
      setReminderResult(response.data.data);
      setShowReminderModal(true);
      showSuccess(toastMessages.bulkReminderSent(response.data.data?.totalReminded || 0));
    },
    onError: (error: unknown) => {
      showError(getErrorMessage(error));
    },
  });

  const handleDownloadReceipt = async (paymentId: number) => {
    setDownloadingId(paymentId);
    try {
      await downloadReceipt(paymentId);
    } catch (error) {
      console.error('Failed to download receipt:', error);
    } finally {
      setDownloadingId(null);
    }
  };

  // Form state
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedFeeTypeId, setSelectedFeeTypeId] = useState<string>('');
  const [formMonth, setFormMonth] = useState<number>(month);
  const [formYear, setFormYear] = useState<number>(year);
  const [notes, setNotes] = useState<string>('');

  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [month, year]);

  const { data: paymentsData, isLoading, isFetching, error: paymentsError, refetch } = useQuery({
    queryKey: ['payments', { month, year, page }],
    queryFn: () => getPayments({ month, year, page, size: 20 }),
    placeholderData: keepPreviousData,
  });

  const { data: summaryData, isLoading: summaryLoading } = useQuery({
    queryKey: ['payment-summary', month, year],
    queryFn: () => getPaymentSummary(month, year),
  });

  const { data: activeStudentsData } = useQuery({
    queryKey: ['students', 'active'],
    queryFn: () => getActiveStudents(),
    enabled: modalOpen,
  });

  const { data: activeFeesData } = useQuery({
    queryKey: ['fees', 'active'],
    queryFn: () => getActiveFees(),
    enabled: modalOpen,
  });

  const recordMutation = useMutation({
    mutationFn: recordCashPayment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['payment-summary'] });
      setModalOpen(false);
      showSuccess(toastMessages.cashRecorded);
      // Reset form
      setSelectedStudentId('');
      setSelectedFeeTypeId('');
      setNotes('');
    },
    onError: (error: unknown) => {
      showError(getErrorMessage(error));
    },
  });

  const handleOpenModal = () => {
    setFormMonth(month);
    setFormYear(year);
    setSelectedStudentId('');
    setSelectedFeeTypeId('');
    setNotes('');
    setModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !selectedFeeTypeId) {
      showError('Please select both a student and fee type.');
      return;
    }

    const payload: RecordCashPaymentRequest = {
      studentId: Number(selectedStudentId),
      feeTypeId: Number(selectedFeeTypeId),
      month: Number(formMonth),
      year: Number(formYear),
      notes: notes.trim() || undefined,
    };

    recordMutation.mutate(payload);
  };

  const formatPaidAt = (dateStr: string | null) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const formatMonthYear = (m: number, y: number) => {
    return formatBillingPeriod(m, y, calendarType);
  };

  const getMethodBadge = (method: string) => {
    return <PaymentMethodBadge method={method} />;
  };

  const pagedData = paymentsData?.data?.data;
  const paymentsList = pagedData?.content || [];
  const summary = summaryData?.data?.data;

  if (isLoading) {
    return (
      <div className="p-6">
        {/* Header + filters */}
        <div className="flex justify-between mb-4 animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-32" />
          <div className="flex gap-2">
            <div className="h-9 bg-gray-200 rounded-lg w-24" />
            <div className="h-9 bg-gray-200 rounded-lg w-24" />
          </div>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-3 gap-4 mb-4">
          {[1, 2, 3].map(i => (
            <Skeleton key={i} variant="stat" />
          ))}
        </div>

        {/* Payments table */}
        <Skeleton variant="table" rows={10} />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Header & Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">Payments Log</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">Fee collections and digital receipts</p>
        </div>

        {/* Filter & Action Controls (Payoneer FinTech Surface Bar) */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            <label className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53]">Month:</label>
            <select
              value={month}
              onChange={(e) => {
                setMonth(Number(e.target.value));
              }}
              className="text-[18px] md:text-[16px] font-bold text-navy-900 bg-transparent focus:outline-none cursor-pointer flex-1"
            >
              {getAcademicMonthOptions(calendarType).map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            <label className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53]">Year:</label>
            <input
              type="number"
              value={year}
              onChange={(e) => {
                setYear(Number(e.target.value));
              }}
              className="w-20 text-[18px] md:text-[16px] font-bold text-navy-900 bg-transparent focus:outline-none fintech-num"
            />
          </div>

          <div className="relative w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 rounded-xl text-[18px] md:text-[16px] font-bold transition shadow-xs w-full sm:w-auto"
            >
              <span>Export</span>
              <span className="text-[18px] md:text-[16px]">▾</span>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-12 bg-white rounded-2xl shadow-floating border border-slate-200 z-20 min-w-[200px] py-1.5 animate-in fade-in duration-150">
                <button
                  type="button"
                  onClick={() => {
                    downloadMonthlyReport(month, year);
                    setShowExportMenu(false);
                  }}
                  className="w-full px-4 py-2 text-[18px] md:text-[16px] font-semibold text-left hover:bg-slate-50 flex items-center gap-2 text-slate-800"
                >
                  <span>📊</span> Excel Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadOutstandingReport(month, year, 'pdf');
                    setShowExportMenu(false);
                  }}
                  className="w-full px-4 py-2 text-[18px] md:text-[16px] font-semibold text-left hover:bg-slate-50 flex items-center gap-2 text-slate-800"
                >
                  <span>📋</span> Outstanding PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadFeeSummary(month, year, 'pdf');
                    setShowExportMenu(false);
                  }}
                  className="w-full px-4 py-2 text-[18px] md:text-[16px] font-semibold text-left hover:bg-slate-50 flex items-center gap-2 text-slate-800"
                >
                  <span>📈</span> Summary PDF
                </button>
              </div>
            )}
          </div>

          <button
            onClick={() => reminderMutation.mutate()}
            disabled={reminderMutation.isPending}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 border border-[#C2410C]/30 bg-[#FFF0EB] text-[#9A3412] rounded-xl hover:bg-[#FFE0D4] disabled:opacity-50 text-[18px] md:text-[16px] font-bold transition w-full sm:w-auto"
          >
            {reminderMutation.isPending ? 'Sending...' : '📢 Send Reminders'}
          </button>

          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenModal}
            className="w-full sm:w-auto font-bold shadow-btn-primary"
          >
            <span>+</span> Record Payment
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {summaryLoading ? (
          <>
            <Skeleton variant="card" height="h-28" />
            <Skeleton variant="card" height="h-28" />
          </>
        ) : (
          <>
            <Card className="border-slate-200/80 shadow-card flex items-center justify-between" padding="md">
              <div>
                <p className="text-[18px] md:text-[16px] font-bold text-[#4B4B53] uppercase tracking-wider">Total Collected</p>
                <p className="text-2xl sm:text-3xl font-extrabold text-navy-900 mt-1 fintech-num">
                  ETB {Number(summary?.totalAmountCollected || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">{formatMonthYear(month, year)}</p>
              </div>
              <div className="w-12 h-12 bg-[#F3F2F9] text-[#46319B] rounded-2xl flex items-center justify-center font-bold text-[18px] md:text-[16px] border border-[#46319B]/20">
                ETB
              </div>
            </Card>

            <Card className="border-slate-200/80 shadow-card flex items-center justify-between" padding="md">
              <div>
                <p className="text-[18px] md:text-[16px] font-bold text-[#4B4B53] uppercase tracking-wider">Payments Recorded</p>
                <p className="text-2xl sm:text-3xl font-extrabold text-navy-900 mt-1 fintech-num">
                  {summary?.totalPaidCount ?? 0}
                </p>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">{formatMonthYear(month, year)}</p>
              </div>
              <div className="w-12 h-12 bg-electric-50 text-electric-600 rounded-2xl flex items-center justify-center font-bold text-xl border border-electric-100">
                #
              </div>
            </Card>
          </>
        )}
      </div>

      {/* Error state */}
      {paymentsError && (
        <QueryError
          message="Failed to load payments for the selected period."
          onRetry={() => refetch()}
        />
      )}

      {/* Count display & subtle loading indicator */}
      {pagedData && (
        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-2">
          {pagedData.totalElements} payments total
        </p>
      )}
      {isFetching && !isLoading && (
        <div className="text-[18px] md:text-[16px] text-[#4B4B53] text-right mb-1">
          Updating...
        </div>
      )}

      {/* Payments Table / Empty State */}
      {!isLoading && !paymentsError && (
        <Card padding="none" className="border-slate-200/80 shadow-card overflow-hidden rounded-3xl">
          {paymentsList.length === 0 ? (
            <EmptyState
              icon="📋"
              title={`No payments for ${formatMonthYear(month, year)}`}
              description="No payments have been recorded for this period yet."
              action={{
                label: 'Record Payment',
                onClick: handleOpenModal,
              }}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[18px] md:text-[16px] text-[#4B4B53] min-w-[780px]">
                <thead className="bg-slate-50 text-slate-800 font-bold text-[18px] md:text-[16px] uppercase tracking-wider border-b border-slate-200/80">
                  <tr>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Grade</th>
                    <th className="py-3 px-4">Fee Type</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-4">Paid At</th>
                    <th className="py-3 px-4">Recorded By</th>
                    <th className="py-3 px-4 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paymentsList.map((p) => (
                    <tr key={p.id} className="h-14 hover:bg-slate-50/80 transition-colors duration-150">
                      <td className="py-3 px-4 font-bold text-navy-900">{p.studentName}</td>
                      <td className="py-3 px-4 text-[#4B4B53]">{p.studentGrade}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{p.feeTypeName}</td>
                      <td className="py-3 px-4 font-bold text-navy-900 fintech-num">
                        ETB {Number(p.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4">{getMethodBadge(p.paymentMethod)}</td>
                      <td className="py-3 px-4 text-[#4B4B53]">{formatMonthYear(p.month, p.year)}</td>
                      <td className="py-3 px-4 text-[#4B4B53] text-[18px] md:text-[16px]">{formatPaidAt(p.paidAt)}</td>
                      <td className="py-3 px-4 text-[#4B4B53] text-[18px] md:text-[16px]">{p.recordedByName || '-'}</td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDownloadReceipt(p.id)}
                          disabled={downloadingId === p.id}
                          loading={downloadingId === p.id}
                          className="text-electric-500 hover:text-electric-600 font-semibold"
                        >
                          Receipt
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination
                page={pagedData?.page ?? 0}
                totalPages={pagedData?.totalPages ?? 0}
                totalElements={pagedData?.totalElements ?? 0}
                size={20}
                onPageChange={setPage}
                isLoading={isLoading}
              />
            </div>
          )}
        </Card>
      )}

      {/* Record Cash Payment Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Cash Payment"
        size="md"
      >
        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-4">Record an in-person cash payment.</p>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label className="block text-[18px] md:text-[16px] font-medium text-gray-700 mb-1">Student</label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] focus:ring-2 focus:ring-[#46319B] focus:border-[#46319B] outline-none transition-colors"
              required
            >
              <option value="">-- Select Active Student --</option>
              {(activeStudentsData?.data || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.grade})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">Fee Type</label>
            <select
              value={selectedFeeTypeId}
              onChange={(e) => setSelectedFeeTypeId(e.target.value)}
              className="w-full border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] focus:ring-2 focus:ring-[#46319B] focus:border-[#46319B] outline-none transition-colors"
              required
            >
              <option value="">-- Select Active Fee Type --</option>
              {(activeFeesData?.data || []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} — ETB {Number(f.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">Month</label>
              <select
                value={formMonth}
                onChange={(e) => setFormMonth(Number(e.target.value))}
                className="w-full border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] focus:ring-2 focus:ring-[#46319B] focus:border-[#46319B] outline-none transition-colors"
                required
              >
                {getAcademicMonthOptions(calendarType).map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Input
                label="Year"
                type="number"
                value={formYear}
                onChange={(e) => setFormYear(Number(e.target.value))}
                required
              />
            </div>
          </div>

          <Input
            label="Notes (Optional)"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Receipt #12345"
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={recordMutation.isPending}
            >
              Submit Payment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reminder Results Modal */}
      {showReminderModal && reminderResult && (
        <Modal
          isOpen={showReminderModal}
          onClose={() => setShowReminderModal(false)}
          title={`Reminder Results — ${reminderResult.monthName} ${reminderResult.year}`}
        >
          <div className="space-y-4">
            {/* Counts Header */}
            <div className="grid grid-cols-3 gap-2 p-3 bg-[#F4F6F8] rounded-lg text-center border border-[#E1E7EC]">
              <div className="p-2 bg-[#F3F2F9] rounded border border-[#46319B]/20">
                <div className="text-[18px] md:text-[16px] text-[#46319B] font-medium">✅ Sent</div>
                <div className="text-xl font-bold text-[#2A1B66]">{reminderResult.totalReminded}</div>
              </div>
              <div className="p-2 bg-[#FFF0EB] rounded border border-[#C2410C]/30">
                <div className="text-[18px] md:text-[16px] text-[#9A3412] font-medium">⏭ Skipped</div>
                <div className="text-xl font-bold text-[#9A3412]">{reminderResult.totalSkipped}</div>
              </div>
              <div className="p-2 bg-white rounded border border-[#E1E7EC]">
                <div className="text-[18px] md:text-[16px] text-[#46319B] font-medium">✓ Paid</div>
                <div className="text-xl font-bold text-[#15151B]">{reminderResult.totalAlreadyPaid}</div>
              </div>
            </div>

            {/* Details List */}
            <div>
              <h4 className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] uppercase tracking-wider mb-2">Details</h4>
              <div className="max-h-64 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-lg">
                {reminderResult.details.map((detail) => (
                  <div key={detail.studentId} className="p-3 flex items-center justify-between text-[18px] md:text-[16px] hover:bg-gray-50/50">
                    <div>
                      <div className="font-medium text-gray-900">{detail.studentName}</div>
                      <div className="text-[18px] md:text-[16px] text-[#4B4B53]">
                        {detail.reminderStatus === 'PAID' && 'All fees paid'}
                        {detail.reminderStatus === 'SKIPPED' && 'No parent account'}
                        {detail.reminderStatus === 'SENT' && (
                          <span>
                            {detail.unpaidFeeNames.join(', ')} · ETB {Number(detail.totalOutstanding).toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      {detail.reminderStatus === 'SENT' && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[18px] md:text-[16px] font-semibold bg-[#F3F2F9] text-[#46319B]">
                          ✅ SENT
                        </span>
                      )}
                      {detail.reminderStatus === 'SKIPPED' && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[18px] md:text-[16px] font-semibold bg-[#FFF0EB] text-[#9A3412]">
                          ⏭ SKIPPED
                        </span>
                      )}
                      {detail.reminderStatus === 'PAID' && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[18px] md:text-[16px] font-semibold bg-[#F3F2F9] text-[#2A1B66]">
                          ✓ PAID
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="secondary" size="md" onClick={() => setShowReminderModal(false)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default AdminPaymentsPage;
