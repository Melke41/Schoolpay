import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSubscriptionPaymentStatus } from '../../api/subscription-payment';
import { Card, Button, Badge, Skeleton } from '../../components/common';

export const SubscriptionPaymentResultPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const txRef = searchParams.get('txRef') || '';

  const { data: statusResponse, isLoading, isError, refetch } = useQuery({
    queryKey: ['subscription-payment-status', txRef],
    queryFn: () => getSubscriptionPaymentStatus(txRef),
    enabled: !!txRef,
    refetchInterval: (query) => {
      const currentStatus = String(query.state.data?.data?.data?.status || '').toUpperCase();
      return query.state.dataUpdateCount < 12 && ['PENDING','UNPAID'].includes(currentStatus) ? 2500 : false;
    },
  });

  const subscription = statusResponse?.data?.data;
  const subStatus = (subscription?.status || 'PENDING').toUpperCase();
  const isPaid = subStatus === 'PAID';
  const isFailed = subStatus === 'FAILED' || subStatus === 'CANCELLED' || subStatus === 'EXPIRED';

  useEffect(() => {
    if (isPaid) {
      queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
      queryClient.invalidateQueries({ queryKey: ['admin-profile'] });
      queryClient.invalidateQueries({ queryKey: ['trial-status'] });
    }
  }, [isPaid, queryClient]);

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

  if (!txRef || isError) {
    return (
      <div className="max-w-md mx-auto py-8 px-4">
        <Card className="border-[#C2410C]/30 text-center shadow-lg" padding="lg">
          <div className="w-16 h-16 bg-[#FFF0EB] text-[#9A3412] rounded-full flex items-center justify-center mx-auto text-3xl font-extrabold mb-4">
            !
          </div>
          <Badge variant="error" className="mb-2">STATUS UNKNOWN</Badge>
          <h1 className="text-xl font-extrabold text-gray-900 mt-1">Unable to Verify Payment</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-2 mb-6">
            Could not verify this transaction yet. Check your subscription page or retry.
          </p>
          <div className="space-y-2">
            <Button variant="primary" size="md" className="w-full justify-center" onClick={() => refetch()}>
              Retry Verification
            </Button>
            <Button variant="secondary" size="md" className="w-full justify-center" onClick={() => navigate('/admin/subscription/pay')}>
              Back to Subscription Payment
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!isPaid && !isFailed) {
    return (
      <div className="max-w-md mx-auto py-8 px-4">
        <Card className="border-[#C2410C]/30 text-center shadow-lg" padding="lg">
          <div className="w-12 h-12 border-4 border-[#C2410C] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <Badge variant="warning" className="mb-2">PENDING VERIFICATION</Badge>
          <h1 className="text-xl font-extrabold text-gray-900 mt-1">Verifying Your Payment...</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-2 mb-6">
            Confirming payment with Chapa. Status updates automatically.
          </p>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-left text-[18px] md:text-[16px] mb-6 flex justify-between gap-2">
            <span className="text-[#4B4B53]">Transaction Ref:</span>
            <span className="font-mono font-semibold text-gray-900 break-all">{txRef}</span>
          </div>
          <div className="space-y-2">
            <Button variant="primary" size="md" className="w-full justify-center" onClick={() => refetch()}>
              Check Status Now
            </Button>
            <Button variant="secondary" size="md" className="w-full justify-center" onClick={() => navigate('/admin/dashboard')}>
              ← Back to Dashboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (isFailed) {
    return (
      <div className="max-w-md mx-auto py-8 px-4">
        <Card className="border-[#C2410C]/30 text-center shadow-lg" padding="lg">
          <div className="w-16 h-16 bg-[#FFF0EB] text-[#9A3412] rounded-full flex items-center justify-center mx-auto text-3xl font-extrabold mb-4">
            ✕
          </div>
          <Badge variant="error" className="mb-2">{subStatus}</Badge>
          <h1 className="text-xl font-extrabold text-gray-900 mt-1">Subscription Payment Not Completed</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-2 mb-6">
            Payment was {subStatus.toLowerCase()}. No charges were finalized.
          </p>
          <div className="space-y-2">
            <Button variant="primary" size="md" className="w-full justify-center font-bold" onClick={() => navigate('/admin/subscription/pay')}>
              Try Again
            </Button>
            <Button variant="secondary" size="md" className="w-full justify-center" onClick={() => navigate('/admin/dashboard')}>
              ← Back to Dashboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-8 px-4">
      <Card className="border-[#46319B]/20 text-center shadow-lg" padding="lg">
        {/* Success Icon */}
        <div className="w-16 h-16 bg-[#F3F2F9] text-[#46319B] rounded-full flex items-center justify-center mx-auto text-3xl font-extrabold mb-4 shadow-sm animate-bounce">
          ✓
        </div>

        <Badge variant="success" className="mb-2">
          PAYMENT CONFIRMED
        </Badge>

        <h1 className="text-xl font-extrabold text-gray-900 mt-1">
          Subscription Payment Confirmed!
        </h1>

        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1 mb-6">
          Your school subscription is now active.
        </p>

        {/* Invoice Receipt Box */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left space-y-2.5 text-[18px] md:text-[16px] mb-6">
          <div className="flex justify-between">
            <span className="text-[#4B4B53]">Period:</span>
            <span className="font-bold text-gray-900">
              {subscription?.billingPeriod || 'Current Month'}
            </span>
          </div>

          <div className="flex justify-between">
            <span className="text-[#4B4B53]">Amount Paid:</span>
            <span className="font-extrabold text-[#46319B]">
              {subscription?.amount != null ? 'ETB ' + formatCurrency(subscription.amount) : '—'}
            </span>
          </div>

          <div className="flex justify-between items-center gap-2">
            <span className="text-[#4B4B53]">Transaction Ref:</span>
            <span className="font-mono font-semibold text-gray-900 break-all">
              {txRef}
            </span>
          </div>

          <div className="flex justify-between pt-1 border-t border-slate-200">
            <span className="text-[#4B4B53]">School:</span>
            <span className="font-semibold text-gray-800">
              {subscription?.schoolName || 'Your School'}
            </span>
          </div>
        </div>

        {/* Validity Notice */}
        <div className="bg-[#F3F2F9] border border-[#46319B]/20 rounded-lg p-3 text-[#2A1B66] text-[18px] md:text-[16px] mb-6">
          <p className="font-medium">
            Active until{' '}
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
