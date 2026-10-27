import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getPaymentSettings,
  updatePaymentSettings,
  getSchoolFeeSettings,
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

  const { data: feeSettingsData, isLoading: isFeeSettingsLoading } = useQuery({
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
        <div className="text-3xl text-red-500 mx-auto">⚠️</div>
        <p className="text-red-600 font-medium">Failed to load payment settings.</p>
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
          <p className="text-sm text-gray-500 mt-1">
            Configure partial payments, sibling discount rules, and discount stacking policy.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => setShowRecalculateModal(true)}
            className="flex items-center gap-2 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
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
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-amber-900">
        <span className="text-xl shrink-0">🛡️</span>
        <div className="text-xs space-y-1">
          <p className="font-semibold text-amber-950">Non-Retroactivity Policy</p>
          <p className="text-amber-800 leading-relaxed">
            Changes to these settings apply only to future charges generated after saving. Existing charges
            (paid or unpaid) will NOT change automatically. To update existing unpaid or partial charges,
            preview and apply using the <strong>Recalculate Charges</strong> action.
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveClick} className="space-y-6">
        {/* Partial Payments Section */}
        <Card className="p-6 border border-gray-200 rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 shrink-0 text-xl">
              💳
            </div>
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Partial Payments</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Allow parents and cash administrators to pay school fees in installments.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowPartial}
                    onChange={(e) => setAllowPartial(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {allowPartial && (
                <div className="pt-3 border-t border-gray-100 max-w-sm">
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Minimum Partial Amount (ETB) <span className="text-gray-400 font-normal">(Optional)</span>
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
                  <p className="text-[11px] text-gray-500 mt-1">
                    Payments below this minimum will be rejected by the payment gateway.
                  </p>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Sibling Discounts Section */}
        <Card className="p-6 border border-gray-200 rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-600 shrink-0 text-xl">
              👨‍👩‍👧‍👦
            </div>
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Sibling Discount Rules</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Automatically discount TUITION fees for active students sharing the same parent phone number.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={siblingEnabled}
                    onChange={(e) => setSiblingEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                </label>
              </div>

              {siblingEnabled && (
                <div className="pt-3 border-t border-gray-100 space-y-4">
                  {/* Plain language summary banner */}
                  <div className="bg-purple-50/70 border border-purple-200/80 rounded-lg p-3 text-xs text-purple-900 flex items-center gap-2">
                    <span className="font-semibold">Summary:</span>
                    <span>
                      2nd child: {sibling2nd}% off {siblingCategories || 'Tuition'}. 3rd child: {sibling3rd}%.
                      {sibling4thPlus ? ` 4th and later: ${sibling4thPlus}%.` : ` 4th and later: ${sibling3rd}%.`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        2nd Sibling Discount (%)
                      </label>
                      <div className="relative">
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={sibling2nd}
                          onChange={(e) => setSibling2nd(parseFloat(e.target.value) || 0)}
                          className="w-full pr-8"
                        />
                        <span className="absolute right-3 top-2.5 text-xs text-gray-400 font-medium">%</span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1">
                        Applied to 2nd child.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        3rd Sibling Discount (%)
                      </label>
                      <div className="relative">
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={sibling3rd}
                          onChange={(e) => setSibling3rd(parseFloat(e.target.value) || 0)}
                          className="w-full pr-8"
                        />
                        <span className="absolute right-3 top-2.5 text-xs text-gray-400 font-medium">%</span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1">
                        Applied to 3rd child.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        4th+ Sibling Discount (%)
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
                          className="w-full pr-8"
                        />
                        <span className="absolute right-3 top-2.5 text-xs text-gray-400 font-medium">%</span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1">
                        Leave blank to match 3rd child rate ({sibling3rd}%).
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Sibling Ordering Mode
                      </label>
                      <select
                        value={siblingOrdering}
                        onChange={(e) => setSiblingOrdering(e.target.value)}
                        className="w-full text-xs rounded-lg border-gray-300 shadow-sm focus:border-purple-500 focus:ring-purple-500 py-2 px-3 border"
                      >
                        <option value="OLDEST_FIRST">Oldest First (Default — First Enrolled Pays Full)</option>
                        <option value="YOUNGEST_FIRST">Youngest First (Newest Enrolled Pays Full)</option>
                        <option value="HIGHEST_GRADE_FIRST">Highest Grade First (Senior Child Pays Full)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Applicable Fee Categories
                      </label>
                      <Input
                        type="text"
                        value={siblingCategories}
                        onChange={(e) => setSiblingCategories(e.target.value)}
                        placeholder="TUITION"
                        className="w-full text-xs"
                      />
                      <p className="text-[11px] text-gray-500 mt-1">
                        Comma-separated categories (e.g. TUITION).
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Staff Child Benefits Card */}
        <Card className="p-6 border border-gray-200 rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 shrink-0 text-xl">
              🎓
            </div>
            <div className="flex-1 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Staff Child Benefit Policy</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Default discount percentage applied for children of school teachers and administrative staff.
                </p>
              </div>

              <div className="max-w-xs">
                <label className="block text-xs font-medium text-gray-700 mb-1">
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
                    className="w-full pr-8"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-gray-400 font-medium">%</span>
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                  Used as the one-click default when adding a Staff Child scholarship to any student.
                </p>
              </div>
            </div>
          </div>
        </Card>

        {/* Discount Stacking Section */}
        <Card className="p-6 border border-gray-200 rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 shrink-0 text-xl">
              🥞
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Allow Discount Stacking</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Combine sibling discounts and individual student scholarships.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowStacking}
                    onChange={(e) => setAllowStacking(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              <p className="text-xs text-gray-600 bg-gray-50 p-3 rounded-lg leading-relaxed">
                {allowStacking
                  ? 'Stacking is ON: A student eligible for both a sibling discount (e.g. 20%) and a scholarship discount (e.g. 15%) will receive both (35% total, capped at base amount).'
                  : 'Stacking is OFF (Default): Only the single largest eligible discount applies. If a student qualifies for 20% sibling and 15% scholarship, 20% is applied.'}
              </p>
            </div>
          </div>
        </Card>

        {/* Step 6C: Due Dates & Grace Period Policy */}
        <Card className="p-6 border border-gray-200 rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 shrink-0 text-xl">
              📅
            </div>
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Due Dates & Grace Period Policy</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Assign calendar payment deadlines to monthly charges and configure pre-due SMS reminders.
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
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {dueDatesEnabled && (
                <div className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Default Due Day of Month (1 - 31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={defaultDueDay}
                        onChange={(e) => setDefaultDueDay(parseInt(e.target.value) || 1)}
                        className="w-full text-xs bg-white border border-gray-300 rounded-lg p-2 font-semibold focus:ring-2 focus:ring-blue-500"
                      />
                      <span className="text-[10px] text-gray-400 mt-0.5 block">
                        Clamped automatically for shorter months (e.g. Feb 28/29).
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Grace Period (Days, 0 - 60)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="60"
                        value={gracePeriodDays}
                        onChange={(e) => setGracePeriodDays(parseInt(e.target.value) || 0)}
                        className="w-full text-xs bg-white border border-gray-300 rounded-lg p-2 font-semibold focus:ring-2 focus:ring-blue-500"
                      />
                      <span className="text-[10px] text-gray-400 mt-0.5 block">
                        Days after due date before late fees apply.
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Pre-Due Reminder (Days Before)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="30"
                        value={preDueReminderDays}
                        onChange={(e) => setPreDueReminderDays(parseInt(e.target.value) || 0)}
                        className="w-full text-xs bg-white border border-gray-300 rounded-lg p-2 font-semibold focus:ring-2 focus:ring-blue-500"
                      />
                      <span className="text-[10px] text-gray-400 mt-0.5 block">
                        SMS reminder sent at 07:30 (0 = disabled).
                      </span>
                    </div>
                  </div>

                  {/* Manual Assignment Utility */}
                  <div className="pt-2 flex items-center justify-between bg-blue-50/60 p-3 rounded-lg border border-blue-100 text-xs text-blue-900">
                    <div>
                      <p className="font-semibold">Assign Due Dates to Existing Charges</p>
                      <p className="text-[11px] text-blue-700 mt-0.5">
                        Set due dates on charges for this month that currently have no deadline.
                      </p>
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
        <Card className={`p-6 border border-gray-200 rounded-xl shadow-sm ${!dueDatesEnabled ? 'opacity-60 bg-gray-50/50' : ''}`}>
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600 shrink-0 text-xl">
              ⏰
            </div>
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Late Fee Policy</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Automated one-time penalty assessed after the grace period passes (daily 04:00 job).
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
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              {lateFeeEnabled && (
                <div className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Late Fee Type
                      </label>
                      <select
                        value={lateFeeType}
                        onChange={(e) => setLateFeeType(e.target.value as 'FLAT' | 'PERCENT')}
                        className="w-full text-xs bg-white border border-gray-300 rounded-lg p-2 font-semibold focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="FLAT">Flat Amount (ETB)</option>
                        <option value="PERCENT">Percentage (%)</option>
                      </select>
                    </div>

                    {lateFeeType === 'FLAT' ? (
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Flat Amount (ETB)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={lateFeeAmount}
                          onChange={(e) => setLateFeeAmount(e.target.value)}
                          className="w-full text-xs bg-white border border-gray-300 rounded-lg p-2 font-semibold focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                    ) : (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            Late Fee Percentage (%)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            value={lateFeePercent}
                            onChange={(e) => setLateFeePercent(parseFloat(e.target.value) || 0)}
                            className="w-full text-xs bg-white border border-gray-300 rounded-lg p-2 font-semibold focus:ring-2 focus:ring-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            Maximum Cap (ETB, Optional)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="No cap"
                            value={lateFeeMaxAmount}
                            onChange={(e) => setLateFeeMaxAmount(e.target.value)}
                            className="w-full text-xs bg-white border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-amber-500"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Applicable Fee Categories
                    </label>
                    <input
                      type="text"
                      value={lateFeeCategories}
                      onChange={(e) => setLateFeeCategories(e.target.value)}
                      placeholder="e.g. TUITION,TRANSPORT"
                      className="w-full text-xs bg-white border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-amber-500"
                    />
                    <span className="text-[10px] text-gray-400 mt-0.5 block">
                      Comma-separated list of fee type categories subject to late fees (default: TUITION).
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Step 6C: Early-Payment Discount Policy */}
        <Card className={`p-6 border border-gray-200 rounded-xl shadow-sm ${!dueDatesEnabled ? 'opacity-60 bg-gray-50/50' : ''}`}>
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-teal-50 text-teal-600 shrink-0 text-xl">
              🎁
            </div>
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Early-Payment Discount Policy</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Incentivize on-time settlements with an automated percentage discount for full balance clearance.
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
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600"></div>
                </label>
              </div>

              {earlyDiscountEnabled && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Early Discount Percentage (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={earlyDiscountPercent}
                      onChange={(e) => setEarlyDiscountPercent(parseFloat(e.target.value) || 0)}
                      className="w-full text-xs bg-white border border-gray-300 rounded-lg p-2 font-semibold focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Cutoff (Days Before Due Date)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={earlyDiscountDaysBeforeDue}
                      onChange={(e) => setEarlyDiscountDaysBeforeDue(parseInt(e.target.value) || 1)}
                      className="w-full text-xs bg-white border border-gray-300 rounded-lg p-2 font-semibold focus:ring-2 focus:ring-teal-500"
                    />
                    <span className="text-[10px] text-gray-400 mt-0.5 block">
                      Must pay at least this many days prior to due date (applies only to full payments).
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Platform Fee Policy (Read-Only School Admin View) */}
        <Card className="p-6 border border-gray-200 rounded-xl shadow-sm bg-gray-50/40">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-600 shrink-0 text-xl">
              💳
            </div>
            <div className="flex-1 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Platform Transaction Fee Policy</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Configured by SchoolPay Super Admin. Applies strictly to digital payments (Telebirr, CBE Birr).
                  </p>
                </div>
                {feeSettingsData?.platformFeeMode && (
                  <span className={`px-2.5 py-1 text-xs font-bold rounded-full ${
                    feeSettingsData.platformFeeMode === 'ADDED_TO_PARENT'
                      ? 'bg-blue-100 text-blue-800'
                      : feeSettingsData.platformFeeMode === 'DEDUCTED_FROM_SCHOOL'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-gray-100 text-gray-700'
                  }`}>
                    {feeSettingsData.platformFeeMode === 'ADDED_TO_PARENT'
                      ? 'Parent Pays Fee'
                      : feeSettingsData.platformFeeMode === 'DEDUCTED_FROM_SCHOOL'
                      ? 'School Absorbs Fee'
                      : 'No Fee'}
                  </span>
                )}
              </div>

              {isFeeSettingsLoading ? (
                <Skeleton variant="line" height="h-6" />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-white rounded-lg border border-gray-200 text-xs">
                  <div>
                    <span className="text-gray-400 block text-[10px] uppercase font-bold">Fee Rate</span>
                    <span className="font-semibold text-gray-900">
                      {feeSettingsData?.feePercent || 0}% + ETB {feeSettingsData?.feeFlatAmount || '0.00'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400 block text-[10px] uppercase font-bold">Min / Max Cap</span>
                    <span className="font-semibold text-gray-900">
                      {feeSettingsData?.feeMinAmount ? `Min: ETB ${feeSettingsData.feeMinAmount}` : 'No min'} ·{' '}
                      {feeSettingsData?.feeMaxAmount ? `Max: ETB ${feeSettingsData.feeMaxAmount}` : 'No cap'}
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
          <div className="flex items-start gap-3 bg-amber-50 p-3.5 rounded-lg border border-amber-200 text-amber-900">
            <span className="text-xl shrink-0">⚠️</span>
            <div className="text-xs leading-relaxed space-y-1">
              <p className="font-semibold text-amber-950">Reminder: Changes are not retroactive</p>
              <p>
                These settings will apply to new monthly charges generated moving forward.
                Existing charges are untouched.
              </p>
            </div>
          </div>

          <div className="text-xs text-gray-600 space-y-2">
            <p className="font-medium text-gray-800">Summary of settings to save:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Partial payments: <strong>{allowPartial ? `Enabled (Min: ETB ${minPartial || '0.00'})` : 'Disabled'}</strong></li>
              <li>Sibling discounts: <strong>{siblingEnabled ? `Enabled (2nd: ${sibling2nd}%, 3rd+: ${sibling3rd}%)` : 'Disabled'}</strong></li>
              <li>Discount stacking: <strong>{allowStacking ? 'Enabled' : 'Disabled (Single largest applies)'}</strong></li>
              <li>Due dates: <strong>{dueDatesEnabled ? `Enabled (Day ${defaultDueDay}, Grace: ${gracePeriodDays}d)` : 'Disabled'}</strong></li>
              <li>Late fees: <strong>{lateFeeEnabled ? `Enabled (${lateFeeType === 'FLAT' ? `ETB ${lateFeeAmount}` : `${lateFeePercent}%`})` : 'Disabled'}</strong></li>
              <li>Early discount: <strong>{earlyDiscountEnabled ? `Enabled (${earlyDiscountPercent}%, ${earlyDiscountDaysBeforeDue}d before due)` : 'Disabled'}</strong></li>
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
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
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
