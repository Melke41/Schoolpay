import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { checkPaymentStatus } from '../../api/payments-parent';
import { downloadParentReceipt } from '../../api/parent';
import { Card, Button } from '../../components/common';

export const ParentPaymentResultPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const status = searchParams.get('status') || 'success';
  const txRef = searchParams.get('txRef') || '';
  const paramStudentName = searchParams.get('studentName') || '';
  const paramFeeTypeName = searchParams.get('feeTypeName') || '';
  const paramAmount = searchParams.get('amount') ? Number(searchParams.get('amount')) : 0;

  const [isDownloading, setIsDownloading] = useState(false);

  // Check payment details to get payment ID for receipt
  const { data: paymentResponse } = useQuery({
    queryKey: ['payment-status-result', txRef],
    queryFn: () => checkPaymentStatus(txRef),
    enabled: !!txRef,
  });

  const payment = paymentResponse?.data;
  const paymentId = payment?.id;
  const studentName = payment?.studentName || paramStudentName;
  const feeTypeName = payment?.feeTypeName || paramFeeTypeName;
  const amount = payment?.amount || paramAmount;

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const handleDownload = async () => {
    if (!paymentId) return;
    setIsDownloading(true);
    try {
      await downloadParentReceipt(paymentId);
    } catch (err) {
      console.error('Failed to download receipt:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  const isSuccess = status === 'success' || payment?.status === 'PAID';

  return (
    <div className="max-w-md mx-auto py-6 space-y-5">
      {isSuccess ? (
        <Card className="border-emerald-200 bg-white shadow-sm text-center py-8" padding="lg">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold shadow-xs">
            ✓
          </div>

          <h1 className="text-xl font-extrabold text-gray-900 tracking-tight">
            Payment Successful!
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Your school fee payment has been confirmed and recorded.
          </p>

          <div className="my-6 p-4 bg-gray-50 rounded-xl border border-gray-200 text-left space-y-2 text-xs">
            {feeTypeName && (
              <div className="flex justify-between">
                <span className="text-gray-500">Fee:</span>
                <span className="font-semibold text-gray-900">{feeTypeName}</span>
              </div>
            )}
            {studentName && (
              <div className="flex justify-between">
                <span className="text-gray-500">Student:</span>
                <span className="font-semibold text-gray-900">{studentName}</span>
              </div>
            )}
            <div className="flex justify-between items-center pt-1 border-t border-gray-200">
              <span className="text-gray-500">Amount Paid:</span>
              <span className="font-extrabold text-emerald-700 text-base">
                ETB {formatCurrency(amount)}
              </span>
            </div>
            {txRef && (
              <div className="flex justify-between items-center pt-1 border-t border-gray-200">
                <span className="text-gray-500">Ref:</span>
                <span className="font-mono text-[10px] text-gray-600">{txRef}</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {paymentId && (
              <Button
                variant="primary"
                size="md"
                className="w-full justify-center"
                onClick={handleDownload}
                loading={isDownloading}
              >
                Download Receipt (PDF)
              </Button>
            )}

            <Button
              variant="secondary"
              size="md"
              className="w-full justify-center"
              onClick={() => navigate('/parent/home')}
            >
              Back to Home
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="border-red-200 bg-white shadow-sm text-center py-8" padding="lg">
          <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
            ✕
          </div>

          <h1 className="text-xl font-extrabold text-gray-900 tracking-tight">
            Payment Failed
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            The transaction could not be completed. Please try again.
          </p>

          {txRef && (
            <div className="my-6 p-3 bg-gray-50 rounded-xl border border-gray-200 text-xs">
              <span className="text-gray-500">Reference: </span>
              <span className="font-mono text-[11px] text-gray-700">{txRef}</span>
            </div>
          )}

          <div className="space-y-2">
            <Button
              variant="primary"
              size="md"
              className="w-full justify-center"
              onClick={() => navigate('/parent/pay')}
            >
              Try Again
            </Button>

            <Button
              variant="secondary"
              size="md"
              className="w-full justify-center"
              onClick={() => navigate('/parent/home')}
            >
              Back to Home
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
};

export default ParentPaymentResultPage;
