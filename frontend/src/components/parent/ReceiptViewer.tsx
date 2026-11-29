import React, { useState } from 'react';
import type { PaymentResponse } from '../../types';
import { Modal, Button, PaymentMethodBadge } from '../common';
import { downloadParentReceipt } from '../../api/parent';
import { useLanguage } from '../../i18n/LanguageContext';

export interface ReceiptViewerProps {
  payment: PaymentResponse | null;
  isOpen: boolean;
  onClose: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const ReceiptViewer: React.FC<ReceiptViewerProps> = ({
  payment,
  isOpen,
  onClose,
}) => {
  const { t } = useLanguage();
  const [downloading, setDownloading] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);

  if (!payment) return null;

  const receiptNumber = `SP-${payment.year || new Date().getFullYear()}-${String(payment.id).padStart(6, '0')}`;
  const monthName = payment.month ? MONTH_NAMES[payment.month - 1] : '';
  const period = monthName ? `${monthName} ${payment.year}` : `${payment.year}`;

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const formattedDate = payment.paidAt
    ? new Date(payment.paidAt).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : new Date().toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadParentReceipt(payment.id);
    } catch (err) {
      console.error('Failed to download PDF receipt:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    const shareText = `SchoolPay Digital Receipt\nReceipt No: ${receiptNumber}\nStudent: ${payment.studentName} (${payment.studentGrade})\nFee: ${payment.feeTypeName} (${period})\nAmount: ETB ${formatCurrency(payment.amount)}\nMethod: ${payment.paymentMethod}\nReference: ${payment.txRef || 'N/A'}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `SchoolPay Receipt - ${receiptNumber}`,
          text: shareText,
        });
      } catch (err) {
        // User aborted or sharing failed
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

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md" title={t('receipt')}>
      <div className="space-y-4 max-h-[75vh] overflow-y-auto px-0.5 scrollbar-thin">
        {copiedToast && (
          <div className="p-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg text-center font-medium animate-fade-in">
            ✓ Receipt summary copied to clipboard!
          </div>
        )}

        {/* Paper Receipt Card */}
        <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-5 shadow-xs relative">
          {/* Top Stamp / Header */}
          <div className="text-center pb-3 border-b border-gray-100">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-blue-50 text-blue-600 font-black text-sm mb-1.5 shadow-xs">
              SP
            </div>
            <h3 className="font-extrabold text-gray-900 text-base tracking-tight">{t('receipt')}</h3>
            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mt-0.5">
              Official Digital Receipt
            </p>
          </div>

          {/* Receipt Meta */}
          <div className="py-2.5 border-b border-gray-100 flex items-center justify-between text-xs">
            <div>
              <span className="text-[10px] text-gray-400 uppercase font-bold block">{t('receiptNumber')}</span>
              <span className="font-mono font-bold text-gray-800">{receiptNumber}</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-gray-400 uppercase font-bold block">Date & Time</span>
              <span className="text-gray-600 font-medium">{formattedDate}</span>
            </div>
          </div>

          {/* School Details */}
          <div className="py-2.5 border-b border-gray-100 text-xs">
            <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider block mb-0.5">
              {t('school')}
            </span>
            <p className="font-bold text-gray-900 text-sm">{payment.schoolName || 'Rift Valley Academy'}</p>
            <p className="text-[11px] text-gray-500">Ethiopia</p>
          </div>

          {/* Student Details */}
          <div className="py-2.5 border-b border-gray-100 text-xs">
            <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider block mb-0.5">
              {t('student')}
            </span>
            <div className="flex items-center justify-between">
              <span className="font-bold text-gray-900 text-sm">{payment.studentName}</span>
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-gray-100 text-gray-700">
                {payment.studentGrade}
              </span>
            </div>
            {payment.parentName && (
              <p className="text-[11px] text-gray-500 mt-0.5">{t('parent')}: {payment.parentName}</p>
            )}
          </div>

          {/* Payment Item Details */}
          <div className="py-2.5 border-b border-gray-100 space-y-1.5 text-xs">
            <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider block mb-1">
              Payment Breakdown
            </span>
            <div className="flex justify-between text-gray-600">
              <span>Fee Type:</span>
              <span className="font-semibold text-gray-900">{payment.feeTypeName}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>{t('feePeriod')}:</span>
              <span className="font-semibold text-gray-900">{period}</span>
            </div>
            <div className="flex justify-between items-center text-gray-600">
              <span>Method:</span>
              <PaymentMethodBadge method={payment.paymentMethod} />
            </div>
            <div className="flex justify-between items-center text-gray-600">
              <span>Reference:</span>
              <span className="font-mono text-[11px] text-gray-700">{payment.txRef || 'CASH'}</span>
            </div>

            {/* Principal Amount */}
            <div className="flex justify-between text-gray-600 pt-1 border-t border-gray-100">
              <span>Principal Amount:</span>
              <span className="font-semibold text-gray-900">ETB {formatCurrency(payment.amount)}</span>
            </div>

            {/* Early-Payment Discount */}
            {payment.earlyDiscountAmount != null && payment.earlyDiscountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>{t('earlyDiscount')}:</span>
                <span>-ETB {formatCurrency(payment.earlyDiscountAmount)}</span>
              </div>
            )}

            {/* Platform Processing Fee (Only when added to parent) */}
            {payment.platformFeeAmount != null && payment.platformFeeAmount > 0 && payment.feeModeSnapshot === 'ADDED_TO_PARENT' && (
              <div className="flex justify-between text-blue-700 font-medium">
                <span>{t('platformFee')}:</span>
                <span>+ETB {formatCurrency(payment.platformFeeAmount)}</span>
              </div>
            )}
          </div>

          {/* Amount Paid Callout */}
          <div className="mt-3 p-3 bg-emerald-50/80 rounded-xl border border-emerald-200 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                {t('grossAmount')}
              </span>
              <span className="text-base font-extrabold text-emerald-700">
                ETB {formatCurrency(payment.grossAmount != null ? payment.grossAmount : payment.amount)}
              </span>
            </div>
            <span className="px-2 py-1 bg-emerald-600 text-white text-[10px] font-extrabold uppercase rounded-md tracking-wider">
              PAID ✓
            </span>
          </div>

          {/* Digital Delivery Status Badge */}
          <div className="mt-2.5 px-3 py-1.5 bg-blue-50/70 rounded-lg border border-blue-100 flex items-center justify-between text-[11px] text-blue-800">
            <span className="flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5 text-blue-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              <span>Digital Receipt Delivered to Email</span>
            </span>
            <span className="font-semibold text-[10px] text-emerald-700 bg-emerald-100/80 px-1.5 py-0.5 rounded">Verified</span>
          </div>

          {/* Footer Branding */}
          <div className="text-center pt-4 text-[10px] text-gray-400 font-medium">
            Powered by SchoolPay · Secure Ethiopian School Payment System
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button
            variant="primary"
            size="md"
            className="w-full justify-center bg-blue-600 hover:bg-blue-700"
            onClick={handleDownload}
            loading={downloading}
            disabled={downloading}
          >
            <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            {t('downloadReceipt')}
          </Button>

          <Button
            variant="secondary"
            size="md"
            className="w-full justify-center"
            onClick={handleShare}
          >
            <svg className="w-4 h-4 mr-1.5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
            </svg>
            {t('shareReceipt')}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default ReceiptViewer;
