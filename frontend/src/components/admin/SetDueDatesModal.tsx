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
        <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-xl text-blue-900 text-xs leading-relaxed">
          <p className="font-semibold text-blue-950 mb-1">Non-Retroactivity Policy Notice</p>
          <p>
            Due dates are normally assigned automatically when new monthly charges are created.
            Use this utility to explicitly set due dates (Day {defaultDueDay || 10} of the month) on charges
            for the selected month that currently have no due date.
          </p>
        </div>

        {/* Month / Year Selector */}
        <div className="flex flex-wrap items-center gap-3 bg-gray-50 p-3.5 rounded-xl border border-gray-200">
          <div>
            <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
              Month
            </label>
            <select
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(Number(e.target.value));
                setPreviewData(null);
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              {months.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
              Year
            </label>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(Number(e.target.value));
                setPreviewData(null);
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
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
            <div className="flex items-center justify-between text-xs font-semibold text-gray-800 bg-emerald-50 px-3.5 py-2.5 rounded-lg border border-emerald-200">
              <span>Charges Eligible for Due Date:</span>
              <span className="font-extrabold text-emerald-700 text-sm">
                {previewData.affectedCount} charge{previewData.affectedCount === 1 ? '' : 's'}
              </span>
            </div>

            {previewData.charges && previewData.charges.length > 0 ? (
              <div className="border border-gray-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-100 text-gray-600 font-bold sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2">Fee</th>
                      <th className="px-3 py-2 text-right">Amount Due</th>
                      <th className="px-3 py-2 text-right">New Due Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {previewData.charges.map((item) => (
                      <tr key={item.chargeId} className="hover:bg-gray-50/70">
                        <td className="px-3 py-1.5 font-medium text-gray-900">{item.studentName}</td>
                        <td className="px-3 py-1.5 text-gray-600">{item.feeTypeName}</td>
                        <td className="px-3 py-1.5 text-right font-semibold text-gray-900">
                          ETB {formatCurrency(item.amountDue)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono text-blue-700 font-semibold">
                          {item.newDueDate}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-gray-500 italic text-center py-4 bg-gray-50 rounded-xl border border-gray-200">
                All unpaid charges for this month already have assigned due dates.
              </p>
            )}
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => applyMutation.mutate()}
            disabled={!previewData || previewData.affectedCount === 0 || applyMutation.isPending}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            {applyMutation.isPending ? 'Applying...' : `Set Due Dates (${previewData?.affectedCount || 0})`}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
