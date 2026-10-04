import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { recordCashPayment } from '../../api/payments';
import { getActiveStudents } from '../../api/students';
import { getActiveFees } from '../../api/fees';
import type { RecordCashPaymentRequest } from '../../types';

interface RecordPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultStudentId?: number | null;
  defaultFeeTypeId?: number | null;
  defaultMonth?: number;
  defaultYear?: number;
  onSuccess?: (studentId: number) => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const RecordPaymentModal = ({
  isOpen,
  onClose,
  defaultStudentId,
  defaultFeeTypeId,
  defaultMonth,
  defaultYear,
  onSuccess,
}: RecordPaymentModalProps) => {
  const queryClient = useQueryClient();
  const currentDate = new Date();

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedFeeTypeId, setSelectedFeeTypeId] = useState<string>('');
  const [formMonth, setFormMonth] = useState<number>(defaultMonth || (currentDate.getMonth() + 1));
  const [formYear, setFormYear] = useState<number>(defaultYear || currentDate.getFullYear());
  const [notes, setNotes] = useState<string>('');
  const [modalError, setModalError] = useState<string | null>(null);

  const { data: activeStudentsData } = useQuery({
    queryKey: ['students', 'active'],
    queryFn: () => getActiveStudents(),
    enabled: isOpen,
  });

  const { data: activeFeesData } = useQuery({
    queryKey: ['fees', 'active'],
    queryFn: () => getActiveFees(),
    enabled: isOpen,
  });

  useEffect(() => {
    if (isOpen) {
      setModalError(null);
      setSelectedStudentId(defaultStudentId ? defaultStudentId.toString() : '');
      setSelectedFeeTypeId(defaultFeeTypeId ? defaultFeeTypeId.toString() : '');
      setFormMonth(defaultMonth || (new Date().getMonth() + 1));
      setFormYear(defaultYear || new Date().getFullYear());
      setNotes('');
    }
  }, [isOpen, defaultStudentId, defaultFeeTypeId, defaultMonth, defaultYear]);

  const recordMutation = useMutation({
    mutationFn: recordCashPayment,
    onSuccess: () => {
      const studentIdNum = Number(selectedStudentId);
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['payment-summary'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['student-fee-status'] });

      onSuccess?.(studentIdNum);
      onClose();
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.message || error?.message || 'Failed to record payment';
      setModalError(msg);
    },
  });

  if (!isOpen) return null;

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

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
      <div className="bg-white p-6 rounded-2xl shadow-xl w-full max-w-md border border-gray-100">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xl font-bold text-gray-900">Record Cash Payment</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-lg font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
        <p className="text-xs text-gray-500 mb-4">
          Record an in-person cash payment made by a student&apos;s parent.
        </p>

        {modalError && (
          <div className="mb-4 p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">
            {modalError}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Student {defaultStudentId && <span className="text-gray-400 font-normal">(Pre-selected)</span>}
            </label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              disabled={Boolean(defaultStudentId)}
              className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:bg-gray-100 disabled:cursor-not-allowed"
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
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Fee Type {defaultFeeTypeId && <span className="text-gray-400 font-normal">(Pre-selected)</span>}
            </label>
            <select
              value={selectedFeeTypeId}
              onChange={(e) => setSelectedFeeTypeId(e.target.value)}
              disabled={Boolean(defaultFeeTypeId)}
              className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:bg-gray-100 disabled:cursor-not-allowed"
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
                className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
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
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 transition font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={recordMutation.isPending}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2 rounded-lg text-sm transition shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {recordMutation.isPending ? 'Recording...' : 'Record Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
