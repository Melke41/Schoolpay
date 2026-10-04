import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getPayments, getPaymentSummary, recordCashPayment, downloadReceipt, downloadMonthlyReport } from '../../api/payments';
import { getActiveStudents } from '../../api/students';
import { getActiveFees } from '../../api/fees';
import type { RecordCashPaymentRequest } from '../../types';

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
  const [exportingReport, setExportingReport] = useState(false);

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

  const handleExportReport = async () => {
    setExportingReport(true);
    try {
      await downloadMonthlyReport(month, year);
    } catch (error) {
      console.error('Failed to export report:', error);
    } finally {
      setExportingReport(false);
    }
  };

  // Form state
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedFeeTypeId, setSelectedFeeTypeId] = useState<string>('');
  const [formMonth, setFormMonth] = useState<number>(month);
  const [formYear, setFormYear] = useState<number>(year);
  const [notes, setNotes] = useState<string>('');

  const { data: paymentsData, isLoading } = useQuery({
    queryKey: ['payments', { month, year }],
    queryFn: () => getPayments({ month, year }),
  });

  const { data: summaryData } = useQuery({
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
    switch (method) {
      case 'CASH':
        return <span className="bg-gray-100 text-gray-800 text-xs font-semibold px-2.5 py-0.5 rounded">CASH</span>;
      case 'TELEBIRR':
        return <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-0.5 rounded">TELEBIRR</span>;
      case 'CBE':
        return <span className="bg-purple-100 text-purple-800 text-xs font-semibold px-2.5 py-0.5 rounded">CBE</span>;
      default:
        return <span className="bg-gray-100 text-gray-700 text-xs font-semibold px-2.5 py-0.5 rounded">{method}</span>;
    }
  };

  const paymentsList = paymentsData?.data?.data || [];
  const summary = summaryData?.data?.data;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Payments</h1>
          <p className="text-sm text-gray-500 mt-0.5">Manage and track student fee collections</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-300 shadow-xs">
            <label className="text-xs font-medium text-gray-600">Month:</label>
            <select
              value={month}
              onChange={(e) => {
                setMonth(Number(e.target.value));
                setSuccessMessage(null);
              }}
              className="text-sm font-medium text-gray-900 bg-transparent focus:outline-none cursor-pointer"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-300 shadow-xs">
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

          <button
            onClick={handleExportReport}
            disabled={exportingReport}
            className="flex items-center gap-2 px-4 py-2 border border-blue-600 text-blue-600 rounded-lg hover:bg-blue-50 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors cursor-pointer"
          >
            {exportingReport ? 'Exporting...' : 'Export Report'}
          </button>

          <button
            onClick={handleOpenModal}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2 rounded-lg text-sm transition shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <span>+</span> Record Payment
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Total Collected</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              ETB {Number(summary?.totalAmountCollected || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-gray-400 mt-1">{formatMonthYear(month, year)}</p>
          </div>
          <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center font-bold text-lg">
            ETB
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Payments Recorded</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {summary?.totalPaidCount ?? 0}
            </p>
            <p className="text-xs text-gray-400 mt-1">{formatMonthYear(month, year)}</p>
          </div>
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center font-bold text-xl">
            #
          </div>
        </div>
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

      {/* Payments Table */}
      <div className="bg-white shadow-xs rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-600 min-w-[760px]">
            <thead className="bg-gray-50 text-gray-700 font-semibold border-b border-gray-200">
              <tr>
                <th className="py-3.5 px-4">Student Name</th>
                <th className="py-3.5 px-4">Grade</th>
                <th className="py-3.5 px-4">Fee Type</th>
                <th className="py-3.5 px-4">Amount</th>
                <th className="py-3.5 px-4">Method</th>
                <th className="py-3.5 px-4">Month/Year</th>
                <th className="py-3.5 px-4">Paid At</th>
                <th className="py-3.5 px-4">Recorded By</th>
                <th className="py-3.5 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                // Loading skeletons
                [1, 2, 3].map((n) => (
                  <tr key={n} className="animate-pulse">
                    <td className="py-4 px-4"><div className="h-4 bg-gray-200 rounded w-28"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-gray-200 rounded w-16"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-gray-200 rounded w-24"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-gray-200 rounded w-20"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-gray-200 rounded w-14"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-gray-200 rounded w-20"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-gray-200 rounded w-28"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-gray-200 rounded w-24"></div></td>
                    <td className="py-4 px-4 text-right"><div className="h-4 bg-gray-200 rounded w-14 ml-auto"></div></td>
                  </tr>
                ))
              ) : paymentsList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gray-400">
                    No payments recorded for this month yet.
                  </td>
                </tr>
              ) : (
                paymentsList.map((p) => (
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
                      <button
                        onClick={() => handleDownloadReceipt(p.id)}
                        disabled={downloadingId === p.id}
                        className="text-blue-600 hover:text-blue-800 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {downloadingId === p.id ? 'Downloading...' : 'Receipt'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Cash Payment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-2xl shadow-xl w-full max-w-md border border-gray-100 animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xl font-bold text-gray-900">Record Cash Payment</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-gray-500 mb-4">Record an in-person cash payment made by a student&apos;s parent.</p>

            {modalError && (
              <div className="mb-4 p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">
                {modalError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Student</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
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
                <label className="block text-xs font-semibold text-gray-700 mb-1">Fee Type</label>
                <select
                  value={selectedFeeTypeId}
                  onChange={(e) => setSelectedFeeTypeId(e.target.value)}
                  className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Month</label>
                  <select
                    value={formMonth}
                    onChange={(e) => setFormMonth(Number(e.target.value))}
                    className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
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
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Year</label>
                  <input
                    type="number"
                    value={formYear}
                    onChange={(e) => setFormYear(Number(e.target.value))}
                    className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Receipt #12345"
                  className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 mt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recordMutation.isPending}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition shadow-sm flex items-center gap-2 cursor-pointer"
                >
                  {recordMutation.isPending && (
                    <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  )}
                  {recordMutation.isPending ? 'Recording...' : 'Submit Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
