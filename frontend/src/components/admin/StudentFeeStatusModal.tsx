import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getStudentFeeStatus, type StudentFeeStatusResponse, type FeeStatusItem } from '../../api/students';
import { downloadReceipt } from '../../api/payments';
import {
  getStudentDiscounts,
  addStudentDiscount,
  endStudentDiscount,
  updateSiblingExclusion,
  waiveLateFee,
  type StudentDiscountResponse,
  type StudentDiscountRequest,
} from '../../api/payment-settings';
import type { PaymentResponse } from '../../types';
import { Modal, Button, Badge, Skeleton, EmptyState, PaymentMethodBadge } from '../common';
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';

interface StudentFeeStatusModalProps {
  studentId: number | null;
  onClose: () => void;
  onQuickPay: (studentId: number, feeTypeId: number) => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const StudentFeeStatusModal = ({
  studentId,
  onClose,
  onQuickPay,
}: StudentFeeStatusModalProps) => {
  const queryClient = useQueryClient();
  const [downloadingPaymentId, setDownloadingPaymentId] = useState<number | null>(null);

  // Add discount form state
  const [showAddDiscount, setShowAddDiscount] = useState(false);
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [discountValue, setDiscountValue] = useState<string>('');
  const [reasonCode, setReasonCode] = useState<'SCHOLARSHIP' | 'STAFF_CHILD' | 'HARDSHIP' | 'OTHER'>('SCHOLARSHIP');
  const [discountNote, setDiscountNote] = useState('');
  const [startMonth, setStartMonth] = useState<number>(1);
  const [startYear, setStartYear] = useState<number>(new Date().getFullYear());
  const [endMonth, setEndMonth] = useState<string>('');
  const [endYear, setEndYear] = useState<string>('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['student-fee-status', studentId],
    queryFn: () => getStudentFeeStatus(studentId!),
    enabled: studentId !== null,
  });

  const { data: discountsData, isLoading: isDiscountsLoading } = useQuery({
    queryKey: ['student-discounts', studentId],
    queryFn: () => getStudentDiscounts(studentId!),
    enabled: studentId !== null,
  });

  const { data: paymentSettingsData } = useQuery({
    queryKey: ['admin', 'payment-settings'],
    queryFn: async () => {
      const res = await (await import('../../api/payment-settings')).getPaymentSettings();
      return res.data?.data;
    },
  });

  const staffDefaultPct = paymentSettingsData?.staffChildDefaultPercent ?? 0;

