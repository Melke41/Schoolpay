import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { getPayments, getPaymentSummary, recordCashPayment, downloadReceipt, downloadMonthlyReport, downloadOutstandingReport, downloadFeeSummary } from '../../api/payments';
import { sendBulkReminders, type ReminderResult } from '../../api/reminders';
import { getActiveStudents } from '../../api/students';
import { getActiveFees } from '../../api/fees';
import type { RecordCashPaymentRequest } from '../../types';
import { Button, Card, Input, Modal, Skeleton, EmptyState, QueryError, PaymentMethodBadge, Pagination } from '../../components/common';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const AdminPaymentsPage = () => {
  const queryClient = useQueryClient();

  const currentDate = new Date();
  const [month, setMonth] = useState(currentDate.getMonth() + 1);
  const [year, setYear] = useState(currentDate.getFullYear());

  const [modalOpen, setModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const [showReminderModal, setShowReminderModal] = useState(false);
  const [reminderResult, setReminderResult] = useState<ReminderResult | null>(null);
  const [reminderError, setReminderError] = useState<string | null>(null);

  const reminderMutation = useMutation({
    mutationFn: () => sendBulkReminders(month, year),
    onSuccess: (response) => {
      setReminderResult(response.data.data);
      setShowReminderModal(true);
      setReminderError(null);
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.message || error?.message || 'Failed to send reminders';
      setReminderError(msg);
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
      setSuccessMessage('Payment recorded successfully!');
      setModalError(null);
      // Reset form
      setSelectedStudentId('');
      setSelectedFeeTypeId('');
      setNotes('');
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.message || error?.message || 'Failed to record payment';
      setModalError(msg);
    },
  });

  const handleOpenModal = () => {
    setModalError(null);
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
      setModalError('Please select both a student and fee type.');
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
    const monthName = MONTH_NAMES[m - 1] || `Month ${m}`;
    return `${monthName} ${y}`;
  };

  const getMethodBadge = (method: string) => {
    return <PaymentMethodBadge method={method} />;
  };

  const pagedData = paymentsData?.data?.data;
  const paymentsList = pagedData?.content || [];
  const summary = summaryData?.data?.data;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Header & Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Payments Log</h1>
          <p className="text-sm text-gray-500 mt-0.5">Manage and track student fee collections and receipts</p>
        </div>

        {/* Filter & Action Controls (Stacked on mobile, row on desktop) */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-gray-300 shadow-xs">
            <label className="text-xs font-medium text-gray-600">Month:</label>
            <select
              value={month}
              onChange={(e) => {
                setMonth(Number(e.target.value));
                setSuccessMessage(null);
              }}
              className="text-sm font-medium text-gray-900 bg-transparent focus:outline-none cursor-pointer flex-1"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-gray-300 shadow-xs">
            <label className="text-xs font-medium text-gray-600">Year:</label>
            <input
              type="number"
              value={year}
              onChange={(e) => {
                setYear(Number(e.target.value));
                setSuccessMessage(null);
              }}
              className="w-20 text-sm font-medium text-gray-900 bg-transparent focus:outline-none"
            />
          </div>

          <div className="relative w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center justify-center gap-2 px-4 py-2 border border-blue-600 text-blue-600 bg-white hover:bg-blue-50 rounded-lg text-sm font-medium transition shadow-xs w-full sm:w-auto"
            >
              Export ▾
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-11 bg-white rounded-lg shadow-lg border border-gray-100 z-20 min-w-[170px] py-1">
                <button
                  type="button"
                  onClick={() => {
                    downloadMonthlyReport(month, year);
                    setShowExportMenu(false);
                  }}
                  className="w-full px-4 py-2 text-sm text-left hover:bg-gray-50 flex items-center gap-2 text-gray-700"
                >
                  <span>📊</span> Excel Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadOutstandingReport(month, year, 'pdf');
                    setShowExportMenu(false);
                  }}
                  className="w-full px-4 py-2 text-sm text-left hover:bg-gray-50 flex items-center gap-2 text-gray-700"
                >
                  <span>📋</span> Outstanding PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadFeeSummary(month, year, 'pdf');
                    setShowExportMenu(false);
                  }}
                  className="w-full px-4 py-2 text-sm text-left hover:bg-gray-50 flex items-center gap-2 text-gray-700"
                >
                  <span>📈</span> Summary PDF
                </button>
              </div>
            )}
          </div>

          <button
            onClick={() => reminderMutation.mutate()}
            disabled={reminderMutation.isPending}
            className="flex items-center justify-center gap-2 px-4 py-2 border border-amber-500 text-amber-600 rounded-lg hover:bg-amber-50 disabled:opacity-50 text-sm font-medium transition-colors w-full sm:w-auto"
          >
            {reminderMutation.isPending ? 'Sending...' : '📢 Send Reminders'}
          </button>

          <Button
            variant="primary"
            size="md"
            onClick={handleOpenModal}
            className="w-full sm:w-auto"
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
            <Card className="border-gray-200 flex items-center justify-between" padding="md">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Total Collected</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  ETB {Number(summary?.totalAmountCollected || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-gray-400 mt-1">{formatMonthYear(month, year)}</p>
              </div>
              <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center font-bold text-lg">
                ETB
              </div>
            </Card>

            <Card className="border-gray-200 flex items-center justify-between" padding="md">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Payments Recorded</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {summary?.totalPaidCount ?? 0}
                </p>
                <p className="text-xs text-gray-400 mt-1">{formatMonthYear(month, year)}</p>
              </div>
              <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center font-bold text-xl">
                #
              </div>
            </Card>
          </>
        )}
      </div>

      {/* Success Notification */}
      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-semibold">✓</span>
            <span>{successMessage}</span>
          </div>
          <button
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-700 hover:text-emerald-900 text-xs font-medium ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Reminder Error Notification */}
      {reminderError && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-semibold">✕</span>
            <span>{reminderError}</span>
          </div>
          <button
            onClick={() => setReminderError(null)}
            className="text-red-700 hover:text-red-900 text-xs font-medium ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Error state */}
      {paymentsError && (
        <QueryError
          message="Failed to load payments for the selected period."
          onRetry={() => refetch()}
        />
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <Skeleton variant="table" rows={5} />
      )}

      {/* Count display & subtle loading indicator */}
      {pagedData && (
        <p className="text-sm text-gray-500 mb-2">
          {pagedData.totalElements} payments total
        </p>
      )}
      {isFetching && !isLoading && (
        <div className="text-xs text-gray-400 text-right mb-1">
          Updating...
        </div>
      )}

      {/* Payments Table / Empty State */}
      {!isLoading && !paymentsError && (
        <Card padding="none" className="border-gray-200 overflow-hidden">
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
              <table className="w-full text-left text-sm text-gray-600 min-w-[780px]">
                <thead className="bg-gray-50 text-gray-700 font-semibold border-b border-gray-200">
                  <tr>
                    <th className="py-3.5 px-4">Student Name</th>
                    <th className="py-3.5 px-4">Grade</th>
                    <th className="py-3.5 px-4">Fee Type</th>
                    <th className="py-3.5 px-4">Amount</th>
                    <th className="py-3.5 px-4">Method</th>
                    <th className="py-3.5 px-4">Period</th>
                    <th className="py-3.5 px-4">Paid At</th>
                    <th className="py-3.5 px-4">Recorded By</th>
                    <th className="py-3.5 px-4 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paymentsList.map((p) => (
                    <tr key={p.id} className="hover:bg-gray-50/80 transition">
                      <td className="py-3.5 px-4 font-medium text-gray-900">{p.studentName}</td>
                      <td className="py-3.5 px-4">{p.studentGrade}</td>
                      <td className="py-3.5 px-4 font-medium text-gray-800">{p.feeTypeName}</td>
                      <td className="py-3.5 px-4 font-semibold text-gray-900">
                        ETB {Number(p.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-4">{getMethodBadge(p.paymentMethod)}</td>
                      <td className="py-3.5 px-4">{formatMonthYear(p.month, p.year)}</td>
                      <td className="py-3.5 px-4 text-gray-500">{formatPaidAt(p.paidAt)}</td>
                      <td className="py-3.5 px-4 text-gray-500">{p.recordedByName || '-'}</td>
                      <td className="py-3.5 px-4 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDownloadReceipt(p.id)}
                          disabled={downloadingId === p.id}
                          loading={downloadingId === p.id}
                          className="text-blue-600 hover:text-blue-800"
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
        <p className="text-xs text-gray-500 mb-4">Record an in-person cash payment made by a student&apos;s parent.</p>

        {modalError && (
          <div className="mb-4 p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">
            {modalError}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Student</label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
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
            <label className="block text-sm font-medium text-gray-700 mb-1">Fee Type</label>
            <select
              value={selectedFeeTypeId}
              onChange={(e) => setSelectedFeeTypeId(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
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
              <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
              <select
                value={formMonth}
                onChange={(e) => setFormMonth(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
                required
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {name}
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
            <div className="grid grid-cols-3 gap-2 p-3 bg-gray-50 rounded-lg text-center border border-gray-100">
              <div className="p-2 bg-emerald-50 rounded border border-emerald-100">
                <div className="text-xs text-emerald-600 font-medium">✅ Reminders Sent</div>
                <div className="text-xl font-bold text-emerald-700">{reminderResult.totalReminded}</div>
              </div>
              <div className="p-2 bg-amber-50 rounded border border-amber-100">
                <div className="text-xs text-amber-600 font-medium">⏭ Skipped (no app)</div>
                <div className="text-xl font-bold text-amber-700">{reminderResult.totalSkipped}</div>
              </div>
              <div className="p-2 bg-blue-50 rounded border border-blue-100">
                <div className="text-xs text-blue-600 font-medium">✓ Already Paid</div>
                <div className="text-xl font-bold text-blue-700">{reminderResult.totalAlreadyPaid}</div>
              </div>
            </div>

            {/* Details List */}
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Details</h4>
              <div className="max-h-64 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-lg">
                {reminderResult.details.map((detail) => (
                  <div key={detail.studentId} className="p-3 flex items-center justify-between text-sm hover:bg-gray-50/50">
                    <div>
                      <div className="font-medium text-gray-900">{detail.studentName}</div>
                      <div className="text-xs text-gray-500">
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
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800">
                          ✅ SENT
                        </span>
                      )}
                      {detail.reminderStatus === 'SKIPPED' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800">
                          ⏭ SKIPPED
                        </span>
                      )}
                      {detail.reminderStatus === 'PAID' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800">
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
