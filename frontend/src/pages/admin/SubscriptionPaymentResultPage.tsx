import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getSubscriptionPaymentStatus } from '../../api/subscription-payment';
import { Card, Button, Badge, Skeleton } from '../../components/common';

export const SubscriptionPaymentResultPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const txRef = searchParams.get('txRef') || '';

  const { data: statusResponse, isLoading } = useQuery({
    queryKey: ['subscription-payment-status', txRef],
    queryFn: () => getSubscriptionPaymentStatus(txRef),
    enabled: !!txRef,
  });

  const subscription = statusResponse?.data?.data;

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return 'End of month';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-md mx-auto py-12 space-y-4">
        <Skeleton variant="card" height="h-64" />
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-8 px-4">
      <Card className="border-emerald-200 text-center shadow-lg" padding="lg">
        {/* Success Icon */}
        <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-3xl font-extrabold mb-4 shadow-sm animate-bounce">
          ✓
        </div>

        <Badge variant="success" className="mb-2">
          PAYMENT CONFIRMED
        </Badge>

        <h1 className="text-xl font-extrabold text-gray-900 mt-1">
          Subscription Payment Confirmed!
        </h1>

        <p className="text-xs text-gray-500 mt-1 mb-6">
          Thank you! Your school subscription has been activated successfully.
        </p>

        {/* Invoice Receipt Box */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left space-y-2.5 text-xs mb-6">
          <div className="flex justify-between">
            <span className="text-gray-500">Period:</span>
            <span className="font-bold text-gray-900">
              {subscription?.billingPeriod || 'Current Month'}
            </span>
          </div>

          <div className="flex justify-between">
            <span className="text-gray-500">Amount Paid:</span>
            <span className="font-extrabold text-emerald-700">
              ETB {formatCurrency(subscription?.amount || 1500)}
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-gray-500">Transaction Ref:</span>
            <span className="font-mono font-semibold text-gray-900 break-all text-[11px]">
              {txRef}
            </span>
          </div>

          <div className="flex justify-between pt-1 border-t border-slate-200">
            <span className="text-gray-500">School:</span>
            <span className="font-semibold text-gray-800">
              {subscription?.schoolName || 'Your School'}
            </span>
          </div>
        </div>

        {/* Validity Notice */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-emerald-800 text-xs mb-6">
          <p className="font-medium">
            Your SchoolPay subscription is now active until{' '}
            <span className="font-bold">
              {formatDate(subscription?.dueDate)}
            </span>
            .
          </p>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2">
          <Button
            variant="primary"
            size="md"
            className="w-full justify-center font-bold"
            onClick={() => navigate('/admin/dashboard')}
          >
            ← Back to Dashboard
          </Button>

          <Button
            variant="secondary"
            size="md"
            className="w-full justify-center"
            onClick={() => navigate('/admin/profile')}
          >
            View Subscription in Profile
          </Button>
        </div>
      </Card>
    </div>
  );
};

export default SubscriptionPaymentResultPage;