  const siblingExclusionMutation = useMutation({
    mutationFn: ({ exclude }: { exclude: boolean }) =>
      updateSiblingExclusion(studentId!, exclude),
    onSuccess: () => {
      showSuccess('Sibling discount exclusion updated');
      queryClient.invalidateQueries({ queryKey: ['student-fee-status', studentId] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (err) => {
      showError(getErrorMessage(err));
    },
  });

  const addDiscountMutation = useMutation({
    mutationFn: (req: StudentDiscountRequest) => addStudentDiscount(studentId!, req),
    onSuccess: () => {
      showSuccess('Discount added successfully');
      setShowAddDiscount(false);
      setDiscountValue('');
      setDiscountNote('');
      queryClient.invalidateQueries({ queryKey: ['student-discounts', studentId] });
      queryClient.invalidateQueries({ queryKey: ['student-fee-status', studentId] });
    },
    onError: (err) => {
      showError(getErrorMessage(err));
    },
  });

  const endDiscountMutation = useMutation({
    mutationFn: (discountId: number) => endStudentDiscount(studentId!, discountId),
    onSuccess: () => {
      showSuccess('Discount ended');
      queryClient.invalidateQueries({ queryKey: ['student-discounts', studentId] });
      queryClient.invalidateQueries({ queryKey: ['student-fee-status', studentId] });
    },
    onError: (err) => {
      showError(getErrorMessage(err));
    },
  });

  // Late fee waiver state and mutation
  const [waivingChargeId, setWaivingChargeId] = useState<number | null>(null);
  const [waiverReason, setWaiverReason] = useState('');

  const waiveLateFeeMutation = useMutation({
    mutationFn: ({ chargeId, reason }: { chargeId: number; reason: string }) =>
      waiveLateFee(chargeId, reason),
    onSuccess: () => {
      showSuccess('Late fee waived successfully');
      setWaivingChargeId(null);
      setWaiverReason('');
      queryClient.invalidateQueries({ queryKey: ['student-fee-status', studentId] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (err) => {
      showError(getErrorMessage(err));
    },
  });

  if (studentId === null) return null;

  const statusData: StudentFeeStatusResponse | undefined = data?.data;
  const rawDiscounts = (discountsData?.data as any)?.data || discountsData?.data || [];
  const activeDiscounts: StudentDiscountResponse[] = Array.isArray(rawDiscounts)
    ? rawDiscounts.filter((d: StudentDiscountResponse) => d.active)
    : [];

  const handleDownload = async (paymentId: number) => {
    setDownloadingPaymentId(paymentId);
    try {
      await downloadReceipt(paymentId);
    } catch (err) {
      console.error('Failed to download receipt:', err);
    } finally {
      setDownloadingPaymentId(null);
    }
  };

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const formatHistoryMonth = (m: number | null | undefined, y: number | null | undefined) => {
    if (!m) return '-';
    const name = MONTH_NAMES[m - 1] || `Month ${m}`;
    return `${name.slice(0, 3)} ${y || ''}`;
  };

  // Calculations for 4-Stat Cards
  const totalBase = (statusData?.currentMonthFees || []).reduce(
    (sum, f) => sum + (f.baseAmount !== undefined ? f.baseAmount : f.amount),
    0
  );
  const totalDiscount = (statusData?.currentMonthFees || []).reduce(
    (sum, f) => sum + (f.discountAmount || 0),
    0
  );
  const totalDue = statusData?.totalOwedThisMonth ?? 0;
  const totalPaid = statusData?.totalPaidThisMonth ?? 0;
  const outstanding = Math.max(0, totalDue - totalPaid);

  const handleCreateDiscountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(discountValue);
    if (isNaN(val) || val <= 0) {
      showError('Please enter a valid positive discount value');
      return;
    }
    if (discountType === 'PERCENT' && val > 100) {
      showError('Percentage discount cannot exceed 100%');
      return;
    }

    addDiscountMutation.mutate({
      discountType,
      value: val,
      reasonCode,
      note: discountNote.trim() || undefined,
      startMonth,
      startYear,
      endMonth: endMonth ? parseInt(endMonth, 10) : undefined,
      endYear: endYear ? parseInt(endYear, 10) : undefined,
    });
  };

  return (
    <Modal
      isOpen={studentId !== null}
      onClose={onClose}
      title={statusData?.studentName || 'Student Fee Status'}
      size="lg"
    >
      <div className="space-y-5">
        {/* Student Subheader */}
        {statusData && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
            <div className="text-[18px] md:text-[16px] text-[#4B4B53]">
              Parent: <span className="text-gray-800 font-medium">{statusData.parentName}</span> ·{' '}
              <span className="font-mono text-[#4B4B53]">{statusData.parentPhone}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {statusData.grade && (
                <Badge variant="info">{statusData.grade}</Badge>
              )}
              {statusData.hasBus && (
                <Badge variant="success">Bus</Badge>
              )}
            </div>
          </div>
        )}

        {/* Content Body */}
        {isLoading ? (
          <div className="space-y-4 py-4">
            <Skeleton variant="line" height="h-10" />
            <Skeleton variant="line" height="h-20" />
            <Skeleton variant="line" height="h-20" />
          </div>
        ) : error || !statusData ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-[18px] md:text-[16px] text-[#9A3412] font-medium">
              Could not load fee status. Please try again.
            </p>
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <>
            {/* Fully Paid Banner */}
            {statusData.fullyPaidThisMonth && (
              <div className="p-3 bg-[#F3F2F9] border border-[#46319B]/20 rounded-xl text-[#2A1B66] text-[18px] md:text-[16px] font-semibold flex items-center gap-2">
                <span className="w-6 h-6 bg-[#46319B] text-white rounded-full flex items-center justify-center text-[18px] md:text-[16px]">
                  ✓
                </span>
                <span>
                  All fees paid for {statusData.currentMonthName} {statusData.currentYear}
                </span>
              </div>
            )}

            {/* 4-Stat Cards Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 bg-[#F4F6F8] border border-[#E1E7EC] rounded-xl">
                <p className="text-[18px] md:text-[16px] font-bold uppercase tracking-wider text-[#4B4B53]">Due</p>
                <p className="text-lg font-extrabold text-[#15151B] mt-0.5">
                  ETB {formatCurrency(totalDue)}
                </p>
                {totalBase > totalDue && (
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] line-through">
                    ETB {formatCurrency(totalBase)}
                  </p>
                )}
              </div>

              <div className="p-3 bg-[#F3F2F9] border border-[#46319B]/20 rounded-xl">
                <p className="text-[18px] md:text-[16px] font-bold uppercase tracking-wider text-[#46319B]">Discount</p>
                <p className="text-[22px] md:text-[20px] font-bold text-[#46319B] mt-0.5">
                  ETB {formatCurrency(totalDiscount)}
                </p>
                <p className="text-[18px] md:text-[16px] text-[#2A1B66]">
                  {totalDiscount > 0 ? 'Applied' : 'None'}
                </p>
              </div>

              <div className="p-3 bg-[#F3F2F9] border border-[#46319B]/20 rounded-xl">
                <p className="text-[18px] md:text-[16px] font-bold uppercase tracking-wider text-[#46319B]">Paid</p>
                <p className="text-lg font-extrabold text-[#2A1B66] mt-0.5">
                  ETB {formatCurrency(totalPaid)}
                </p>
                <p className="text-[18px] md:text-[16px] text-[#46319B]">This Month</p>
              </div>

              <div className={`p-3 rounded-xl border ${
                outstanding > 0
                  ? 'bg-[#FFF0EB] border-[#C2410C]/30'
                  : 'bg-[#F3F2F9] border-[#46319B]/20'
              }`}>
                <p className={`text-[18px] md:text-[16px] font-bold uppercase tracking-wider ${
                  outstanding > 0 ? 'text-[#9A3412]' : 'text-[#46319B]'
                }`}>
                  Balance
                </p>
                <p className={`text-lg font-extrabold mt-0.5 ${
                  outstanding > 0 ? 'text-[#9A3412]' : 'text-[#2A1B66]'
                }`}>
                  ETB {formatCurrency(outstanding)}
                </p>
                <p className={`text-[18px] md:text-[16px] ${
                  outstanding > 0 ? 'text-[#9A3412]' : 'text-[#46319B]'
                }`}>
                  {outstanding > 0 ? 'Outstanding' : 'Settled'}
                </p>
              </div>
            </div>

            {/* Sibling Exclusion Setting */}
            <div className="p-3 bg-[#F4F6F8] rounded-xl border border-[#E1E7EC] flex items-center justify-between">
              <div>
                <p className="text-[18px] md:text-[16px] font-bold text-[#15151B]">Sibling Discount Rule</p>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                  Exclude from family sibling discount
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(statusData.excludeFromSiblingDiscount)}
                  onChange={(e) => siblingExclusionMutation.mutate({ exclude: e.target.checked })}
                  disabled={siblingExclusionMutation.isPending}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#E1E7EC] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#46319B]"></div>
              </label>
            </div>

            {/* Current Month Fee Status */}
            <div>
              <h3 className="text-[18px] md:text-[16px] font-bold text-gray-800 uppercase tracking-wider mb-2">
                {statusData.currentMonthName} {statusData.currentYear} Fees Breakdown
              </h3>

              <div className="bg-gray-50/80 rounded-xl border border-gray-200 divide-y divide-gray-200/80 overflow-hidden">
                {statusData.currentMonthFees.length === 0 ? (
                  <EmptyState
                    icon="✅"
                    title="All fees paid"
                    description="No outstanding fees applicable for this student."
                  />
                ) : (
                  statusData.currentMonthFees.map((fee: FeeStatusItem) => (
                    <div
                      key={fee.feeTypeId}
                      className="p-3.5 flex items-center justify-between hover:bg-white transition"
                    >
                      <div className="space-y-1">
                        <p className="text-[18px] md:text-[16px] font-semibold text-gray-900">{fee.feeTypeName}</p>
                        <div className="flex flex-wrap items-center gap-2 text-[18px] md:text-[16px] text-[#4B4B53]">
                          <span className="uppercase font-semibold tracking-wider">{fee.feeTypeCategory}</span>
                          {fee.dueDate && (
                            <span className="text-[#46319B] font-medium">
                              · Due: {fee.dueDate}
                            </span>
                          )}
                          {fee.discountAmount !== undefined && fee.discountAmount > 0 && (
                            <span className="text-[#46319B] text-[22px] md:text-[20px] font-bold">
                              · Discount: -ETB {formatCurrency(fee.discountAmount)}
                            </span>
                          )}
                          {fee.lateFeeAmount !== undefined && fee.lateFeeAmount > 0 && (
                            <span className="text-[#9A3412] font-medium inline-flex items-center gap-1">
                              · Late Fee: +ETB {formatCurrency(fee.lateFeeAmount)}
                              {fee.status !== 'PAID' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setWaivingChargeId(fee.feeTypeId);
                                    setWaiverReason('');
                                  }}
                                  className="text-[18px] md:text-[16px] text-[#46319B] hover:text-[#2A1B66] underline font-semibold cursor-pointer ml-1"
                                >
                                  Waive
                                </button>
                              )}
                            </span>
                          )}
                          {fee.amountPaid !== undefined && fee.amountPaid > 0 && fee.status !== 'PAID' && (
                            <span className="text-[#46319B] font-medium">
                              · Paid: ETB {formatCurrency(fee.amountPaid)}
                            </span>
                          )}
                        </div>

                        {waivingChargeId === fee.feeTypeId && (
                          <div className="p-2 bg-[#FFF0EB] border border-[#C2410C]/30 rounded-lg flex flex-wrap items-center gap-2 mt-2">
                            <input
                              type="text"
                              placeholder="Waiver reason..."
                              value={waiverReason}
                              onChange={(e) => setWaiverReason(e.target.value)}
                              className="flex-1 min-w-[180px] px-2.5 py-1.5 text-[18px] md:text-[16px] bg-white border border-[#E1E7EC] rounded focus:ring-1 focus:ring-[#46319B]"
                            />
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={!waiverReason.trim() || waiveLateFeeMutation.isPending}
                              onClick={() => {
                                waiveLateFeeMutation.mutate({
                                  chargeId: fee.feeTypeId,
                                  reason: waiverReason.trim(),
                                });
                              }}
                              className="text-[18px] md:text-[16px] bg-[#C2410C] hover:bg-[#9A2B00] text-white"
                            >
                              {waiveLateFeeMutation.isPending ? 'Waiving...' : 'Confirm'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setWaivingChargeId(null);
                                setWaiverReason('');
                              }}
                              className="text-[18px] md:text-[16px]"
                            >
                              Cancel
                            </Button>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <span className="text-[18px] md:text-[16px] font-bold text-gray-900 block">
                            ETB {formatCurrency(fee.balance !== undefined ? fee.balance : fee.amount)}
                          </span>
                          <span className="text-[18px] md:text-[16px] text-[#4B4B53]">
                            {fee.status === 'PARTIAL' ? 'Remaining' : 'Due'}
                          </span>
                        </div>

                        {fee.status === 'PAID' ? (
                          <div className="flex items-center gap-2">
                            <Badge variant="success">PAID</Badge>
                            {fee.paymentId && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDownload(fee.paymentId!)}
                                disabled={downloadingPaymentId === fee.paymentId}
                                loading={downloadingPaymentId === fee.paymentId}
                                className="text-[#46319B] hover:text-[#2A1B66]"
                              >
                                Receipt
                              </Button>
                            )}
                          </div>
                        ) : fee.status === 'PARTIAL' ? (
                          <div className="flex items-center gap-2">
                            <Badge variant="warning">PARTIAL</Badge>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => onQuickPay(studentId, fee.feeTypeId)}
                            >
                              Pay Part
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Badge variant="error">UNPAID</Badge>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => onQuickPay(studentId, fee.feeTypeId)}
                            >
                              Pay Now
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Student Discounts Section */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h3 className="text-[18px] md:text-[16px] font-bold text-gray-800 uppercase tracking-wider">
                    Student Discounts ({activeDiscounts.length})
                  </h3>
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                    Scholarships, staff child &amp; custom discounts
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowAddDiscount(!showAddDiscount)}
                >
                  {showAddDiscount ? 'Cancel' : '+ Add Discount'}
                </Button>
              </div>

              {/* Add Discount Form */}
              {showAddDiscount && (
                <form
                  onSubmit={handleCreateDiscountSubmit}
                  className="mb-3 p-3.5 bg-[#F3F2F9] border border-[#46319B]/20 rounded-xl space-y-3 text-[18px] md:text-[16px]"
                >
                  <p className="font-bold text-[#2A1B66]">Add New Discount</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="font-medium text-gray-700 block mb-1">Type</label>
                      <select
                        value={discountType}
                        onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FIXED')}
                        className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-[18px] md:text-[16px]"
                      >
                        <option value="PERCENT">Percentage (%)</option>
                        <option value="FIXED">Fixed Amount (ETB)</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-medium text-gray-700 block mb-1">
                        Value {discountType === 'PERCENT' ? '(%)' : '(ETB)'}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder={discountType === 'PERCENT' ? 'e.g. 25' : 'e.g. 500'}
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value)}
                        required
                        className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-[22px] md:text-[20px] font-bold"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-medium text-gray-700 block">Reason</label>
                        {reasonCode === 'STAFF_CHILD' && staffDefaultPct > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setDiscountType('PERCENT');
                              setDiscountValue(String(staffDefaultPct));
                            }}
                            className="text-[18px] md:text-[16px] text-[#46319B] hover:text-[#2A1B66] underline font-semibold"
                          >
                            Use {staffDefaultPct}%
                          </button>
                        )}
                      </div>
                      <select
                        value={reasonCode}
                        onChange={(e) => {
                          const val = e.target.value as any;
                          setReasonCode(val);
                          if (val === 'STAFF_CHILD' && staffDefaultPct > 0 && !discountValue) {
                            setDiscountType('PERCENT');
                            setDiscountValue(String(staffDefaultPct));
                          }
                        }}
                        className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-[18px] md:text-[16px]"
                      >
                        <option value="SCHOLARSHIP">Scholarship</option>
                        <option value="STAFF_CHILD">Staff Child</option>
                        <option value="HARDSHIP">Hardship</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="font-medium text-gray-700 block mb-1">Start Month</label>
                      <input
                        type="number"
                        min="1"
                        max="12"
                        value={startMonth}
                        onChange={(e) => setStartMonth(parseInt(e.target.value, 10))}
                        className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-[18px] md:text-[16px]"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-gray-700 block mb-1">Start Year</label>
                      <input
                        type="number"
                        min="2020"
                        value={startYear}
                        onChange={(e) => setStartYear(parseInt(e.target.value, 10))}
                        className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-[18px] md:text-[16px]"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-gray-700 block mb-1">End Month (Opt)</label>
                      <input
                        type="number"
                        min="1"
                        max="12"
                        placeholder="None"
                        value={endMonth}
                        onChange={(e) => setEndMonth(e.target.value)}
                        className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-[18px] md:text-[16px]"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-gray-700 block mb-1">End Year (Opt)</label>
                      <input
                        type="number"
                        min="2020"
                        placeholder="None"
                        value={endYear}
                        onChange={(e) => setEndYear(e.target.value)}
                        className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-[18px] md:text-[16px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-medium text-gray-700 block mb-1">Admin Note (Private)</label>
                    <input
                      type="text"
                      maxLength={200}
                      placeholder="Optional private note"
                      value={discountNote}
                      onChange={(e) => setDiscountNote(e.target.value)}
                      className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-[18px] md:text-[16px]"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <Button variant="ghost" size="sm" type="button" onClick={() => setShowAddDiscount(false)}>
                      Cancel
                    </Button>
                    <Button variant="primary" size="sm" type="submit" loading={addDiscountMutation.isPending}>
                      Save Discount
                    </Button>
                  </div>
                </form>
              )}

              {/* Discounts List */}
              <div className="border border-gray-200 rounded-xl divide-y divide-gray-100 bg-white overflow-hidden text-[18px] md:text-[16px]">
                {isDiscountsLoading ? (
                  <div className="p-3">
                    <Skeleton variant="line" height="h-8" />
                  </div>
                ) : activeDiscounts.length === 0 ? (
                  <div className="p-4 text-center text-[#4B4B53]">
                    No active discounts configured for this student.
                  </div>
                ) : (
                  activeDiscounts.map((d) => (
                    <div key={d.id} className="p-3 flex items-center justify-between hover:bg-gray-50/70 transition">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[22px] md:text-[20px] font-bold text-gray-900">
                            {d.discountType === 'PERCENT' ? `${d.value}% Off` : `ETB ${formatCurrency(d.value)} Off`}
                          </span>
                          <Badge variant="info">{d.reasonCode}</Badge>
                        </div>
                        <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                          Valid: {formatHistoryMonth(d.startMonth, d.startYear)}
                          {d.endMonth ? ` → ${formatHistoryMonth(d.endMonth, d.endYear)}` : ' onwards'}
                        </p>
                      </div>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          if (window.confirm('Are you sure you want to end this discount?')) {
                            endDiscountMutation.mutate(d.id);
                          }
                        }}
                        loading={endDiscountMutation.isPending}
                        className="text-[#9A3412] hover:text-[#C2410C]"
                      >
                        End
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Payment History */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-[18px] md:text-[16px] font-bold text-gray-800 uppercase tracking-wider">
                  Payment History (All Time)
                </h3>
                <span className="text-[18px] md:text-[16px] text-[#4B4B53] font-medium">
                  {statusData.totalPaymentsCount} payment(s) · ETB {formatCurrency(statusData.totalPaidAllTime)} total
                </span>
              </div>

              <div className="max-h-[180px] overflow-y-auto border border-gray-200 rounded-xl divide-y divide-gray-100 bg-white">
                {statusData.paymentHistory.length === 0 ? (
                  <EmptyState
                    icon="📋"
                    title="No payment history"
                    description="No previous payments recorded."
                  />
                ) : (
                  statusData.paymentHistory.slice(0, 12).map((p: PaymentResponse) => (
                    <div
                      key={p.id}
                      className="p-3 text-[18px] md:text-[16px] flex items-center justify-between hover:bg-gray-50/70 transition"
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-gray-900">
                          {formatHistoryMonth(p.month, p.year)} · {p.feeTypeName}
                        </p>
                        <PaymentMethodBadge method={p.paymentMethod} />
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-bold text-gray-900">
                          ETB {formatCurrency(p.amount)}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDownload(p.id)}
                          disabled={downloadingPaymentId === p.id}
                          loading={downloadingPaymentId === p.id}
                          className="text-[#46319B] hover:text-[#2A1B66]"
                        >
                          Receipt
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {/* Footer */}
        <div className="pt-3 border-t border-gray-100 flex justify-end">
          <Button variant="ghost" size="md" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default StudentFeeStatusModal;
