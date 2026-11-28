import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getParentDashboard, getParentStudentFeeStatus } from '../../api/parent';
import { initiatePayment, sandboxConfirm, sandboxConfirmCbe, checkPaymentStatus } from '../../api/payments-parent';
import { getClientConfig, DEFAULT_CLIENT_CONFIG, type ClientConfigResponse } from '../../api/config';
import type { FeeStatusItem } from '../../types';
import { Card, Button, Badge, Modal, Skeleton } from '../../components/common';
import { useLanguage } from '../../i18n/LanguageContext';
import { formatBillingPeriod } from '../../utils/calendar';
import { showError, getErrorMessage } from '../../utils/toast';

export const ParentPayPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { t, language } = useLanguage();

  const paramStudentId = searchParams.get('studentId') ? Number(searchParams.get('studentId')) : null;
  const paramFeeTypeId = searchParams.get('feeTypeId') ? Number(searchParams.get('feeTypeId')) : null;

  // Query parent dashboard to know linked students
  const { data: dashboardResponse, isLoading: isDashboardLoading } = useQuery({
    queryKey: ['parent-dashboard'],
    queryFn: getParentDashboard,
  });

  const students = dashboardResponse?.data?.students || [];

  // Selected student state
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(paramStudentId);

  useEffect(() => {
    if (!selectedStudentId && students.length > 0) {
      if (paramStudentId && students.some((s) => s.studentId === paramStudentId)) {
        setSelectedStudentId(paramStudentId);
      } else {
        setSelectedStudentId(students[0].studentId);
      }
    }
  }, [students, paramStudentId, selectedStudentId]);

  // Query selected student's fee status
  const { data: feeStatusResponse, isLoading: isFeeStatusLoading } = useQuery({
    queryKey: ['parent-student-fee-status', selectedStudentId],
    queryFn: () => getParentStudentFeeStatus(selectedStudentId!),
    enabled: selectedStudentId !== null,
  });

  const feeStatus = feeStatusResponse?.data;
  const unpaidFees = (feeStatus?.currentMonthFees || []).filter((f: FeeStatusItem) => f.status !== 'PAID');

  // Selected fee type state
  const [selectedFeeTypeId, setSelectedFeeTypeId] = useState<number | null>(paramFeeTypeId);

  useEffect(() => {
    if (!unpaidFees.length) return;
    if (paramFeeTypeId && unpaidFees.some((f) => f.feeTypeId === paramFeeTypeId)) {
      setSelectedFeeTypeId(paramFeeTypeId);
    } else if (!selectedFeeTypeId || !unpaidFees.some((f) => f.feeTypeId === selectedFeeTypeId)) {
      setSelectedFeeTypeId(unpaidFees[0].feeTypeId);
    }
  }, [unpaidFees, paramFeeTypeId, selectedFeeTypeId]);

  // Payment method state
  const [paymentMethod, setPaymentMethod] = useState<'TELEBIRR' | 'CBE'>('TELEBIRR');

  // Query live client config (rail toggles & maintenance banner) with safe fallback defaults
  const { data: clientConfigResponse } = useQuery({
    queryKey: ['client-config'],
    queryFn: getClientConfig,
    staleTime: 60_000,
    retry: 1,
  });

  const clientConfig: ClientConfigResponse = {
    ...DEFAULT_CLIENT_CONFIG,
    ...(clientConfigResponse?.data ?? {}),
  };

  const isSelectedRailEnabled =
    paymentMethod === 'TELEBIRR' ? clientConfig.telebirrEnabled : clientConfig.cbeEnabled;

  useEffect(() => {
    if (paymentMethod === 'TELEBIRR' && !clientConfig.telebirrEnabled && clientConfig.cbeEnabled) {
      setPaymentMethod('CBE');
    } else if (paymentMethod === 'CBE' && !clientConfig.cbeEnabled && clientConfig.telebirrEnabled) {
      setPaymentMethod('TELEBIRR');
    }
  }, [paymentMethod, clientConfig.telebirrEnabled, clientConfig.cbeEnabled]);

  // Network online/offline state
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sandbox modal and polling states
  const [sandboxModalOpen, setSandboxModalOpen] = useState(false);
  const [activeTxRef, setActiveTxRef] = useState<string | null>(null);
  const [activeAmount, setActiveAmount] = useState<number>(0);
  const [isConfirmingSandbox, setIsConfirmingSandbox] = useState(false);
  const [pollingStatusText, setPollingStatusText] = useState('');

  // Partial payment state
  const [payPartMode, setPayPartMode] = useState(false);
  const [customAmount, setCustomAmount] = useState<string>('');

  const pollingIntervalRef = useRef<number | null>(null);
  const pollingTimeoutRef = useRef<number | null>(null);

  const selectedFee = unpaidFees.find((f) => f.feeTypeId === selectedFeeTypeId);
  const selectedStudent = students.find((s) => s.studentId === selectedStudentId);

  const remainingBalance = selectedFee
    ? (selectedFee.balance !== undefined
        ? selectedFee.balance
        : (selectedFee.amountDue !== undefined
            ? Math.max(0, selectedFee.amountDue - (selectedFee.amountPaid || 0))
            : selectedFee.amount))
    : 0;

  const allowPartial = Boolean(feeStatus?.allowPartialPayments);
  const minPartial = feeStatus?.minPartialAmount || 1;

  const effectiveAmountToPay = payPartMode && customAmount
    ? Number(customAmount) || 0
    : remainingBalance;

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const initiateMutation = useMutation({
    mutationFn: initiatePayment,
    onSuccess: (resp) => {
      const data = resp.data;
      if (data.sandboxMode) {
        setActiveTxRef(data.txRef);
        setActiveAmount(data.grossAmount != null ? data.grossAmount : data.amount);
        setSandboxModalOpen(true);
      } else {
        // Real payment redirection
        window.location.href = data.checkoutUrl;
      }
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const handlePay = () => {
    if (!selectedStudentId || !selectedFeeTypeId || !feeStatus || !selectedFee) {
      showError('Please select a student and an unpaid fee to proceed.');
      return;
    }

    if (!isSelectedRailEnabled) {
      showError(
        language === 'am'
          ? 'የተመረጠው የክፍያ ዘዴ ለጊዜው አይገኝም።'
          : 'The selected payment method is temporarily unavailable.'
      );
      return;
    }

    if (payPartMode) {
      const parsed = parseFloat(customAmount);
      if (isNaN(parsed) || parsed < minPartial) {
        showError(`${t('minPartialAmountError')} (min ETB ${formatCurrency(minPartial)})`);
        return;
      }
      if (parsed > remainingBalance) {
        showError(`${t('maxPartialAmountError')} (max ETB ${formatCurrency(remainingBalance)})`);
        return;
      }
    }

    initiateMutation.mutate({
      studentId: selectedStudentId,
      feeTypeId: selectedFeeTypeId,
      month: feeStatus.currentMonth,
      year: feeStatus.currentYear,
      paymentMethod: paymentMethod,
      amount: payPartMode && customAmount ? parseFloat(customAmount) : undefined,
    });
  };

  const stopPolling = () => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
    if (pollingTimeoutRef.current) {
      clearTimeout(pollingTimeoutRef.current);
      pollingTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, []);

  const handleConfirmSandbox = async () => {
    if (!activeTxRef) return;
    setIsConfirmingSandbox(true);
    const providerName = paymentMethod === 'TELEBIRR' ? 'Telebirr' : 'CBE Birr';
    setPollingStatusText(`Sending confirmation to ${providerName}...`);

    try {
      if (paymentMethod === 'TELEBIRR') {
        await sandboxConfirm(activeTxRef);
      } else {
        await sandboxConfirmCbe(activeTxRef);
      }
      setPollingStatusText('Payment confirmed! Verifying transaction status...');

      let attempts = 0;
      const maxAttempts = 15; // 30 seconds max (15 * 2s)

      pollingIntervalRef.current = window.setInterval(async () => {
        attempts++;
        try {
          const statusResp = await checkPaymentStatus(activeTxRef);
          const payment = statusResp.data;

          if (payment.status === 'PAID') {
            stopPolling();
            setIsConfirmingSandbox(false);
            setSandboxModalOpen(false);
            queryClient.invalidateQueries({ queryKey: ['parent-dashboard'] });
            queryClient.invalidateQueries({ queryKey: ['parent-student-fee-status'] });
            queryClient.invalidateQueries({ queryKey: ['parent-payments'] });

            navigate(
              `/parent/payment/result?status=success&txRef=${activeTxRef}&studentName=${encodeURIComponent(
                selectedStudent?.studentName || ''
              )}&feeTypeName=${encodeURIComponent(selectedFee?.feeTypeName || '')}&amount=${activeAmount}`
            );
          } else if (payment.status === 'FAILED') {
            stopPolling();
            setIsConfirmingSandbox(false);
            setSandboxModalOpen(false);
            navigate(`/parent/payment/result?status=failed&txRef=${activeTxRef}`);
          }
        } catch {
          // Retry on next polling interval
        }

        if (attempts >= maxAttempts) {
          stopPolling();
          setIsConfirmingSandbox(false);
          showError('Payment verification timed out. Please check your payment history.');
          setSandboxModalOpen(false);
        }
      }, 2000);
    } catch (err: unknown) {
      setIsConfirmingSandbox(false);
      showError(getErrorMessage(err));
      setSandboxModalOpen(false);
    }
  };

  if (isDashboardLoading || (isFeeStatusLoading && !feeStatus)) {
    return (
      <div className="p-4 space-y-4 max-w-lg mx-auto">
        {/* Page title */}
        <div className="h-6 bg-gray-200 rounded w-1/3 animate-pulse" />

        {/* Fee selector skeleton */}
        <div className="bg-white rounded-xl border border-gray-100 p-4 animate-pulse">
          <div className="h-3 bg-gray-100 rounded w-24 mb-3" />
          <div className="h-12 bg-gray-200 rounded-lg mb-3" />
          <div className="h-12 bg-gray-200 rounded-lg" />
        </div>

        {/* Amount skeleton */}
        <div className="bg-white rounded-xl border border-gray-100 p-4 animate-pulse">
          <div className="h-3 bg-gray-100 rounded w-16 mb-2" />
          <div className="h-8 bg-gray-200 rounded w-32" />
        </div>

        {/* Payment method skeleton */}
        <div className="bg-white rounded-xl border border-gray-100 p-4 animate-pulse">
          <div className="h-3 bg-gray-100 rounded w-32 mb-3" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-20 bg-gray-200 rounded-xl" />
            <div className="h-20 bg-gray-200 rounded-xl" />
          </div>
        </div>

        {/* Pay button skeleton */}
        <div className="h-12 bg-gray-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-lg mx-auto pb-6">
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-lg font-bold text-gray-900 tracking-tight">Pay School Fees</h1>
          <p className="text-xs text-gray-500">Secure digital payment via mobile money</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/parent/home')}
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
        >
          ← Home
        </button>
      </div>

      {/* Maintenance / Operations Banner */}
      {(clientConfig.maintenanceBanner ?? '').trim().length > 0 && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900"
        >
          <span className="shrink-0 text-sm leading-none mt-0.5" aria-hidden="true">
            ℹ️
          </span>
          <p className="font-medium leading-relaxed">{clientConfig.maintenanceBanner}</p>
        </div>
      )}

      {/* Student Selector */}
      {students.length > 1 && (
        <div>
          <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">
            Select Child
          </label>
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            {students.map((student) => (
              <button
                key={student.studentId}
                type="button"
                onClick={() => {
                  setSelectedStudentId(student.studentId);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition cursor-pointer text-left border ${
                  selectedStudentId === student.studentId
                    ? 'border-[#46319B] bg-[#F3F2F9] text-[#46319B] font-bold shadow-xs'
                    : 'border-[#E1E7EC] bg-white text-gray-700 hover:bg-[#F3F2F9]'
                }`}
              >
                <div>{student.studentName}</div>
                <div className="text-[10px] text-gray-400 font-normal">{student.grade}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Fees List */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
            {t('selectFee')} ({feeStatus?.currentMonthName} {feeStatus?.currentYear})
          </label>
          {selectedStudent && (
            <span className="text-[11px] text-gray-500">
              {selectedStudent.studentName} · {selectedStudent.grade}
            </span>
          )}
        </div>

        {isFeeStatusLoading ? (
          <div className="space-y-2">
            <Skeleton variant="card" height="h-16" />
            <Skeleton variant="card" height="h-16" />
          </div>
        ) : unpaidFees.length === 0 ? (
          <Card className="border-gray-200 text-center py-6" padding="md">
            <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-2 text-lg">
              ✓
            </div>
            <p className="text-sm font-bold text-gray-900">{t('allPaid')}</p>
            <p className="text-xs text-gray-500 mt-0.5">
              There are no outstanding fees for {selectedStudent?.studentName} in {feeStatus?.currentMonthName}.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-4"
              onClick={() => navigate('/parent/home')}
            >
              {t('backToHome')}
            </Button>
          </Card>
        ) : (
          <div className="space-y-2">
            {unpaidFees.map((fee: FeeStatusItem) => (
              <label
                key={fee.feeTypeId}
                className={`block p-3.5 bg-white rounded-xl border transition cursor-pointer ${
                  selectedFeeTypeId === fee.feeTypeId
                    ? 'border-[#46319B] ring-2 ring-[#46319B]/15 shadow-xs'
                    : 'border-[#E1E7EC] hover:border-[#CBD5E1]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="feeSelection"
                      checked={selectedFeeTypeId === fee.feeTypeId}
                      onChange={() => {
                        setSelectedFeeTypeId(fee.feeTypeId);
                      }}
                      className="w-4 h-4 text-[#46319B] focus:ring-[#46319B]"
                    />
                    <div>
                      <p className="text-xs font-bold text-[#15151B]">{fee.feeTypeName}</p>
                      <span className="text-[10px] uppercase font-semibold text-gray-400">
                        {fee.feeTypeCategory} · {fee.academicYear}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-extrabold text-[#15151B]">
                      ETB {formatCurrency(fee.amount)}
                    </p>
                    <Badge variant="error">{t('unpaid')}</Badge>
                  </div>
                </div>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Payment Method Selector (Payoneer FinTech Wallet Rails) */}
      {unpaidFees.length > 0 && (() => {
        const disabledRails = [
          !clientConfig.telebirrEnabled && (language === 'am' ? 'ቴሌብር (Telebirr)' : 'Telebirr'),
          !clientConfig.cbeEnabled && (language === 'am' ? 'CBE ብር (CBE Birr)' : 'CBE Birr'),
          !clientConfig.bankTransferEnabled && (language === 'am' ? 'የባንክ ዝውውር (Bank Transfer)' : 'Bank Transfer'),
        ].filter(Boolean) as string[];

        return (
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
              {t('paymentMethod')}
            </label>
            <div className="grid grid-cols-2 gap-3">
              {/* Telebirr Button */}
              <button
                type="button"
                disabled={!clientConfig.telebirrEnabled}
                aria-disabled={!clientConfig.telebirrEnabled}
                onClick={() => {
                  if (clientConfig.telebirrEnabled) {
                    setPaymentMethod('TELEBIRR');
                  }
                }}
                className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-2 transition-[transform,background-color,border-color,box-shadow,opacity] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none ${
                  !clientConfig.telebirrEnabled
                    ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                    : paymentMethod === 'TELEBIRR'
                      ? 'border-telebirr bg-telebirr-light/50 ring-4 ring-telebirr/15 shadow-card cursor-pointer'
                      : 'border-slate-200 bg-white [@media(hover:hover)]:hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-telebirr text-white font-bold flex items-center justify-center text-xs shadow-xs">
                  tb
                </div>
                <span className="font-bold text-sm text-navy-900">Telebirr</span>
                <span className="text-[11px] text-slate-500">Ethio Telecom</span>
                {!clientConfig.telebirrEnabled ? (
                  <span className="mt-1 text-[10px] font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
                    {language === 'am' ? 'ለጊዜው አይገኝም' : 'Unavailable'}
                  </span>
                ) : (
                  paymentMethod === 'TELEBIRR' && (
                    <span className="mt-1 text-[10px] font-bold text-white bg-telebirr px-2.5 py-0.5 rounded-full">
                      Selected ✓
                    </span>
                  )
                )}
              </button>

              {/* CBE Birr Button */}
              <button
                type="button"
                disabled={!clientConfig.cbeEnabled}
                aria-disabled={!clientConfig.cbeEnabled}
                onClick={() => {
                  if (clientConfig.cbeEnabled) {
                    setPaymentMethod('CBE');
                  }
                }}
                className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-2 transition-[transform,background-color,border-color,box-shadow,opacity] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none ${
                  !clientConfig.cbeEnabled
                    ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                    : paymentMethod === 'CBE'
                      ? 'border-cbe bg-cbe-light/50 ring-4 ring-cbe/15 shadow-card cursor-pointer'
                      : 'border-slate-200 bg-white [@media(hover:hover)]:hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-cbe text-white font-bold flex items-center justify-center text-xs shadow-xs">
                  CBE
                </div>
                <span className="font-bold text-sm text-navy-900">CBE Birr</span>
                <span className="text-[11px] text-slate-500">Commercial Bank</span>
                {!clientConfig.cbeEnabled ? (
                  <span className="mt-1 text-[10px] font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
                    {language === 'am' ? 'ለጊዜው አይገኝም' : 'Unavailable'}
                  </span>
                ) : (
                  paymentMethod === 'CBE' && (
                    <span className="mt-1 text-[10px] font-bold text-white bg-cbe px-2.5 py-0.5 rounded-full">
                      Selected ✓
                    </span>
                  )
                )}
              </button>
            </div>

            {disabledRails.length > 0 && (
              <div
                role="status"
                className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800"
              >
                {language === 'am'
                  ? `በጥገና ምክንያት ለጊዜው የማይገኙ የክፍያ ዘዴዎች፦ ${disabledRails.join('፣ ')}`
                  : `Temporarily unavailable for maintenance: ${disabledRails.join(', ')}`}
              </div>
            )}
          </div>
        );
      })()}

      {/* Payment Summary & Submit */}
      {unpaidFees.length > 0 && selectedFee && (
        <Card className="border-gray-200 bg-gray-50" padding="md">
          <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2.5">
            Payment Summary
          </h2>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-gray-600">
              <span>Student:</span>
              <span className="font-semibold text-gray-900">{selectedStudent?.studentName}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Fee:</span>
              <span className="font-semibold text-gray-900">{selectedFee.feeTypeName}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Period:</span>
              <span className="font-semibold text-gray-900">
                {formatBillingPeriod(feeStatus?.currentMonth, feeStatus?.currentYear, 'ETHIOPIAN', language)}
              </span>
            </div>
            {/* Base Fee */}
            {selectedFee.baseAmount != null && selectedFee.baseAmount > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>Fee (Base):</span>
                <span className="font-semibold text-gray-900">
                  ETB {formatCurrency(selectedFee.baseAmount)}
                </span>
              </div>
            )}

            {/* Sibling / Student Discount */}
            {selectedFee.discountAmount != null && selectedFee.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount:</span>
                <span className="font-semibold">
                  -ETB {formatCurrency(selectedFee.discountAmount)}
                </span>
              </div>
            )}

            {/* Late Fee */}
            {selectedFee.lateFeeAmount != null && selectedFee.lateFeeAmount > 0 && (
              <div className="flex justify-between text-red-600">
                <span>{t('lateFee')}:</span>
                <span className="font-semibold">
                  +ETB {formatCurrency(selectedFee.lateFeeAmount)}
                </span>
              </div>
            )}

            {/* Early Payment Discount */}
            {!payPartMode && selectedFee.earlyDiscountAmount != null && selectedFee.earlyDiscountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>{t('earlyDiscount')}:</span>
                <span className="font-semibold">
                  -ETB {formatCurrency(selectedFee.earlyDiscountAmount)}
                </span>
              </div>
            )}

            <div className="flex justify-between text-gray-600">
              <span>{t('remainingBalance')}:</span>
              <span className="font-bold text-gray-900">
                ETB {formatCurrency(remainingBalance)}
              </span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Method:</span>
              <span className="font-semibold text-gray-900">
                {paymentMethod === 'TELEBIRR' ? 'Telebirr' : 'CBE Birr'}
              </span>
            </div>

            {/* Partial Payment Options if enabled */}
            {allowPartial && (
              <div className="pt-2.5 border-t border-gray-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-gray-700">Payment Type:</span>
                  <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setPayPartMode(false);
                        setCustomAmount('');
                      }}
                      className={`px-3 py-1 font-semibold transition ${
                        !payPartMode
                          ? 'bg-[#46319B] text-white'
                          : 'bg-white text-gray-700 hover:bg-[#F3F2F9]'
                      }`}
                    >
                      {t('payFull')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayPartMode(true)}
                      className={`px-3 py-1 font-semibold transition ${
                        payPartMode
                          ? 'bg-[#46319B] text-white'
                          : 'bg-white text-gray-700 hover:bg-[#F3F2F9]'
                      }`}
                    >
                      {t('payPart')}
                    </button>
                  </div>
                </div>

                {payPartMode && (
                  <div className="p-2.5 bg-[#F3F2F9] rounded-xl border border-[#E1E7EC] space-y-1">
                    <label className="text-[11px] font-bold text-[#46319B] block">
                      Custom Amount (ETB)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={minPartial}
                      max={remainingBalance}
                      placeholder={`Min ETB ${formatCurrency(minPartial)}`}
                      value={customAmount}
                      onChange={(e) => setCustomAmount(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm bg-white border border-[#E1E7EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#46319B] font-bold"
                    />
                    <div className="text-[10px] text-[#46319B] flex justify-between font-medium">
                      <span>Min: ETB {formatCurrency(minPartial)}</span>
                      <span>Max: ETB {formatCurrency(remainingBalance)}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Large FinTech Display Amount Due */}
            <div className="pt-4 border-t border-slate-100 flex flex-col items-center justify-center text-center">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Amount to Pay</span>
              <span
                className={`text-3xl sm:text-4xl font-extrabold mt-1 fintech-num tracking-tight ${
                  paymentMethod === 'CBE' ? 'text-cbe' : 'text-telebirr'
                }`}
              >
                ETB {formatCurrency(effectiveAmountToPay)}
              </span>
            </div>
          </div>

          <div className="mt-5">
            {!isOnline && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4">
                <p className="text-amber-700 text-sm text-center font-medium">
                  📵 {t('paymentRequiresInternet')}
                </p>
              </div>
            )}

            {isOnline && !isSelectedRailEnabled && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4">
                <p className="text-amber-800 text-xs text-center font-medium">
                  {language === 'am'
                    ? 'የዲጂታል ክፍያ ዘዴዎች ለጊዜው በጥገና ላይ ናቸው። እባክዎ ቆይተው ይሞክሩ።'
                    : 'Online payment rails are currently under maintenance. Please try again later.'}
                </p>
              </div>
            )}

            <Button
              variant="primary"
              size="lg"
              className={`w-full justify-center text-base font-bold shadow-btn-primary rounded-full ${
                paymentMethod === 'CBE' ? 'bg-cbe hover:bg-[#58246a]' : 'bg-telebirr hover:bg-[#005e9c]'
              }`}
              onClick={handlePay}
              loading={initiateMutation.isPending}
              disabled={
                !isOnline ||
                !isSelectedRailEnabled ||
                initiateMutation.isPending ||
                !selectedFeeTypeId ||
                (payPartMode && (!customAmount || Number(customAmount) <= 0))
              }
            >
              {!isOnline
                ? t('paymentRequiresInternet')
                : !isSelectedRailEnabled
                  ? (language === 'am' ? 'የክፍያ ዘዴው ለጊዜው አይገኝም' : 'Payment Rail Unavailable')
                  : initiateMutation.isPending
                    ? t('processingPayment')
                    : `${t('payWith')} ${paymentMethod === 'TELEBIRR' ? 'Telebirr' : 'CBE Birr'} (ETB ${formatCurrency(effectiveAmountToPay)})`}
            </Button>
          </div>
        </Card>
      )}

      {/* Sandbox Payment Modal */}
      <Modal
        isOpen={sandboxModalOpen}
        onClose={() => {
          if (!isConfirmingSandbox) {
            setSandboxModalOpen(false);
          }
        }}
        title="🧪 Sandbox Payment Mode"
        size="md"
      >
        <div className="space-y-4">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs">
            <p className="font-bold mb-1">Test Simulation Mode Active</p>
            <p>
              Simulating {paymentMethod === 'TELEBIRR' ? 'Telebirr' : 'CBE Birr'} payment. In production, you would be redirected to official checkout.
              Click below to simulate a successful payment callback.
            </p>
          </div>

          <div className="bg-gray-50 rounded-xl p-3 border border-gray-200 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-gray-500">Amount:</span>
              <span className="font-bold text-gray-900 text-sm">
                ETB {formatCurrency(activeAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Method:</span>
              <span className="font-semibold text-gray-800">
                {paymentMethod === 'TELEBIRR' ? 'Telebirr' : 'CBE Birr'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Student:</span>
              <span className="font-semibold text-gray-800">{selectedStudent?.studentName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Fee:</span>
              <span className="font-semibold text-gray-800">{selectedFee?.feeTypeName}</span>
            </div>
            <div className="flex justify-between items-center pt-1 border-t border-gray-200">
              <span className="text-gray-500">Reference:</span>
              <span className="font-mono text-[11px] text-gray-700">{activeTxRef}</span>
            </div>
          </div>

          {isConfirmingSandbox ? (
            <div className="py-4 text-center space-y-3">
              <div
                className={`w-8 h-8 border-3 border-t-transparent rounded-full animate-spin mx-auto ${
                  paymentMethod === 'CBE' ? 'border-green-600' : 'border-blue-600'
                }`}
              />
              <p
                className={`text-xs font-semibold ${
                  paymentMethod === 'CBE' ? 'text-green-700' : 'text-blue-700'
                }`}
              >
                {pollingStatusText}
              </p>
              <p className="text-[10px] text-gray-400">Verifying transaction status every 2s...</p>
            </div>
          ) : (
            <div className="space-y-2 pt-2">
              <Button
                variant="primary"
                size="md"
                className={`w-full justify-center ${
                  paymentMethod === 'CBE'
                    ? 'bg-green-600 hover:bg-green-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
                onClick={handleConfirmSandbox}
              >
                ✓ Confirm Payment
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-center"
                onClick={() => setSandboxModalOpen(false)}
              >
                Cancel
              </Button>
            </div>
          )}

        </div>
      </Modal>
    </div>
  );
};

export default ParentPayPage;
