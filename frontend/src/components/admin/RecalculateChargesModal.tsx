import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  previewRecalculateCharges,
  applyRecalculateCharges,
  type RecalculatePreviewResponse,
  type RecalculateApplyRequest,
} from '../../api/payment-settings';
import { Modal, Button, Badge, Skeleton } from '../common';
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';

interface RecalculateChargesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const RecalculateChargesModal: React.FC<RecalculateChargesModalProps> = ({
  isOpen,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const currentDate = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(currentDate.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(currentDate.getFullYear());

  const [previewData, setPreviewData] = useState<RecalculatePreviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<'diffs' | 'families'>('diffs');
  const [conflictError, setConflictError] = useState<string | null>(null);

  const previewMutation = useMutation({
    mutationFn: () => previewRecalculateCharges(selectedMonth, selectedYear),
    onSuccess: (res) => {
      setPreviewData(res.data?.data || null);
      setConflictError(null);
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const applyMutation = useMutation({
    mutationFn: (data: RecalculateApplyRequest) => applyRecalculateCharges(data),
    onSuccess: () => {
      showSuccess('Charges successfully recalculated and updated');
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['fees'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['student-fee-status'] });
      onClose();
    },
    onError: (err: any) => {
      if (err?.response?.status === 409) {
        setConflictError(
          'Conflict detected: Underlying charges or payments have changed since this preview was generated. Please refresh the preview.'
        );
      } else {
        showError(getErrorMessage(err));
      }
    },
  });

  const handlePreview = () => {
    setPreviewData(null);
    setConflictError(null);
    previewMutation.mutate();
  };

  const handleApply = () => {
    if (!previewData) return;
    applyMutation.mutate({
      month: previewData.month,
      year: previewData.year,
      expectedAffectedCount: previewData.affectedCount,
      expectedTotalChange: previewData.totalChange,
    });
  };

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Recalculate Charges Preview"
      size="xl"
    >
      <div className="space-y-5 py-2">
        {/* Period Selection Controls */}
        <div className="flex flex-wrap items-center gap-3 bg-gray-50 p-3.5 rounded-xl border border-gray-200">
          <div className="flex items-center gap-2">
            <label className="text-[18px] md:text-[16px] font-medium text-[#15151B]">Period:</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
              className="text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-[#46319B]"
            >
              {MONTH_NAMES.map((name, i) => (
                <option key={i + 1} value={i + 1}>
                  {name}
                </option>
              ))}
            </select>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-[#46319B]"
            >
              {[2024, 2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <Button
            variant="primary"
            onClick={handlePreview}
            disabled={previewMutation.isPending}
            className="text-[18px] md:text-[16px] py-2 px-4 flex items-center gap-1.5 ml-auto"
          >
            <span className={previewMutation.isPending ? 'animate-spin inline-block' : ''}>🔄</span>
            {previewMutation.isPending ? 'Calculating...' : 'Generate Preview'}
          </Button>
        </div>

        {/* 409 Conflict Banner */}
        {conflictError && (
          <div className="bg-[#FFF0EB] border border-[#C2410C]/30 p-3.5 rounded-xl flex items-start gap-3 text-[#9A3412]">
            <span className="text-xl shrink-0">⚠️</span>
            <div className="text-[18px] md:text-[16px] space-y-1">
              <p className="font-semibold text-[#9A3412]">Recalculation Conflict (409)</p>
              <p>{conflictError}</p>
              <Button
                variant="secondary"
                onClick={handlePreview}
                className="mt-2 text-[18px] md:text-[16px] py-1.5 px-3 border-[#C2410C]/40 text-[#9A3412] hover:bg-[#FFF0EB]"
              >
                Refresh Preview Now
              </Button>
            </div>
          </div>
        )}

        {/* Preview Results */}
        {previewMutation.isPending ? (
          <div className="space-y-3 py-6">
            <Skeleton variant="line" height="h-6" />
            <Skeleton variant="card" height="h-32" />
          </div>
        ) : previewData ? (
          <div className="space-y-4">
            {/* KPI Summary Banner */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-[#F3F2F9] p-3.5 rounded-xl border border-[#46319B]/20">
              <div>
                <p className="text-[18px] md:text-[16px] text-[#46319B] font-medium">Period</p>
                <p className="text-[18px] md:text-[16px] font-bold text-[#2A1B66]">
                  {MONTH_NAMES[previewData.month - 1]} {previewData.year}
                </p>
              </div>
              <div>
                <p className="text-[18px] md:text-[16px] text-[#46319B] font-medium">Affected Charges</p>
                <p className="text-[18px] md:text-[16px] font-bold text-[#2A1B66]">{previewData.affectedCount}</p>
              </div>
              <div>
                <p className="text-[18px] md:text-[16px] text-[#46319B] font-medium">Net Due Change</p>
                <p className={`text-[18px] md:text-[16px] font-bold ${previewData.totalChange < 0 ? 'text-[#46319B]' : 'text-[#2A1B66]'}`}>
                  {previewData.totalChange < 0 ? '-' : '+'}ETB {formatCurrency(Math.abs(previewData.totalChange))}
                </p>
              </div>
              <div>
                <p className="text-[18px] md:text-[16px] text-[#46319B] font-medium">Family Groups</p>
                <p className="text-[18px] md:text-[16px] font-bold text-[#2A1B66]">{previewData.familyGroups?.length || 0}</p>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-[#E1E7EC] text-[18px] md:text-[16px]">
              <button
                type="button"
                onClick={() => setActiveTab('diffs')}
                className={`py-2 px-4 font-medium border-b-2 transition-colors ${
                  activeTab === 'diffs'
                    ? 'border-[#46319B] text-[#46319B]'
                    : 'border-transparent text-[#4B4B53] hover:text-[#15151B]'
                }`}
              >
                Charge Diffs ({previewData.diffs?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('families')}
                className={`py-2 px-4 font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
                  activeTab === 'families'
                    ? 'border-[#46319B] text-[#46319B]'
                    : 'border-transparent text-[#4B4B53] hover:text-[#15151B]'
                }`}
              >
                <span>👨‍👩‍👧‍👦</span>
                Family Groups ({previewData.familyGroups?.length || 0})
              </button>
            </div>

            {/* Diffs Table */}
            {activeTab === 'diffs' && (
              <div className="border border-gray-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                {previewData.diffs && previewData.diffs.length > 0 ? (
                  <table className="w-full text-left text-[18px] md:text-[16px]">
                    <thead className="bg-gray-50 text-[#4B4B53] font-semibold border-b border-gray-200 sticky top-0">
                      <tr>
                        <th className="py-2.5 px-3">Student</th>
                        <th className="py-2.5 px-3">Fee Type</th>
                        <th className="py-2.5 px-3 text-right">Current Due</th>
                        <th className="py-2.5 px-3 text-right">New Due</th>
                        <th className="py-2.5 px-3 text-right">Delta</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {previewData.diffs.map((diff) => (
                        <tr key={diff.chargeId} className="hover:bg-gray-50">
                          <td className="py-2 px-3 font-medium text-gray-900">{diff.studentName}</td>
                          <td className="py-2 px-3 text-[#4B4B53]">{diff.feeTypeName}</td>
                          <td className="py-2 px-3 text-right text-[#4B4B53]">
                            ETB {formatCurrency(diff.currentDue)}
                          </td>
                          <td className="py-2 px-3 text-right font-medium text-[#46319B]">
                            ETB {formatCurrency(diff.newDue)}
                          </td>
                          <td className="py-2 px-3 text-right font-medium text-[#46319B]">
                            {diff.delta < 0 ? '-' : '+'}ETB {formatCurrency(Math.abs(diff.delta))}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className="text-[18px] md:text-[16px] uppercase font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-800">
                              {diff.newStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="py-8 text-center text-[18px] md:text-[16px] text-[#4B4B53]">
                    No charges would be modified for this period.
                  </div>
                )}
              </div>
            )}

            {/* Family Groups Preview */}
            {activeTab === 'families' && (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {previewData.familyGroups && previewData.familyGroups.length > 0 ? (
                  previewData.familyGroups.map((family, idx) => (
                    <div key={idx} className="bg-gray-50 p-3 rounded-lg border border-gray-200 space-y-2">
                      <div className="flex items-center justify-between text-[18px] md:text-[16px]">
                        <span className="font-semibold text-gray-900 font-mono">
                          {family.parentPhone}
                        </span>
                        <span className="text-[#4B4B53]">
                          {family.students.length} student{family.students.length > 1 ? 's' : ''}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[18px] md:text-[16px]">
                        {family.students.map((st) => (
                          <div
                            key={st.studentId}
                            className="bg-white p-2.5 rounded border border-gray-200 flex items-center justify-between"
                          >
                            <div>
                              <span className="font-medium text-gray-900">{st.fullName}</span>{' '}
                              <span className="text-[#4B4B53]">({st.grade})</span>
                            </div>
                            <div className="text-right">
                              {st.excludedFromSiblingDiscount ? (
                                <Badge variant="warning">Excluded</Badge>
                              ) : (
                                <span className="text-[22px] md:text-[20px] font-bold text-[#46319B]">
                                  #{st.siblingOrder}: {st.siblingDiscountPercent}% off
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-[18px] md:text-[16px] text-[#4B4B53]">
                    No family groups found.
                  </div>
                )}
              </div>
            )}

            {/* Action Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-gray-200">
              <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                {previewData.affectedCount > 0
                  ? `Ready to apply recalculation to ${previewData.affectedCount} charge(s).`
                  : 'No changes required for this period.'}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="secondary" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleApply}
                  disabled={previewData.affectedCount === 0 || applyMutation.isPending}
                  className="bg-[#46319B] hover:bg-[#382580] text-white"
                >
                  {applyMutation.isPending ? 'Applying...' : 'Apply Changes'}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-12 text-center text-[18px] md:text-[16px] text-[#4B4B53] space-y-2">
            <div className="text-3xl mx-auto">🔄</div>
            <p>Select a month and year above, then click <strong>Generate Preview</strong>.</p>
          </div>
        )}
      </div>
    </Modal>
  );
};
