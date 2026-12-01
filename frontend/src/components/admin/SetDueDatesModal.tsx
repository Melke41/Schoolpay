import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  previewSetDueDates,
  applySetDueDates,
  type DueDatePreviewResponse,
} from '../../api/payment-settings';
import { Modal, Button } from '../common';
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';

interface SetDueDatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDueDay?: number | null;
}

export const SetDueDatesModal: React.FC<SetDueDatesModalProps> = ({
  isOpen,
  onClose,
  defaultDueDay,
}) => {
  const queryClient = useQueryClient();
  const currentDate = new Date();
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());
  const [previewData, setPreviewData] = useState<DueDatePreviewResponse | null>(null);

  const months = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' },
  ];

  const previewMutation = useMutation({
    mutationFn: () => previewSetDueDates(selectedMonth, selectedYear),
    onSuccess: (res) => {
      setPreviewData(res.data?.data || null);
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const applyMutation = useMutation({
    mutationFn: () =>
      applySetDueDates({
        month: selectedMonth,
        year: selectedYear,
        expectedAffectedCount: previewData?.affectedCount || 0,
      }),
    onSuccess: (res) => {
      const count = res.data?.data?.affectedCount ?? previewData?.affectedCount ?? 0;
      showSuccess(`Successfully set due dates on ${count} unpaid charges.`);
      queryClient.invalidateQueries({ queryKey: ['admin', 'charges'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const formatCurrency = (val: number) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="📅 Set Due Dates on Unpaid Charges"
      size="lg"
    >
      <div className="space-y-5 py-1">
        <div className="p-3.5 bg-[#F3F2F9] border border-[#46319B]/20 rounded-xl text-[#2A1B66] text-[18px] md:text-[16px] leading-relaxed">
          <p className="font-semibold text-[#2A1B66] mb-1">Due Date Policy</p>
          <p>
            Assigns due dates (Day {defaultDueDay || 10}) to unpaid charges for the selected month that currently have no due date.
          </p>
        </div>

        {/* Month / Year Selector */}
        <div className="flex flex-wrap items-center gap-3 bg-[#F4F6F8] p-3.5 rounded-xl border border-[#E1E7EC]">
          <div>
            <label className="block text-[18px] md:text-[16px] font-bold text-[#4B4B53] uppercase tracking-wider mb-1">
              Month
            </label>
            <select
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(Number(e.target.value));
                setPreviewData(null);
              }}
              className="px-3 py-2 text-[18px] md:text-[16px] font-semibold bg-white border border-[#E1E7EC] rounded-lg focus:ring-2 focus:ring-[#46319B]"
            >
              {months.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[18px] md:text-[16px] font-bold text-[#4B4B53] uppercase tracking-wider mb-1">
              Year
            </label>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(Number(e.target.value));
                setPreviewData(null);
              }}
              className="px-3 py-2 text-[18px] md:text-[16px] font-semibold bg-white border border-[#E1E7EC] rounded-lg focus:ring-2 focus:ring-[#46319B]"
            >
              {[currentDate.getFullYear() - 1, currentDate.getFullYear(), currentDate.getFullYear() + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 flex justify-end items-end pt-5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => previewMutation.mutate()}
              disabled={previewMutation.isPending}
            >
              {previewMutation.isPending ? 'Analyzing...' : '🔍 Preview Unpaid Charges'}
            </Button>
          </div>
        </div>

        {/* Preview Results */}
        {previewData && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[18px] md:text-[16px] font-semibold text-[#15151B] bg-[#F3F2F9] px-3.5 py-2.5 rounded-lg border border-[#46319B]/20">
              <span>Charges Eligible for Due Date:</span>
              <span className="font-extrabold text-[#46319B] text-xl">
                {previewData.affectedCount} charge{previewData.affectedCount === 1 ? '' : 's'}
              </span>
            </div>

            {previewData.charges && previewData.charges.length > 0 ? (
              <div className="border border-[#E1E7EC] rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                <table className="w-full text-left text-[18px] md:text-[16px]">
                  <thead className="bg-[#F4F6F8] text-[#4B4B53] font-bold sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2">Fee</th>
                      <th className="px-3 py-2 text-right">Amount Due</th>
                      <th className="px-3 py-2 text-right">New Due Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E7EC] bg-white">
                    {previewData.charges.map((item) => (
                      <tr key={item.chargeId} className="hover:bg-[#F4F6F8]">
                        <td className="px-3 py-2 font-medium text-[#15151B]">{item.studentName}</td>
                        <td className="px-3 py-2 text-[#4B4B53]">{item.feeTypeName}</td>
                        <td className="px-3 py-2 text-right font-semibold text-[#15151B]">
                          ETB {formatCurrency(item.amountDue)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[#46319B] font-semibold">
                          {item.newDueDate}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] italic text-center py-4 bg-[#F4F6F8] rounded-xl border border-[#E1E7EC]">
                All unpaid charges for this month already have assigned due dates.
              </p>
            )}
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex justify-end gap-3 pt-3 border-t border-[#E1E7EC]">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => applyMutation.mutate()}
            disabled={!previewData || previewData.affectedCount === 0 || applyMutation.isPending}
            className="bg-[#46319B] hover:bg-[#382580] text-white"
          >
            {applyMutation.isPending ? 'Applying...' : `Set Due Dates (${previewData?.affectedCount || 0})`}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
