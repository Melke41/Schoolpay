import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { recordCashPayment, previewCashPayment } from '../../api/payments';
import { getPaymentSettings } from '../../api/payment-settings';
import { getActiveStudents } from '../../api/students';
import { getActiveFees } from '../../api/fees';
import type { RecordCashPaymentRequest } from '../../types';
import { Modal, Button, Input } from '../common';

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
  const [partialAmount, setPartialAmount] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [modalError, setModalError] = useState<string | null>(null);

  const { data: settingsData } = useQuery({
    queryKey: ['admin', 'payment-settings'],
    queryFn: async () => {
      const res = await getPaymentSettings();
      return res.data?.data;
    },
    enabled: isOpen,
  });

  const allowPartial = Boolean(settingsData?.allowPartialPayments);
  const minPartial = settingsData?.minPartialAmount;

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
      setPartialAmount('');
      setNotes('');
    }
  }, [isOpen, defaultStudentId, defaultFeeTypeId, defaultMonth, defaultYear]);

  const { data: previewData } = useQuery({
    queryKey: ['cash-preview', selectedStudentId, selectedFeeTypeId, formMonth, formYear, partialAmount],
    queryFn: () => previewCashPayment({
      studentId: Number(selectedStudentId),
      feeTypeId: Number(selectedFeeTypeId),
      month: Number(formMonth),
      year: Number(formYear),
      amount: partialAmount && Number(partialAmount) > 0 ? Number(partialAmount) : undefined,
    }),
    enabled: Boolean(selectedStudentId && selectedFeeTypeId && formMonth && formYear && isOpen),
    staleTime: 5000,
  });
  const preview = previewData?.data;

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

    let amt: number | undefined = undefined;
    if (allowPartial && partialAmount.trim()) {
      const parsed = parseFloat(partialAmount.trim());
      if (isNaN(parsed) || parsed <= 0) {
        setModalError('Partial payment amount must be a positive number.');
        return;
      }
      if (minPartial && parsed < minPartial) {
        setModalError(`Minimum partial payment allowed is ETB ${minPartial.toFixed(2)}.`);
        return;
      }
      amt = parsed;
    }

    const payload: RecordCashPaymentRequest = {
      studentId: Number(selectedStudentId),
      feeTypeId: Number(selectedFeeTypeId),
      month: Number(formMonth),
      year: Number(formYear),
      amount: amt,
      notes: notes.trim() || undefined,
    };

    recordMutation.mutate(payload);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Record Cash Payment"
      size="md"
    >
      <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-4">
        Record an in-person cash payment.
      </p>

      {modalError && (
        <div className="mb-4 p-3 bg-[#FFF0EB] text-[#9A3412] text-[18px] md:text-[16px] rounded-lg border border-[#C2410C]/30">
          {modalError}
        </div>
      )}

      <form onSubmit={handleFormSubmit} className="space-y-4">
        <div>
          <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
            Student {defaultStudentId && <span className="text-[#4B4B53] font-normal">(Pre-selected)</span>}
          </label>
          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            disabled={Boolean(defaultStudentId)}
            className="w-full border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] focus:ring-2 focus:ring-[#46319B] focus:border-[#46319B] outline-none transition-colors disabled:bg-[#F4F6F8] disabled:cursor-not-allowed"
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
          <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
            Fee Type {defaultFeeTypeId && <span className="text-[#4B4B53] font-normal">(Pre-selected)</span>}
          </label>
          <select
            value={selectedFeeTypeId}
            onChange={(e) => setSelectedFeeTypeId(e.target.value)}
            disabled={Boolean(defaultFeeTypeId)}
            className="w-full border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] focus:ring-2 focus:ring-[#46319B] focus:border-[#46319B] outline-none transition-colors disabled:bg-[#F4F6F8] disabled:cursor-not-allowed"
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
              className="w-full border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] focus:ring-2 focus:ring-[#46319B] focus:border-[#46319B] outline-none transition-colors cursor-pointer"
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

        {allowPartial && (
          <div>
            <Input
              label="Custom Payment Amount (ETB) — Leave blank for full amount"
              type="number"
              step="0.01"
              min={minPartial || 1}
              value={partialAmount}
              onChange={(e) => setPartialAmount(e.target.value)}
              placeholder="e.g. 500.00"
            />
            {minPartial && (
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
                Minimum partial payment allowed: ETB {Number(minPartial).toFixed(2)}
              </p>
            )}
          </div>
        )}

        {/* Live Cash Payment Breakdown Preview */}
        {preview && (
          <div className="p-3 bg-[#F3F2F9] border border-[#46319B]/20 rounded-xl space-y-2 text-[18px] md:text-[16px]">
            <div className="text-[18px] md:text-[16px] font-bold text-[#2A1B66] uppercase tracking-wider">
              Fee Breakdown Preview
            </div>
            <div className="flex justify-between text-[#4B4B53]">
              <span>Base Fee:</span>
              <span className="font-semibold text-[#15151B]">
                ETB {Number(preview.baseAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            {preview.discountAmount > 0 && (
              <div className="flex justify-between items-center text-[#46319B] text-[22px] md:text-[20px] font-bold">
                <span>Sibling/Student Discount:</span>
                <span>
                  -ETB {Number(preview.discountAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            )}
            {preview.lateFeeAmount > 0 && (
              <div className="flex justify-between text-[#9A3412]">
                <span>Late Fee:</span>
                <span className="font-semibold">
                  +ETB {Number(preview.lateFeeAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            )}
            {preview.earlyDiscountAmount > 0 && (
              <div className="flex justify-between items-center text-[#46319B] text-[22px] md:text-[20px] font-bold">
                <span>Early Payment Discount:</span>
                <span>
                  -ETB {Number(preview.earlyDiscountAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            )}
            <div className="flex justify-between items-center pt-1.5 border-t border-[#46319B]/20 font-bold text-[#15151B]">
              <span>Total to Collect:</span>
              <span className="text-xl font-extrabold text-[#46319B]">
                ETB {Number(preview.principalAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        )}

        <Input
          label="Notes (Optional)"
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Receipt #12345"
        />

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 mt-4">
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={recordMutation.isPending}
          >
            Record Payment
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default RecordPaymentModal;
