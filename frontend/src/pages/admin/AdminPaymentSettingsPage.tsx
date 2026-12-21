import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getPaymentSettings,
  updatePaymentSettings,
  getSchoolFeeSettings,
  chooseFeePayer,
  exportFeeStatement,
  type PaymentSettingsDto,
} from '../../api/payment-settings';
import { Button, Card, Input, Modal, Skeleton } from '../../components/common';
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';
import { RecalculateChargesModal } from '../../components/admin/RecalculateChargesModal';
import { SetDueDatesModal } from '../../components/admin/SetDueDatesModal';

export const AdminPaymentSettingsPage: React.FC = () => {
  const queryClient = useQueryClient();

  const [allowPartial, setAllowPartial] = useState(false);
  const [minPartial, setMinPartial] = useState<string>('');
  const [siblingEnabled, setSiblingEnabled] = useState(false);
  const [sibling2nd, setSibling2nd] = useState<number>(0);
  const [sibling3rd, setSibling3rd] = useState<number>(0);
  const [sibling4thPlus, setSibling4thPlus] = useState<string>('');
  const [siblingCategories, setSiblingCategories] = useState<string>('TUITION');
  const [siblingOrdering, setSiblingOrdering] = useState<string>('OLDEST_FIRST');
  const [staffChildDefault, setStaffChildDefault] = useState<number>(0);
  const [allowStacking, setAllowStacking] = useState(false);

  // Step 6C State
  const [dueDatesEnabled, setDueDatesEnabled] = useState(false);
  const [defaultDueDay, setDefaultDueDay] = useState<number>(10);
  const [gracePeriodDays, setGracePeriodDays] = useState<number>(5);
  const [preDueReminderDays, setPreDueReminderDays] = useState<number>(3);

  const [lateFeeEnabled, setLateFeeEnabled] = useState(false);
  const [lateFeeType, setLateFeeType] = useState<'FLAT' | 'PERCENT'>('FLAT');
  const [lateFeeAmount, setLateFeeAmount] = useState<string>('100.00');
  const [lateFeePercent, setLateFeePercent] = useState<number>(5);
  const [lateFeeMaxAmount, setLateFeeMaxAmount] = useState<string>('');
  const [lateFeeCategories, setLateFeeCategories] = useState<string>('TUITION');

  const [earlyDiscountEnabled, setEarlyDiscountEnabled] = useState(false);
  const [earlyDiscountPercent, setEarlyDiscountPercent] = useState<number>(5);
  const [earlyDiscountDaysBeforeDue, setEarlyDiscountDaysBeforeDue] = useState<number>(10);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showRecalculateModal, setShowRecalculateModal] = useState(false);
  const [showSetDueDatesModal, setShowSetDueDatesModal] = useState(false);
  const [exportStatementLoading, setExportStatementLoading] = useState(false);

  const { data: settingsData, isLoading, error } = useQuery({
    queryKey: ['admin', 'payment-settings'],
    queryFn: async () => {
      const res = await getPaymentSettings();
      return res.data?.data;
    },
  });

  const payerMutation = useMutation({
    mutationFn: ({mode, version}: {mode: 'ADDED_TO_PARENT' | 'DEDUCTED_FROM_SCHOOL'; version: number}) => chooseFeePayer(mode,version),
    onSuccess: () => showSuccess('Fee payer updated for new quotes.'),
    onError: (error: unknown) => showError(getErrorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({queryKey:['admin','school-fee-settings']}),
  });
  const { data: feeSettingsData, isLoading: isFeeSettingsLoading, isError: feeSettingsError } = useQuery({
    queryKey: ['admin', 'school-fee-settings'],
    queryFn: async () => {
      const res = await getSchoolFeeSettings();
      return res.data?.data;
    },
  });

  useEffect(() => {
    if (settingsData) {
      setAllowPartial(Boolean(settingsData.allowPartialPayments));
      setMinPartial(settingsData.minPartialAmount != null ? String(settingsData.minPartialAmount) : '');
      setSiblingEnabled(Boolean(settingsData.siblingDiscountEnabled));
      setSibling2nd(settingsData.sibling2ndPercent ?? 0);
      setSibling3rd(settingsData.sibling3rdPlusPercent ?? 0);
      setSibling4thPlus(settingsData.sibling4thPlusPercent != null ? String(settingsData.sibling4thPlusPercent) : '');
      setSiblingCategories(settingsData.siblingFeeCategories || 'TUITION');
      setSiblingOrdering(settingsData.siblingOrdering || 'OLDEST_FIRST');
      setStaffChildDefault(settingsData.staffChildDefaultPercent ?? 0);
      setAllowStacking(Boolean(settingsData.allowDiscountStacking));

      // Step 6C initialization
      setDueDatesEnabled(Boolean(settingsData.dueDatesEnabled));
      setDefaultDueDay(settingsData.defaultDueDay ?? 10);
      setGracePeriodDays(settingsData.gracePeriodDays ?? 0);
      setPreDueReminderDays(settingsData.preDueReminderDays ?? 0);
      setLateFeeEnabled(Boolean(settingsData.lateFeeEnabled));
      setLateFeeType(settingsData.lateFeeType || 'FLAT');
      setLateFeeAmount(settingsData.lateFeeAmount != null ? String(settingsData.lateFeeAmount) : '0.00');
      setLateFeePercent(settingsData.lateFeePercent ?? 0);
      setLateFeeMaxAmount(settingsData.lateFeeMaxAmount != null ? String(settingsData.lateFeeMaxAmount) : '');
      setLateFeeCategories(settingsData.lateFeeCategories || 'TUITION');
      setEarlyDiscountEnabled(Boolean(settingsData.earlyDiscountEnabled));
      setEarlyDiscountPercent(settingsData.earlyDiscountPercent ?? 0);
      setEarlyDiscountDaysBeforeDue(settingsData.earlyDiscountDaysBeforeDue ?? 5);
    }
  }, [settingsData]);

  const saveMutation = useMutation({
    mutationFn: (payload: PaymentSettingsDto) => updatePaymentSettings(payload),
    onSuccess: () => {
      showSuccess('Payment and discount settings updated successfully');
      queryClient.invalidateQueries({ queryKey: ['admin', 'payment-settings'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setShowConfirmModal(false);
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
      setShowConfirmModal(false);
    },
  });

  const handleSaveClick = (e: React.FormEvent) => {
    e.preventDefault();

    if (allowPartial && minPartial && parseFloat(minPartial) <= 0) {
      showError('Minimum partial payment amount must be greater than zero');
      return;
    }
    if (siblingEnabled) {
      if (sibling2nd < 0 || sibling2nd > 100 || sibling3rd < 0 || sibling3rd > 100) {
        showError('Sibling discount percentages must be between 0% and 100%');
        return;
      }
    }
    if (dueDatesEnabled) {
      if (defaultDueDay < 1 || defaultDueDay > 31) {
        showError('Due day of month must be between 1 and 31');
        return;
      }
      if (gracePeriodDays < 0 || gracePeriodDays > 60) {
        showError('Grace period days must be between 0 and 60');
        return;
      }
    }
    if (lateFeeEnabled) {
      if (!dueDatesEnabled) {
        showError('Due dates must be enabled before enabling late fees');
        return;
      }
      if (lateFeeType === 'FLAT' && (parseFloat(lateFeeAmount) <= 0 || isNaN(parseFloat(lateFeeAmount)))) {
        showError('Late fee flat amount must be greater than zero');
        return;
      }
      if (lateFeeType === 'PERCENT' && (lateFeePercent <= 0 || lateFeePercent > 100)) {
        showError('Late fee percentage must be between 1% and 100%');
        return;
      }
    }
    if (earlyDiscountEnabled) {
      if (!dueDatesEnabled) {
        showError('Due dates must be enabled before enabling early payment discounts');
        return;
      }
      if (earlyDiscountPercent <= 0 || earlyDiscountPercent > 100) {
        showError('Early discount percentage must be between 1% and 100%');
        return;
      }
      if (earlyDiscountDaysBeforeDue < 1) {
        showError('Early discount days before due must be at least 1 day');
        return;
      }
    }

    setShowConfirmModal(true);
  };

  const confirmSave = () => {
    const payload: PaymentSettingsDto = {
      allowPartialPayments: allowPartial,
      minPartialAmount: allowPartial && minPartial ? parseFloat(minPartial) : null,
      siblingDiscountEnabled: siblingEnabled,
      sibling2ndPercent: sibling2nd,
      sibling3rdPlusPercent: sibling3rd,
      sibling4thPlusPercent: sibling4thPlus ? parseFloat(sibling4thPlus) : null,
      siblingFeeCategories: siblingCategories,
      siblingOrdering: siblingOrdering,
      staffChildDefaultPercent: staffChildDefault,
      allowDiscountStacking: allowStacking,

      // Step 6C
      dueDatesEnabled,
      defaultDueDay,
      gracePeriodDays,
      preDueReminderDays,
      lateFeeEnabled,
      lateFeeType,
      lateFeeAmount: lateFeeType === 'FLAT' ? parseFloat(lateFeeAmount) || 0 : undefined,
      lateFeePercent: lateFeeType === 'PERCENT' ? lateFeePercent : undefined,
      lateFeeMaxAmount: lateFeeMaxAmount ? parseFloat(lateFeeMaxAmount) : null,
      lateFeeCategories,
      earlyDiscountEnabled,
      earlyDiscountPercent,
      earlyDiscountDaysBeforeDue,
    };
    saveMutation.mutate(payload);
  };

  if (isLoading) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        <Skeleton variant="line" height="h-8" />
        <Skeleton variant="card" height="h-48" />
        <Skeleton variant="card" height="h-48" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 max-w-5xl mx-auto text-center space-y-3">
        <div className="text-3xl text-[#9A3412] mx-auto">⚠️</div>
        <p className="text-[#9A3412] font-medium">Failed to load payment settings.</p>
        <Button variant="secondary" onClick={() => queryClient.invalidateQueries({ queryKey: ['admin', 'payment-settings'] })}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Payment & Discount Settings</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
            Partial payments, sibling discounts, and fee policies.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => setShowRecalculateModal(true)}
            className="flex items-center gap-2 border-[#46319B]/30 text-[#46319B] hover:bg-[#F3F2F9]"
          >
            <span>🔄</span>
            Recalculate Charges
          </Button>
          <Button
            variant="primary"
            onClick={handleSaveClick}
            disabled={saveMutation.isPending}
            className="shadow-sm"
          >
            {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>

      {/* Non-retroactive Info Banner */}
      <div className="bg-[#FFF0EB] border border-[#C2410C]/30 rounded-xl p-4 flex items-start gap-3 text-[#9A3412]">
        <span className="text-xl shrink-0">🛡️</span>
        <div className="text-[18px] md:text-[16px] space-y-1">
          <p className="font-semibold text-[#9A3412]">Non-Retroactivity Policy</p>
          <p className="text-[#9A3412] leading-relaxed">
            Applies to future charges only. Use <strong>Recalculate Charges</strong> to update existing unpaid charges.
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveClick} className="space-y-6">
        {/* Partial Payments Section */}
        <Card className="p-6 border border-[#E1E7EC] rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-[#F3F2F9] text-[#46319B] shrink-0 text-xl">
              💳
            </div>
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#15151B]">Partial Payments</h2>
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                    Allow installment payments for school fees.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowPartial}
                    onChange={(e) => setAllowPartial(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#E1E7EC] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#46319B]"></div>
                </label>
              </div>

              {allowPartial && (
                <div className="pt-3 border-t border-gray-100 max-w-sm">
                  <label className="block text-[18px] md:text-[16px] font-medium text-gray-700 mb-1">
                    Minimum Partial Amount (ETB) <span className="text-[#4B4B53] font-normal">(Optional)</span>
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="1"
                    placeholder="e.g. 200.00"
                    value={minPartial}
                    onChange={(e) => setMinPartial(e.target.value)}
                    className="w-full"
                  />
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Sibling Discounts Section */}
        <Card className="p-6 border border-[#E1E7EC] rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-[#F3F2F9] text-[#46319B] shrink-0 text-xl">
              👨‍👩‍👧‍👦
            </div>
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#15151B]">Sibling Discount Rules</h2>
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                    Auto-discount tuition for students sharing a parent phone.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={siblingEnabled}
                    onChange={(e) => setSiblingEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#E1E7EC] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#46319B]"></div>
                </label>
              </div>

              {siblingEnabled && (
                <div className="pt-3 border-t border-[#E1E7EC] space-y-4">
                  {/* Plain language summary banner */}
                  <div className="bg-[#F3F2F9] border border-[#46319B]/20 rounded-lg p-3 text-[22px] md:text-[20px] font-bold text-[#2A1B66] flex flex-wrap items-center gap-2">
                    <span>
                      2nd: {sibling2nd}% · 3rd: {sibling3rd}% · 4th+: {sibling4thPlus || sibling3rd}% off
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[18px] md:text-[16px] font-medium text-gray-700 mb-1">
                        2nd Sibling (%)
                      </label>
                      <div className="relative">
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={sibling2nd}
                          onChange={(e) => setSibling2nd(parseFloat(e.target.value) || 0)}
                          className="w-full pr-8 text-[22px] md:text-[20px] font-bold"
                        />
                        <span className="absolute right-3 top-2.5 text-[18px] md:text-[16px] text-[#4B4B53] font-medium">%</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[18px] md:text-[16px] font-medium text-gray-700 mb-1">
                        3rd Sibling (%)
                      </label>
                      <div className="relative">
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={sibling3rd}
                          onChange={(e) => setSibling3rd(parseFloat(e.target.value) || 0)}
                          className="w-full pr-8 text-[22px] md:text-[20px] font-bold"
                        />
                        <span className="absolute right-3 top-2.5 text-[18px] md:text-[16px] text-[#4B4B53] font-medium">%</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[18px] md:text-[16px] font-medium text-gray-700 mb-1">
                        4th+ Sibling (%)
                      </label>
                      <div className="relative">
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          placeholder={`Default (${sibling3rd}%)`}
                          value={sibling4thPlus}
                          onChange={(e) => setSibling4thPlus(e.target.value)}
                          className="w-full pr-8 text-[22px] md:text-[20px] font-bold"
                        />
                        <span className="absolute right-3 top-2.5 text-[18px] md:text-[16px] text-[#4B4B53] font-medium">%</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label className="block text-[18px] md:text-[16px] font-medium text-gray-700 mb-1">
                        Sibling Ordering Mode
                      </label>
                      <select
                        value={siblingOrdering}
                        onChange={(e) => setSiblingOrdering(e.target.value)}
                        className="w-full text-[18px] md:text-[16px] rounded-lg border-[#E1E7EC] shadow-sm focus:border-[#46319B] focus:ring-[#46319B] py-2 px-3 border"
                      >
                        <option value="OLDEST_FIRST">Oldest First (Default)</option>
                        <option value="YOUNGEST_FIRST">Youngest First</option>
                        <option value="HIGHEST_GRADE_FIRST">Highest Grade First</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[18px] md:text-[16px] font-medium text-gray-700 mb-1">
                        Applicable Fee Categories
                      </label>
                      <Input
                        type="text"
                        value={siblingCategories}
                        onChange={(e) => setSiblingCategories(e.target.value)}
                        placeholder="TUITION"
                        className="w-full text-[18px] md:text-[16px]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Staff Child Benefits Card */}
        <Card className="p-6 border border-[#E1E7EC] rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-[#F3F2F9] text-[#46319B] shrink-0 text-xl">
              🎓
            </div>
            <div className="flex-1 space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-[#15151B]">Staff Child Benefit Policy</h2>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                  Default discount for children of school staff.
                </p>
              </div>

              <div className="max-w-xs">
                <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                  Staff Child Default Discount (%)
                </label>
                <div className="relative">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={staffChildDefault}
                    onChange={(e) => setStaffChildDefault(parseFloat(e.target.value) || 0)}
                    className="w-full pr-8 text-[22px] md:text-[20px] font-bold"
                  />
                  <span className="absolute right-3 top-2.5 text-[18px] md:text-[16px] text-[#4B4B53] font-medium">%</span>
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* Discount Stacking Section */}
        <Card className="p-6 border border-[#E1E7EC] rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-[#F3F2F9] text-[#46319B] shrink-0 text-xl">
              🥞
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#15151B]">Allow Discount Stacking</h2>
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                    {allowStacking ? 'Stacking ON: eligible discounts combine.' : 'Stacking OFF: single largest discount applies.'}
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowStacking}
                    onChange={(e) => setAllowStacking(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#E1E7EC] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#46319B]"></div>
                </label>
              </div>
            </div>
          </div>
        </Card>

        {/* Step 6C: Due Dates & Grace Period Policy */}
        <Card className="p-6 border border-[#E1E7EC] rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-[#F3F2F9] text-[#46319B] shrink-0 text-xl">
              📅
            </div>
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#15151B]">Due Dates & Grace Period Policy</h2>
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                    Monthly payment deadlines and pre-due reminders.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dueDatesEnabled}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      setDueDatesEnabled(enabled);
                      if (!enabled) {
                        setLateFeeEnabled(false);
                        setEarlyDiscountEnabled(false);
                      }
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#E1E7EC] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#46319B]"></div>
                </label>
              </div>

              {dueDatesEnabled && (
                <div className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                        Due Day (1–31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={defaultDueDay}
                        onChange={(e) => setDefaultDueDay(parseInt(e.target.value) || 1)}
                        className="w-full text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg p-2 font-semibold focus:ring-2 focus:ring-[#46319B]"
                      />
                    </div>

                    <div>
                      <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                        Grace Period (Days)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="60"
                        value={gracePeriodDays}
                        onChange={(e) => setGracePeriodDays(parseInt(e.target.value) || 0)}
                        className="w-full text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg p-2 font-semibold focus:ring-2 focus:ring-[#46319B]"
                      />
                    </div>

                    <div>
                      <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                        Pre-Due Reminder (Days)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="30"
                        value={preDueReminderDays}
                        onChange={(e) => setPreDueReminderDays(parseInt(e.target.value) || 0)}
                        className="w-full text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg p-2 font-semibold focus:ring-2 focus:ring-[#46319B]"
                      />
                    </div>
                  </div>

                  {/* Manual Assignment Utility */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 bg-[#F3F2F9] p-3 rounded-lg border border-[#46319B]/20 text-[18px] md:text-[16px] text-[#2A1B66]">
                    <div>
                      <p className="font-semibold">Assign Due Dates to Existing Charges</p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setShowSetDueDatesModal(true)}
                    >
                      📅 Set Due Dates...
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Step 6C: Late Fee Policy */}
        <Card className={`p-6 border border-[#E1E7EC] rounded-xl shadow-sm ${!dueDatesEnabled ? 'opacity-60 bg-[#F4F6F8]' : ''}`}>
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-[#FFF0EB] text-[#9A3412] shrink-0 text-xl">
              ⏰
            </div>
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#15151B]">Late Fee Policy</h2>
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                    Penalty assessed after grace period.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lateFeeEnabled}
                    disabled={!dueDatesEnabled}
                    onChange={(e) => setLateFeeEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#E1E7EC] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#C2410C]"></div>
                </label>
              </div>

              {lateFeeEnabled && (
                <div className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                        Late Fee Type
                      </label>
                      <select
                        value={lateFeeType}
                        onChange={(e) => setLateFeeType(e.target.value as 'FLAT' | 'PERCENT')}
                        className="w-full text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg p-2 font-semibold focus:ring-2 focus:ring-[#C2410C]"
                      >
                        <option value="FLAT">Flat Amount (ETB)</option>
                        <option value="PERCENT">Percentage (%)</option>
                      </select>
                    </div>

                    {lateFeeType === 'FLAT' ? (
                      <div>
                        <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                          Flat Amount (ETB)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={lateFeeAmount}
                          onChange={(e) => setLateFeeAmount(e.target.value)}
                          className="w-full text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg p-2 font-semibold focus:ring-2 focus:ring-[#C2410C]"
                        />
                      </div>
                    ) : (
                      <>
                        <div>
                          <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                            Late Fee Percentage (%)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            value={lateFeePercent}
                            onChange={(e) => setLateFeePercent(parseFloat(e.target.value) || 0)}
                            className="w-full text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg p-2 font-semibold focus:ring-2 focus:ring-[#C2410C]"
                          />
                        </div>
                        <div>
                          <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                            Maximum Cap (ETB)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="No cap"
                            value={lateFeeMaxAmount}
                            onChange={(e) => setLateFeeMaxAmount(e.target.value)}
                            className="w-full text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg p-2 focus:ring-2 focus:ring-[#C2410C]"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div>
                    <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                      Applicable Fee Categories
                    </label>
                    <input
                      type="text"
                      value={lateFeeCategories}
                      onChange={(e) => setLateFeeCategories(e.target.value)}
                      placeholder="e.g. TUITION,TRANSPORT"
                      className="w-full text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg p-2 focus:ring-2 focus:ring-[#C2410C]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Step 6C: Early-Payment Discount Policy */}
        <Card className={`p-6 border border-[#E1E7EC] rounded-xl shadow-sm ${!dueDatesEnabled ? 'opacity-60 bg-[#F4F6F8]' : ''}`}>
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-[#F3F2F9] text-[#46319B] shrink-0 text-xl">
              🎁
            </div>
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#15151B]">Early-Payment Discount Policy</h2>
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                    Discount for full payment before due date.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={earlyDiscountEnabled}
                    disabled={!dueDatesEnabled}
                    onChange={(e) => setEarlyDiscountEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#E1E7EC] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#46319B]"></div>
                </label>
              </div>

              {earlyDiscountEnabled && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                      Early Discount Percentage (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={earlyDiscountPercent}
                      onChange={(e) => setEarlyDiscountPercent(parseFloat(e.target.value) || 0)}
                      className="w-full text-[22px] md:text-[20px] bg-white border border-[#E1E7EC] rounded-lg p-2 font-bold focus:ring-2 focus:ring-[#46319B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                      Cutoff (Days Before Due Date)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={earlyDiscountDaysBeforeDue}
                      onChange={(e) => setEarlyDiscountDaysBeforeDue(parseInt(e.target.value) || 1)}
                      className="w-full text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded-lg p-2 font-semibold focus:ring-2 focus:ring-[#46319B]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Platform Fee Policy (Read-Only School Admin View) */}
        <Card className="p-6 border border-[#E1E7EC] rounded-xl shadow-sm bg-[#F4F6F8]">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-[#F3F2F9] text-[#46319B] shrink-0 text-xl">
              💳
            </div>
            <div className="flex-1 space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-lg font-semibold text-[#15151B]">Platform Transaction Fee Policy</h2>
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                    The approved rate applies to digital payments only. Existing receipts stay unchanged.
                  </p>
                </div>
                {feeSettingsData?.feeMode && (
                  <span className={`px-3 py-1 text-[18px] md:text-[16px] font-bold rounded-full ${
                    feeSettingsData.feeMode === 'ADDED_TO_PARENT'
                      ? 'bg-[#F3F2F9] text-[#46319B]'
                      : feeSettingsData.feeMode === 'DEDUCTED_FROM_SCHOOL'
                      ? 'bg-[#FFF0EB] text-[#9A3412]'
                      : 'bg-white text-[#15151B]'
                  }`}>
                    {feeSettingsData.feeMode === 'ADDED_TO_PARENT'
                      ? 'Parent Pays Fee'
                      : feeSettingsData.feeMode === 'DEDUCTED_FROM_SCHOOL'
                      ? 'School Absorbs Fee'
                      : 'No Fee'}
                  </span>
                )}
              </div>

              {feeSettingsData?.payerChoiceAllowed && feeSettingsData.policyVersion != null && (
                <Button type="button" variant="secondary" disabled={payerMutation.isPending} onClick={()=>{
                  const mode = feeSettingsData.feeMode === 'ADDED_TO_PARENT' ? 'DEDUCTED_FROM_SCHOOL' : 'ADDED_TO_PARENT';
                  if (feeSettingsData.policyVersion == null) return;
                  if (window.confirm(mode === 'ADDED_TO_PARENT' ? 'Add this fee to new family payments?' : 'Have the school cover this fee on new payments?'))
                    payerMutation.mutate({mode, version:feeSettingsData.policyVersion});
                }}>{feeSettingsData.feeMode === 'ADDED_TO_PARENT' ? 'Have school absorb fee' : 'Pass fee to families'}</Button>
              )}
              {feeSettingsError ? <p role="alert">Fee policy unavailable. Refresh to retry.</p> : isFeeSettingsLoading ? (
                <Skeleton variant="line" height="h-6" />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-white rounded-lg border border-gray-200 text-[18px] md:text-[16px]">
                  <div>
                    <span className="text-[#4B4B53] block text-[18px] md:text-[16px] uppercase font-bold">Fee Rate</span>
                    <span className="font-semibold text-gray-900">
                      {feeSettingsData?.feePercent || 0}% + ETB {feeSettingsData?.feeFlat || '0.00'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#4B4B53] block text-[18px] md:text-[16px] uppercase font-bold">Min / Max Cap</span>
                    <span className="font-semibold text-gray-900">
                      {feeSettingsData?.minFee ? `Min: ETB ${feeSettingsData.minFee}` : 'No min'} ·{' '}
                      {feeSettingsData?.maxFee != null ? `Max: ETB ${feeSettingsData.maxFee}` : 'No cap'}
                    </span>
                  </div>
                  <div className="flex items-center justify-end">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={exportStatementLoading}
                      onClick={async () => {
                        setExportStatementLoading(true);
                        try {
                          const now = new Date();
                          const resp = await exportFeeStatement(now.getMonth() + 1, now.getFullYear());
                          const url = window.URL.createObjectURL(new Blob([resp.data]));
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `Fee_Statement_${now.getMonth() + 1}_${now.getFullYear()}.xlsx`;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          showSuccess('Fee statement downloaded successfully');
                        } catch (err) {
                          showError(getErrorMessage(err));
                        } finally {
                          setExportStatementLoading(false);
                        }
                      }}
                    >
                      📊 Download Statement
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>
      </form>

      {/* Confirmation Modal */}
      <Modal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        title="Confirm Policy Changes"
        size="md"
      >
        <div className="space-y-4 py-2">
          <div className="flex items-start gap-3 bg-[#FFF0EB] p-3.5 rounded-lg border border-[#C2410C]/30 text-[#9A3412]">
            <span className="text-xl shrink-0">⚠️</span>
            <div className="text-[18px] md:text-[16px] leading-relaxed space-y-1">
              <p className="font-semibold text-[#9A3412]">Reminder: Changes are not retroactive</p>
              <p>
                Applies to new monthly charges generated moving forward.
              </p>
            </div>
          </div>

          <div className="text-[18px] md:text-[16px] text-[#4B4B53] space-y-2">
            <p className="font-medium text-gray-800">Summary of settings to save:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Partial payments: <strong>{allowPartial ? `Enabled (Min: ETB ${minPartial || '0.00'})` : 'Disabled'}</strong></li>
              <li>Sibling discounts: <strong className="text-[22px] md:text-[20px] font-bold">{siblingEnabled ? `Enabled (2nd: ${sibling2nd}%, 3rd+: ${sibling3rd}%)` : 'Disabled'}</strong></li>
              <li>Discount stacking: <strong>{allowStacking ? 'Enabled' : 'Disabled'}</strong></li>
              <li>Due dates: <strong>{dueDatesEnabled ? `Enabled (Day ${defaultDueDay}, Grace: ${gracePeriodDays}d)` : 'Disabled'}</strong></li>
              <li>Late fees: <strong>{lateFeeEnabled ? `Enabled (${lateFeeType === 'FLAT' ? `ETB ${lateFeeAmount}` : `${lateFeePercent}%`})` : 'Disabled'}</strong></li>
              <li>Early discount: <strong className="text-[22px] md:text-[20px] font-bold">{earlyDiscountEnabled ? `Enabled (${earlyDiscountPercent}%, ${earlyDiscountDaysBeforeDue}d before due)` : 'Disabled'}</strong></li>
            </ul>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
            <Button variant="secondary" onClick={() => setShowConfirmModal(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={confirmSave}
              disabled={saveMutation.isPending}
              className="bg-[#46319B] hover:bg-[#382580] text-white"
            >
              {saveMutation.isPending ? 'Saving...' : 'Confirm & Save'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Recalculate Charges Modal */}
      {showRecalculateModal && (
        <RecalculateChargesModal
          isOpen={showRecalculateModal}
          onClose={() => setShowRecalculateModal(false)}
        />
      )}

      {/* Set Due Dates Modal */}
      {showSetDueDatesModal && (
        <SetDueDatesModal
          isOpen={showSetDueDatesModal}
          onClose={() => setShowSetDueDatesModal(false)}
          defaultDueDay={defaultDueDay}
        />
      )}
    </div>
  );
};
