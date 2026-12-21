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

  const [feeMode, setPlatformFeeMode] = useState<'NONE' | 'ADDED_TO_PARENT' | 'DEDUCTED_FROM_SCHOOL'>('NONE');
  const [feePercent, setFeePercent] = useState<number>(0);
  const [feeFlat, setFeeFlatAmount] = useState<string>('0.00');
  const [minFee, setFeeMinAmount] = useState<string>('');
  const [maxFee, setFeeMaxAmount] = useState<string>('');

  const [allowChoice,setAllowChoice] = useState(false);
  const { data: settingsData, isLoading, isError } = useQuery({
    queryKey: ['superadmin', 'school-fee-settings', schoolId],
    queryFn: async () => {
      const res = await getSuperAdminSchoolFeeSettings(schoolId);
      return res.data?.data;
    },
    enabled: isOpen && !!schoolId,
  });

  useEffect(() => {
    if (settingsData) {
      setAllowChoice(!!settingsData.payerChoiceAllowed);
      setPlatformFeeMode(settingsData.feeMode || 'NONE');
      setFeePercent(settingsData.feePercent ?? 0);
      setFeeFlatAmount(settingsData.feeFlat != null ? String(settingsData.feeFlat) : '0.00');
      setFeeMinAmount(settingsData.minFee != null ? String(settingsData.minFee) : '');
      setFeeMaxAmount(settingsData.maxFee != null ? String(settingsData.maxFee) : '');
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

    if (feeMode !== 'NONE') {
      if (feePercent < 0 || feePercent > 100) {
        showError('Fee percentage must be between 0% and 100%');
        return;
      }
      const flat = parseFloat(feeFlat) || 0;
      if (flat < 0) {
        showError('Flat fee amount cannot be negative');
        return;
      }
      if (minFee && maxFee && parseFloat(minFee) > parseFloat(maxFee)) {
        showError('Minimum fee cap cannot exceed maximum fee cap');
        return;
      }
    }

    const payload: SchoolFeeSettingsDto = {
      feeMode,
      policyVersion: settingsData?.policyVersion,
      payerChoiceAllowed: feeMode !== 'NONE' && allowChoice,
      feePercent: feeMode === 'NONE' ? 0 : feePercent,
      feeFlat: feeMode === 'NONE' ? 0 : parseFloat(feeFlat) || 0,
      minFee: feeMode !== 'NONE' && minFee ? parseFloat(minFee) : null,
      maxFee: feeMode !== 'NONE' && maxFee ? parseFloat(maxFee) : null,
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
      {isError ? <p role="alert">Unable to load the fee agreement. Reopen to retry.</p> : isLoading ? (
        <div className="space-y-3 py-4">
          <Skeleton variant="card" height="h-16" />
          <Skeleton variant="card" height="h-24" />
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4 py-2">
          <div className="p-3.5 bg-[#F3F2F9] border border-[#E1E7EC] rounded-xl text-[#15151B] text-[18px] md:text-[16px] leading-relaxed">
            <p className="font-semibold text-[#2A1B66] mb-1">Super Admin Fee Control</p>
            <p className="text-[#4B4B53]">
              Apply only agreed digital payment terms. Cash and subscriptions are excluded. Actual settlement must be verified with the provider.
            </p>
          </div>

          {/* Fee Mode Selection */}
          <div>
            <label className="block text-[18px] md:text-[16px] font-bold text-[#15151B] uppercase tracking-wider mb-2">
              Fee Collection Mode
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[18px] md:text-[16px]">
              {[
                { id: 'NONE', label: 'No Fee (0%)', desc: 'No platform fee' },
                { id: 'ADDED_TO_PARENT', label: 'Parent Pays', desc: 'Added to bill' },
                { id: 'DEDUCTED_FROM_SCHOOL', label: 'School Absorbs', desc: 'School bears cost' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPlatformFeeMode(opt.id as 'NONE' | 'ADDED_TO_PARENT' | 'DEDUCTED_FROM_SCHOOL')}
                  className={`p-3 rounded-xl border text-left transition ${
                    feeMode === opt.id
                      ? 'border-[#46319B] bg-[#F3F2F9] font-bold text-[#2A1B66] ring-2 ring-[#46319B]/20'
                      : 'border-[#E1E7EC] bg-white text-[#15151B] hover:bg-[#F4F6F8]'
                  }`}
                >
                  <div className="font-semibold text-[18px] md:text-[16px]">{opt.label}</div>
                  <div className="text-[18px] md:text-[16px] text-[#4B4B53] font-normal mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {feeMode !== 'NONE' && (
            <div className="space-y-3 p-3.5 bg-[#F4F6F8] rounded-xl border border-[#E1E7EC]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[18px] md:text-[16px]">
                <div>
                  <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                    Fee Percentage (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={feePercent}
                    onChange={(e) => setFeePercent(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-white border border-[#E1E7EC] rounded-lg text-[18px] md:text-[16px] text-[#15151B] focus:ring-2 focus:ring-[#46319B] font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                    Flat Fee (ETB)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={feeFlat}
                    onChange={(e) => setFeeFlatAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#E1E7EC] rounded-lg text-[18px] md:text-[16px] text-[#15151B] focus:ring-2 focus:ring-[#46319B] font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[18px] md:text-[16px] pt-1">
                <div>
                  <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                    Min Fee Cap (ETB, Optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="None"
                    value={minFee}
                    onChange={(e) => setFeeMinAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#E1E7EC] rounded-lg text-[18px] md:text-[16px] text-[#15151B] focus:ring-2 focus:ring-[#46319B]"
                  />
                </div>
                <div>
                  <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                    Max Fee Cap (ETB, Optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="None"
                    value={maxFee}
                    onChange={(e) => setFeeMaxAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#E1E7EC] rounded-lg text-[18px] md:text-[16px] text-[#15151B] focus:ring-2 focus:ring-[#46319B]"
                  />
                </div>
              </div>
            </div>
          )}

          {feeMode !== 'NONE' && <div className="space-y-3">
            <label className="block"><input type="checkbox" checked={allowChoice} onChange={e=>setAllowChoice(e.target.checked)} /> Allow the school to switch between parent and school payment of this fee.</label>
            <label className="block"><input type="checkbox" required /> I confirmed the selected terms with the school and provider.</label>
          </div>}
          {settingsData?.updatedByAdminName && (
            <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
              Last updated by: <strong className="text-[#15151B]">{settingsData.updatedByAdminName}</strong>
              {settingsData.updatedAt ? ` on ${new Date(settingsData.updatedAt).toLocaleDateString()}` : ''}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-[#E1E7EC]">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              disabled={updateMutation.isPending}
              className="bg-[#46319B] hover:bg-[#382580] text-white"
            >
              {updateMutation.isPending ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
