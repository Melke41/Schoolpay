import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { checkPaymentStatus } from '../../api/payments-parent';
import { downloadParentReceipt } from '../../api/parent';
import { Card, Button, PaymentMethodBadge, Skeleton } from '../../components/common';
import { ReceiptViewer } from '../../components/parent/ReceiptViewer';
import { PaymentStatusBadge } from '../../components/parent/PaymentStatusBadge';
import { useLanguage } from '../../i18n/LanguageContext';
import { formatBillingPeriod } from '../../utils/calendar';

export const ParentPaymentResultPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { t, language } = useLanguage();

  const txRef = searchParams.get('txRef') || searchParams.get('trx_ref') || searchParams.get('tx_ref') || '';

  const [isDownloading, setIsDownloading] = useState(false);
  const [receiptViewerOpen, setReceiptViewerOpen] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);

  const { data: paymentResponse, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ['payment-result', txRef],
    queryFn: () => checkPaymentStatus(txRef),
    enabled: !!txRef,
    retry: false,
    refetchInterval: ({ state }) => {
      const record = state.data?.data;
      if (state.error || !state.data?.success || record?.txRef !== txRef ||
          record.status !== 'PENDING' || state.dataUpdateCount >= 15) return false;
      return state.dataUpdateCount < 6 ? 2000 : 10000;
    },
  });

  const payment = paymentResponse?.success && paymentResponse.data?.txRef === txRef
    ? paymentResponse.data : undefined;
  const paymentStatus: string = payment?.status ?? '';
  const isSuccess = paymentStatus === 'PAID';
  const isPendingVerification = !isSuccess &&
    !['FAILED', 'EXPIRED', 'CANCELLED', 'REFUNDED'].includes(paymentStatus);
  const am = language === 'am';

  useEffect(() => {
    if (payment?.status === 'PAID') {
      queryClient.invalidateQueries({ queryKey: ['parent-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['parent-student-fee-status'] });
      for (const key of ['parent-payments', 'parent-history', 'parent-payment-search', 'parent-yearly-summary']) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    }
  }, [payment?.status, queryClient]);

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const periodText = payment?.month && payment?.year
    ? formatBillingPeriod(payment.month, payment.year, 'ETHIOPIAN', language)
    : payment?.year ? `${payment.year}` : '';

  const formattedPaidAt = payment?.paidAt
    ? new Date(payment.paidAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : '—';

  const handleDownload = async () => {
    if (!payment?.id) return;
    setIsDownloading(true);
    try {
      await downloadParentReceipt(payment.id);
    } catch (err) {
      console.error('Failed to download receipt:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleShare = async () => {
    if (!payment) return;
    const shareText = `Payment confirmed for ${payment.studentName}\nFee: ${payment.feeTypeName} (${periodText})\nAmount: ETB ${formatCurrency(payment.amount)}\nMethod: ${payment.paymentMethod}\nReference: ${payment.txRef || txRef}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'SchoolPay Payment Confirmation',
          text: shareText,
        });
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          copyToClipboard(shareText);
        }
      }
    } else {
      copyToClipboard(shareText);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToast(true);
      setTimeout(() => setCopiedToast(false), 2500);
    } catch (err) {
      console.error('Failed to copy to clipboard:', err);
    }
  };

  if (isLoading && !payment) {
    return (
      <div className="max-w-md mx-auto py-8 space-y-4">
        <Skeleton variant="card" height="h-64" />
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-4 space-y-4 pb-8">
      {copiedToast && (
        <div className="p-2.5 bg-[#F3F2F9] border border-[#46319B]/20 text-[#46319B] text-[18px] md:text-[16px] rounded-xl text-center font-semibold animate-fade-in shadow-xs">
          ✓ Receipt details copied to clipboard!
        </div>
      )}

      {isPendingVerification ? (
        <Card className="border-[#E1E7EC] bg-white shadow-sm text-center py-8 px-4" padding="lg">
          <div role="status">
            <h1 className="text-xl font-bold">
              {!txRef || !payment || isError
                ? (am ? 'ክፍያው ገና አልተረጋገጠም' : 'Payment not yet verified')
                : (am ? 'ክፍያዎ እየተረጋገጠ ነው...' : 'Verifying Your Payment...')}
            </h1>
            <p className="my-3 text-[#4B4B53]">
              {am ? 'እባክዎ ድጋሚ አይክፈሉ። የክፍያ ታሪክዎን ይመልከቱ ወይም ትምህርት ቤቱን ያነጋግሩ።'
                : 'Please do not pay again. Check your payment history or contact your school with the reference.'}
            </p>
            {txRef && <p className="mb-4 font-mono break-all">Ref: {txRef}</p>}
          </div>
          <div className="grid gap-3">
            {txRef && <Button loading={isFetching} onClick={() => void refetch()}>
              {am ? 'እንደገና ያረጋግጡ' : 'Check payment again'}
            </Button>}
            <Button variant="secondary" onClick={() => navigate('/parent/history')}>
              {am ? 'የክፍያ ታሪክ' : 'Payment history'}
            </Button>
          </div>
        </Card>
      ) : isSuccess ? (
        <Card className="border-[#46319B]/20 bg-white shadow-sm text-center py-6 px-4" padding="md">
          {/* Success Badge */}
          <div className="w-16 h-16 bg-[#F3F2F9] text-[#46319B] rounded-full flex items-center justify-center mx-auto mb-3 text-3xl font-extrabold shadow-xs">
            ✓
          </div>

          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">
            {t('paymentSuccess')}
          </h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
            Your payment has been confirmed and credited to the school.
          </p>

          {/* Payment Details Card */}
          <div className="my-5 p-4 bg-gray-50 rounded-2xl border border-gray-200 text-left space-y-2.5 text-[18px] md:text-[16px]">
            <div className="text-[18px] md:text-[16px] font-bold text-[#4B4B53] uppercase tracking-wider pb-1 border-b border-gray-200">
              Payment Details
            </div>

            <div className="flex justify-between gap-2">
              <span className="text-[#4B4B53]">Student:</span>
              <span className="font-bold text-gray-900">{payment?.studentName || '-'}</span>
            </div>

            <div className="flex justify-between gap-2">
              <span className="text-[#4B4B53]">School:</span>
              <span className="font-semibold text-gray-900">{payment?.schoolName || 'School'}</span>
            </div>

            <div className="flex justify-between gap-2">
              <span className="text-[#4B4B53]">Fee:</span>
              <span className="font-semibold text-gray-900">{payment?.feeTypeName || '-'}</span>
            </div>

            {periodText && (
              <div className="flex justify-between gap-2">
                <span className="text-[#4B4B53]">Period:</span>
                <span className="font-semibold text-gray-900">{periodText}</span>
              </div>
            )}

            <div className="flex justify-between items-center gap-2">
              <span className="text-[#4B4B53]">Method:</span>
              <PaymentMethodBadge method={payment?.paymentMethod || 'TELEBIRR'} />
            </div>

            <div className="flex justify-between items-center gap-2">
              <span className="text-[#4B4B53]">Status:</span>
              <PaymentStatusBadge status={paymentStatus} size="sm" />
            </div>

            {/* Principal Amount */}
            <div className="flex justify-between items-center pt-2 border-t border-gray-200">
              <span className="text-gray-700 font-medium">Principal Amount:</span>
              <span className="font-bold text-gray-900 text-[18px] md:text-[16px]">
                ETB {formatCurrency(payment?.amount)}
              </span>
            </div>

            {/* Early-Payment Discount */}
            {payment?.earlyDiscountAmount != null && payment.earlyDiscountAmount > 0 && (
              <div className="flex justify-between items-center text-[#46319B] text-[22px] md:text-[20px] font-bold">
                <span>{t('earlyDiscount')}:</span>
                <span>-ETB {formatCurrency(payment.earlyDiscountAmount)}</span>
              </div>
            )}

            {/* Platform Processing Fee (Only when added to parent) */}
            {payment?.platformFeeAmount != null && payment.platformFeeAmount > 0 && payment.feeModeSnapshot === 'ADDED_TO_PARENT' && (
              <div className="flex justify-between items-center text-[#4B4B53] font-medium">
                <span>{t('platformFee')}:</span>
                <span>+ETB {formatCurrency(payment.platformFeeAmount)}</span>
              </div>
            )}

            {/* Total Charged (Gross) */}
            <div className="flex justify-between items-center pt-2 border-t border-[#E1E7EC]">
              <span className="text-[#15151B] font-bold">{t('grossAmount')}:</span>
              <span className="font-extrabold text-[#46319B] text-xl">
                ETB {formatCurrency(payment?.grossAmount != null ? payment.grossAmount : payment?.amount)}
              </span>
            </div>

            <div className="flex justify-between items-center gap-2 text-[18px] md:text-[16px]">
              <span className="text-[#4B4B53]">{t('reference')}:</span>
              <span className="font-mono text-gray-800 text-[18px] md:text-[16px] truncate max-w-[220px]">
                {payment?.txRef || txRef}
              </span>
            </div>

            <div className="flex justify-between items-center gap-2 text-[18px] md:text-[16px]">
              <span className="text-[#4B4B53]">{t('paidAt')}:</span>
              <span className="text-[#4B4B53]">{formattedPaidAt}</span>
            </div>
          </div>

          {/* Digital Receipt Feedback */}
          <div className="mb-4 p-3.5 bg-[#F3F2F9] border border-[#46319B]/20 rounded-xl text-[18px] md:text-[16px] text-[#15151B] flex items-center gap-2.5 text-left">
            <svg className="w-5 h-5 text-[#46319B] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <div>
              <p className="font-semibold text-[#15151B]">
                {language === 'am' ? 'ዲጂታል ደረሰኝ' : 'Digital receipt'}
              </p>
              <p className="text-[#4B4B53] text-[18px] md:text-[16px] mt-0.5">
                {language === 'am'
                  ? 'ከታች ማየት፣ ማውረድ ወይም ማጋራት ይችላሉ።'
                  : 'View, download or share your receipt below.'}
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            {payment && (
              <Button
                variant="primary"
                size="md"
                className="w-full justify-center bg-[#46319B] hover:bg-[#382580] text-white transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none"
                onClick={() => setReceiptViewerOpen(true)}
              >
                <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                {t('viewReceipt')}
              </Button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="md"
                className="w-full justify-center text-[18px] md:text-[16px]"
                onClick={handleDownload}
                loading={isDownloading}
                disabled={!payment?.id || isDownloading}
              >
                <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                {t('downloadReceipt')}
              </Button>

              <Button
                variant="secondary"
                size="md"
                className="w-full justify-center text-[18px] md:text-[16px]"
                onClick={handleShare}
                disabled={!payment}
              >
                <svg className="w-4 h-4 mr-1 text-[#4B4B53]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                {t('shareReceipt')}
              </Button>
            </div>

            <Button
              variant="ghost"
              size="md"
              className="w-full justify-center text-[18px] md:text-[16px] text-[#4B4B53] hover:text-gray-900 pt-2"
              onClick={() => navigate('/parent/home')}
            >
              ← {t('backToHome')}
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="border-[#C2410C]/25 bg-white shadow-sm text-center py-8 px-4" padding="lg">
          <div className="w-16 h-16 bg-[#FFF0EB] text-[#9A3412] rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
            ✕
          </div>

          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">
            {paymentStatus === 'FAILED' ? t('paymentFailed') : paymentStatus}
          </h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1 max-w-xs mx-auto">
            {am ? 'እባክዎ የክፍያ ታሪክዎን ያረጋግጡ።' : 'Check your payment history and wallet before making another payment.'}
          </p>

          <div className="my-5 p-3.5 bg-gray-50 rounded-xl border border-gray-200 text-[18px] md:text-[16px] text-left space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[#4B4B53]">Status:</span>
              <PaymentStatusBadge status={paymentStatus} size="sm" />
            </div>
            <div className="flex justify-between">
              <span className="text-[#4B4B53]">{t('reference')}:</span>
              <span className="font-mono text-gray-800 text-[18px] md:text-[16px]">{txRef || 'N/A'}</span>
            </div>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] pt-1.5 border-t border-gray-200">
              Please verify your wallet balance or contact your school administration for assistance.
            </p>
          </div>

          <div className="space-y-2">
            <Button
              variant="primary"
              size="md"
              className="w-full justify-center"
              onClick={() => navigate('/parent/history')}
            >
              {am ? 'የክፍያ ታሪክ' : 'Payment history'}
            </Button>

            <Button
              variant="secondary"
              size="md"
              className="w-full justify-center"
              onClick={() => navigate('/parent/home')}
            >
              ← {t('backToHome')}
            </Button>
          </div>
        </Card>
      )}

      {/* In-app Receipt Viewer Modal */}
      {payment && (
        <ReceiptViewer
          payment={payment}
          isOpen={receiptViewerOpen}
          onClose={() => setReceiptViewerOpen(false)}
        />
      )}
    </div>
  );
};

export default ParentPaymentResultPage;
