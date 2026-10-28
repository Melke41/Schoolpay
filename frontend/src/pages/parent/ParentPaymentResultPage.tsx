import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { checkPaymentStatus } from '../../api/payments-parent';
import { downloadParentReceipt } from '../../api/parent';
import { Card, Button, PaymentMethodBadge, Skeleton } from '../../components/common';
import { ReceiptViewer } from '../../components/parent/ReceiptViewer';
import { PaymentStatusBadge } from '../../components/parent/PaymentStatusBadge';
import { useLanguage } from '../../i18n/LanguageContext';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const ParentPaymentResultPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t } = useLanguage();

  const urlStatus = searchParams.get('status');
  const txRef = searchParams.get('txRef') || '';

  const [isDownloading, setIsDownloading] = useState(false);
  const [receiptViewerOpen, setReceiptViewerOpen] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);

  // Poll payment status until confirmed or failed
  const { data: paymentResponse, isLoading } = useQuery({
    queryKey: ['payment-result', txRef],
    queryFn: () => checkPaymentStatus(txRef),
    enabled: !!txRef,
    refetchInterval: (query) => {
      const st = query.state.data?.data?.status;
      return st === 'PAID' || st === 'FAILED' ? false : 2000;
    },
  });

  const payment = paymentResponse?.data;
  const isSuccess = payment?.status === 'PAID' || urlStatus === 'success' || (!urlStatus && payment?.status !== 'FAILED');
  const isFailed = payment?.status === 'FAILED' || urlStatus === 'failed';

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const periodText = payment?.month
    ? `${MONTH_NAMES[payment.month - 1]} ${payment.year}`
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
    : new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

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
        <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl text-center font-semibold animate-fade-in shadow-xs">
          ✓ Receipt details copied to clipboard!
        </div>
      )}

      {isSuccess && !isFailed ? (
        <Card className="border-emerald-200 bg-white shadow-sm text-center py-6 px-4" padding="md">
          {/* Success Badge */}
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3 text-3xl font-extrabold shadow-xs">
            ✓
          </div>

          <h1 className="text-xl font-extrabold text-gray-900 tracking-tight">
            {t('paymentSuccess')}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Your payment has been confirmed and credited to the school.
          </p>

          {/* Payment Details Card */}
          <div className="my-5 p-4 bg-gray-50 rounded-2xl border border-gray-200 text-left space-y-2.5 text-xs">
            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider pb-1 border-b border-gray-200">
              Payment Details
            </div>

            <div className="flex justify-between">
              <span className="text-gray-500">Student:</span>
              <span className="font-bold text-gray-900">{payment?.studentName || '-'}</span>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-500">School:</span>
              <span className="font-semibold text-gray-900">{payment?.schoolName || 'School'}</span>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-500">Fee:</span>
              <span className="font-semibold text-gray-900">{payment?.feeTypeName || '-'}</span>
            </div>

            {periodText && (
              <div className="flex justify-between">
                <span className="text-gray-500">Period:</span>
                <span className="font-semibold text-gray-900">{periodText}</span>
              </div>
            )}

            <div className="flex justify-between items-center">
              <span className="text-gray-500">Method:</span>
              <PaymentMethodBadge method={payment?.paymentMethod || 'TELEBIRR'} />
            </div>

            <div className="flex justify-between items-center">
              <span className="text-gray-500">Status:</span>
              <PaymentStatusBadge status={payment?.status || (isSuccess ? 'PAID' : isFailed ? 'FAILED' : 'PENDING')} size="sm" />
            </div>

            {/* Principal Amount */}
            <div className="flex justify-between items-center pt-2 border-t border-gray-200">
              <span className="text-gray-600 font-medium">Principal Amount:</span>
              <span className="font-bold text-gray-900 text-xs">
                ETB {formatCurrency(payment?.amount)}
              </span>
            </div>

            {/* Early-Payment Discount */}
            {payment?.earlyDiscountAmount != null && payment.earlyDiscountAmount > 0 && (
              <div className="flex justify-between items-center text-emerald-700 font-medium">
                <span>{t('earlyDiscount')}:</span>
                <span>-ETB {formatCurrency(payment.earlyDiscountAmount)}</span>
              </div>
            )}

            {/* Platform Processing Fee (Only when added to parent) */}
            {payment?.platformFeeAmount != null && payment.platformFeeAmount > 0 && payment.feeModeSnapshot === 'ADDED_TO_PARENT' && (
              <div className="flex justify-between items-center text-blue-700 font-medium">
                <span>{t('platformFee')}:</span>
                <span>+ETB {formatCurrency(payment.platformFeeAmount)}</span>
              </div>
            )}

            {/* Total Charged (Gross) */}
            <div className="flex justify-between items-center pt-1.5 border-t border-gray-200">
              <span className="text-gray-800 font-bold">{t('grossAmount')}:</span>
              <span className="font-extrabold text-emerald-700 text-base">
                ETB {formatCurrency(payment?.grossAmount != null ? payment.grossAmount : payment?.amount)}
              </span>
            </div>

            <div className="flex justify-between items-center text-[11px]">
              <span className="text-gray-400">{t('reference')}:</span>
              <span className="font-mono text-gray-700 text-[10px] truncate max-w-[200px]">
                {payment?.txRef || txRef}
              </span>
            </div>

            <div className="flex justify-between items-center text-[11px]">
              <span className="text-gray-400">{t('paidAt')}:</span>
              <span className="text-gray-600">{formattedPaidAt}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            {payment && (
              <Button
                variant="primary"
                size="md"
                className="w-full justify-center bg-blue-600 hover:bg-blue-700"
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
                className="w-full justify-center text-xs"
                onClick={handleDownload}
                loading={isDownloading}
                disabled={!payment?.id || isDownloading}
              >
                <svg className="w-3.5 h-3.5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                {t('downloadReceipt')}
              </Button>

              <Button
                variant="secondary"
                size="md"
                className="w-full justify-center text-xs"
                onClick={handleShare}
                disabled={!payment}
              >
                <svg className="w-3.5 h-3.5 mr-1 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                {t('shareReceipt')}
              </Button>
            </div>

            <Button
              variant="ghost"
              size="md"
              className="w-full justify-center text-xs text-gray-600 hover:text-gray-900 pt-2"
              onClick={() => navigate('/parent/home')}
            >
              ← {t('backToHome')}
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="border-red-200 bg-white shadow-sm text-center py-8 px-4" padding="lg">
          <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
            ✕
          </div>

          <h1 className="text-xl font-extrabold text-gray-900 tracking-tight">
            {t('paymentFailed')}
          </h1>
          <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
            Your payment could not be processed. No money was deducted from your account.
          </p>

          <div className="my-5 p-3.5 bg-gray-50 rounded-xl border border-gray-200 text-xs text-left space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-gray-500">Status:</span>
              <PaymentStatusBadge status="FAILED" size="sm" />
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">{t('reference')}:</span>
              <span className="font-mono text-gray-800 text-[11px]">{txRef || 'N/A'}</span>
            </div>
            <p className="text-[11px] text-gray-500 pt-1 border-t border-gray-200">
              Please verify your wallet balance or contact your school administration for assistance.
            </p>
          </div>

          <div className="space-y-2">
            <Button
              variant="primary"
              size="md"
              className="w-full justify-center"
              onClick={() => navigate('/parent/pay')}
            >
              ↺ {t('tryAgain')}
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
