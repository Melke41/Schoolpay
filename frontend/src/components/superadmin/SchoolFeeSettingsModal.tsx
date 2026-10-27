import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getSuperAdminSchoolFeeSettings,
  updateSuperAdminSchoolFeeSettings,
  type SchoolFeeSettingsDto,
} from '../../api/payment-settings';
import { Modal, Button, Skeleton } from '../common';
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';

interface SchoolFeeSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  schoolId: number;
  schoolName: string;
}

export const SchoolFeeSettingsModal: React.FC<SchoolFeeSettingsModalProps> = ({
  isOpen,
  onClose,
  schoolId,
  schoolName,
}) => {
  const queryClient = useQueryClient();

  const [platformFeeMode, setPlatformFeeMode] = useState<'NONE' | 'ADDED_TO_PARENT' | 'DEDUCTED_FROM_SCHOOL'>('NONE');
  const [feePercent, setFeePercent] = useState<number>(0);
  const [feeFlatAmount, setFeeFlatAmount] = useState<string>('0.00');
  const [feeMinAmount, setFeeMinAmount] = useState<string>('');
  const [feeMaxAmount, setFeeMaxAmount] = useState<string>('');

  const { data: settingsData, isLoading } = useQuery({
    queryKey: ['superadmin', 'school-fee-settings', schoolId],
    queryFn: async () => {
      const res = await getSuperAdminSchoolFeeSettings(schoolId);
      return res.data?.data;
    },
    enabled: isOpen && !!schoolId,
  });

  useEffect(() => {
    if (settingsData) {
      setPlatformFeeMode(settingsData.platformFeeMode || 'NONE');
      setFeePercent(settingsData.feePercent ?? 0);
      setFeeFlatAmount(settingsData.feeFlatAmount != null ? String(settingsData.feeFlatAmount) : '0.00');
      setFeeMinAmount(settingsData.feeMinAmount != null ? String(settingsData.feeMinAmount) : '');
      setFeeMaxAmount(settingsData.feeMaxAmount != null ? String(settingsData.feeMaxAmount) : '');
    }
  }, [settingsData]);

  const updateMutation = useMutation({
    mutationFn: (payload: SchoolFeeSettingsDto) =>
      updateSuperAdminSchoolFeeSettings(schoolId, payload),
    onSuccess: () => {
      showSuccess(`Platform fee settings updated for ${schoolName}.`);
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'school-fee-settings', schoolId] });
      queryClient.invalidateQueries({ queryKey: ['schools'] });
      onClose();
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    if (platformFeeMode !== 'NONE') {
      if (feePercent < 0 || feePercent > 100) {
        showError('Fee percentage must be between 0% and 100%');
        return;
      }
      const flat = parseFloat(feeFlatAmount) || 0;
      if (flat < 0) {
        showError('Flat fee amount cannot be negative');
        return;
      }
      if (feeMinAmount && feeMaxAmount && parseFloat(feeMinAmount) > parseFloat(feeMaxAmount)) {
        showError('Minimum fee cap cannot exceed maximum fee cap');
        return;
      }
    }

    const payload: SchoolFeeSettingsDto = {
      platformFeeMode,
      feePercent,
      feeFlatAmount: parseFloat(feeFlatAmount) || 0,
      feeMinAmount: feeMinAmount ? parseFloat(feeMinAmount) : null,
      feeMaxAmount: feeMaxAmount ? parseFloat(feeMaxAmount) : null,
    };

    updateMutation.mutate(payload);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`⚙️ Platform Fee Policy — ${schoolName}`}
      size="md"
    >
      {isLoading ? (
        <div className="space-y-3 py-4">
          <Skeleton variant="card" height="h-16" />
          <Skeleton variant="card" height="h-24" />
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4 py-2">
          <div className="p-3 bg-indigo-50/80 border border-indigo-200 rounded-xl text-indigo-950 text-xs leading-relaxed">
            <p className="font-semibold mb-1">Super Admin Fee Control</p>
            <p>
              Platform fees apply strictly to digital parent payments (Telebirr, CBE Birr).
              Cash payments and subscriptions are never charged a transaction fee.
            </p>
          </div>

          {/* Fee Mode Selection */}
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
              Fee Collection Mode
            </label>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {[
                { id: 'NONE', label: 'No Fee (0%)', desc: 'No platform fee' },
                { id: 'ADDED_TO_PARENT', label: 'Parent Pays', desc: 'Added to total bill' },
                { id: 'DEDUCTED_FROM_SCHOOL', label: 'School Absorbs', desc: 'Deducted on payout' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPlatformFeeMode(opt.id as any)}
                  className={`p-3 rounded-xl border text-left transition ${
                    platformFeeMode === opt.id
                      ? 'border-indigo-600 bg-indigo-50 font-bold text-indigo-950 ring-2 ring-indigo-200'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <div className="font-semibold text-xs">{opt.label}</div>
                  <div className="text-[10px] text-gray-400 font-normal mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {platformFeeMode !== 'NONE' && (
            <div className="space-y-3 p-3.5 bg-gray-50 rounded-xl border border-gray-200">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Fee Percentage (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={feePercent}
                    onChange={(e) => setFeePercent(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Flat Fee (ETB)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={feeFlatAmount}
                    onChange={(e) => setFeeFlatAmount(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Min Fee Cap (ETB, Optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="None"
                    value={feeMinAmount}
                    onChange={(e) => setFeeMinAmount(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Max Fee Cap (ETB, Optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="None"
                    value={feeMaxAmount}
                    onChange={(e) => setFeeMaxAmount(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>
          )}

          {settingsData?.updatedByAdminName && (
            <p className="text-[11px] text-gray-400">
              Last updated by: <strong>{settingsData.updatedByAdminName}</strong>
              {settingsData.updatedAt ? ` on ${new Date(settingsData.updatedAt).toLocaleDateString()}` : ''}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              disabled={updateMutation.isPending}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {updateMutation.isPending ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
