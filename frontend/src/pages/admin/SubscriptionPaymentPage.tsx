import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getCurrentSubscription } from '../../api/subscriptions';
import {
  initiateSubscriptionPayment,
  getSubscriptionPaymentStatus,
  sandboxConfirmSubscription,
} from '../../api/subscription-payment';
import { Card, Button, Badge, Modal, Skeleton } from '../../components/common';
import { showError, getErrorMessage } from '../../utils/toast';

export const SubscriptionPaymentPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const paramSubId = searchParams.get('subscriptionId')
    ? Number(searchParams.get('subscriptionId'))
    : null;
  const paramTxRef = searchParams.get('txRef');

  // Load current subscription
  const { data: subResponse, isLoading: isSubLoading, isError } = useQuery({
    queryKey: ['current-subscription'],
    queryFn: getCurrentSubscription,
  });

  const subscription = subResponse?.data?.data;
  const targetSubId = paramSubId || subscription?.id;

  // Payment method (Chapa Hosted Checkout is the primary active rail)
  const [paymentMethod, setPaymentMethod] = useState<'CHAPA' | 'TELEBIRR' | 'CBE'>('CHAPA');

  // Sandbox modal and polling states
  const [sandboxModalOpen, setSandboxModalOpen] = useState(false);
  const [activeTxRef, setActiveTxRef] = useState<string | null>(paramTxRef);
  const [isConfirmingSandbox, setIsConfirmingSandbox] = useState(false);
  const [pollingStatusText, setPollingStatusText] = useState('');

  const pollingIntervalRef = useRef<number | null>(null);
  const pollingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
      if (pollingTimeoutRef.current) clearTimeout(pollingTimeoutRef.current);
    };
  }, []);

  // Initiate payment mutation
  const initiateMutation = useMutation({
    mutationFn: initiateSubscriptionPayment,
    onSuccess: (response) => {
      const data = response.data.data;
      setActiveTxRef(data.txRef);

      if (data.sandboxMode && !import.meta.env.PROD) {
        setSandboxModalOpen(true);
      } else if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      }
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const handleInitiatePayment = () => {
    if (!targetSubId) {
      showError('Subscription not found.');
      return;
    }
    initiateMutation.mutate({
      subscriptionId: targetSubId,
      paymentMethod,
    });
  };

  const handleSandboxConfirm = async () => {
    if (!activeTxRef) return;
    setIsConfirmingSandbox(true);
    setPollingStatusText('Sending mock payment confirmation to SchoolPay gateway...');

    try {
      await sandboxConfirmSubscription(activeTxRef);
      setPollingStatusText('Verifying subscription activation...');

      let attempts = 0;
      pollingIntervalRef.current = window.setInterval(async () => {
        attempts++;
        try {
          const statusRes = await getSubscriptionPaymentStatus(activeTxRef);
          if (statusRes.data.data?.status === 'PAID') {
            if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
            if (pollingTimeoutRef.current) clearTimeout(pollingTimeoutRef.current);

            queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
            queryClient.invalidateQueries({ queryKey: ['admin-profile'] });
            queryClient.invalidateQueries({ queryKey: ['trial-status'] });

            navigate(
              `/admin/subscription/payment/result?txRef=${activeTxRef}&status=success`
            );
          }
        } catch {
          // Retry on next interval
        }

        if (attempts >= 15) {
          if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
          setPollingStatusText('Payment processed. Redirecting...');
          navigate(
            `/admin/subscription/payment/result?txRef=${activeTxRef}&status=success`
          );
        }
      }, 1500);

      pollingTimeoutRef.current = window.setTimeout(() => {
        if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
        navigate(
          `/admin/subscription/payment/result?txRef=${activeTxRef}&status=success`
        );
      }, 25000);
    } catch (err: unknown) {
      setIsConfirmingSandbox(false);
      showError(getErrorMessage(err));
    }
  };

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

  if (isSubLoading) {
    return (
      <div className="max-w-xl mx-auto space-y-4 py-6">
        <Skeleton variant="card" height="h-20" />
        <Skeleton variant="card" height="h-44" />
        <Skeleton variant="card" height="h-32" />
      </div>
    );
  }

  if (isError || !subscription) {
    return (
      <div className="max-w-xl mx-auto py-12 text-center space-y-4">
        <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto text-xl font-bold">
          !
        </div>
        <h2 className="text-lg font-bold text-gray-900">Subscription Invoice Not Found</h2>
        <p className="text-sm text-gray-500">
          Unable to retrieve your current school subscription details.
        </p>
        <Button variant="secondary" onClick={() => navigate('/admin/profile')}>
          Back to Profile
        </Button>
      </div>
    );
  }

  const isAlreadyPaid = subscription.status === 'PAID';

  return (
    <div className="max-w-xl mx-auto space-y-5 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => navigate('/admin/profile')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900 cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Profile
        </button>
        <h1 className="text-base font-bold text-gray-900">Pay Subscription</h1>
      </div>

      {/* Invoice Card */}
      <Card className="border-gray-200" padding="md">
        <div className="border-b border-gray-100 pb-3 mb-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold tracking-wider text-blue-600 uppercase">
              Official Invoice
            </span>
            <h2 className="text-base font-bold text-gray-900">
              SchoolPay Monthly Subscription
            </h2>
          </div>
          {subscription.status === 'PAID' ? (
            <Badge variant="success">PAID</Badge>
          ) : subscription.status === 'OVERDUE' ? (
            <Badge variant="error">OVERDUE</Badge>
          ) : (
            <Badge variant="warning">UNPAID</Badge>
          )}
        </div>

        <div className="space-y-2.5 text-sm">
          <div className="flex justify-between py-1 border-b border-gray-50">
            <span className="text-gray-500">Period</span>
            <span className="font-semibold text-gray-900">
              {subscription.billingPeriod || 'Current Month'}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-gray-50">
            <span className="text-gray-500">School</span>
            <span className="font-semibold text-gray-900">
              {subscription.schoolName || 'Your School'}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-gray-50">
            <span className="text-gray-500">Due Date</span>
            <span className="font-semibold text-gray-700">
              {formatDate(subscription.dueDate)}
            </span>
          </div>
          <div className="flex justify-between py-1 pt-2 items-baseline">
            <span className="text-sm font-semibold text-gray-700">Amount Due</span>
            <span className="text-xl font-black text-blue-600">
              ETB {formatCurrency(subscription.amount)}
            </span>
          </div>
        </div>
      </Card>

      {/* Pay To Account Info Card */}
      <Card className="border-gray-200 bg-slate-50" padding="md">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-lg shrink-0">
            🏛️
          </div>
          <div className="flex-1 text-xs">
            <p className="font-bold text-gray-900 uppercase tracking-wide">
              Pay Directly To
            </p>
            <p className="text-sm font-bold text-gray-800 mt-0.5">
              SchoolPay Ethiopia
            </p>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-gray-600">
              <div className="bg-white p-2 rounded border border-gray-200">
                <span className="font-semibold text-gray-700 block">Telebirr Merchant:</span>
                <span className="font-mono text-gray-900">+251 900 000 000</span>
              </div>
              <div className="bg-white p-2 rounded border border-gray-200">
                <span className="font-semibold text-gray-700 block">CBE Account:</span>
                <span className="font-mono text-gray-900">1000 2345 6789</span>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Select Payment Method */}
      {!isAlreadyPaid ? (
        <Card className="border-gray-200 space-y-4" padding="md">
          <div>
            <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
              Select Payment Method
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Choose your preferred mobile wallet or bank
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Chapa Hosted Checkout */}
            <button
              type="button"
              onClick={() => setPaymentMethod('CHAPA')}
              className={`p-3.5 rounded-xl border-2 text-left transition cursor-pointer flex flex-col justify-between ${
                paymentMethod === 'CHAPA'
                  ? 'border-emerald-600 bg-emerald-50/50 shadow-sm'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-black text-emerald-700 text-sm">Chapa</span>
                {paymentMethod === 'CHAPA' && (
                  <span className="w-2.5 h-2.5 bg-emerald-600 rounded-full" />
                )}
              </div>
              <div>
                <p className="text-xs font-bold text-gray-900">Chapa Checkout</p>
                <p className="text-[11px] text-gray-500">Telebirr, CBE, Cards &amp; Banks</p>
              </div>
            </button>

            {/* Telebirr */}
            <button
              type="button"
              onClick={() => setPaymentMethod('TELEBIRR')}
              className={`p-3.5 rounded-xl border-2 text-left transition cursor-pointer flex flex-col justify-between ${
                paymentMethod === 'TELEBIRR'
                  ? 'border-blue-600 bg-blue-50/50 shadow-sm'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-black text-blue-600 text-sm">telebirr</span>
                {paymentMethod === 'TELEBIRR' && (
                  <span className="w-2.5 h-2.5 bg-blue-600 rounded-full" />
                )}
              </div>
              <div>
                <p className="text-xs font-bold text-gray-900">Telebirr Wallet</p>
                <p className="text-[11px] text-gray-500">Instant digital debit</p>
              </div>
            </button>

            {/* CBE Birr */}
            <button
              type="button"
              onClick={() => setPaymentMethod('CBE')}
              className={`p-3.5 rounded-xl border-2 text-left transition cursor-pointer flex flex-col justify-between ${
                paymentMethod === 'CBE'
                  ? 'border-purple-600 bg-purple-50/50 shadow-sm'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-black text-purple-700 text-sm">CBE Birr</span>
                {paymentMethod === 'CBE' && (
                  <span className="w-2.5 h-2.5 bg-purple-600 rounded-full" />
                )}
              </div>
              <div>
                <p className="text-xs font-bold text-gray-900">CBE Birr App</p>
                <p className="text-[11px] text-gray-500">Commercial Bank of Ethiopia</p>
              </div>
            </button>
          </div>

          <div className="pt-2">
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full justify-center text-sm font-bold shadow-md"
              loading={initiateMutation.isPending}
              onClick={handleInitiatePayment}
            >
              Pay ETB {formatCurrency(subscription.amount)} with{' '}
              {paymentMethod === 'TELEBIRR' ? 'Telebirr' : 'CBE Birr'}
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="border-emerald-200 bg-emerald-50 text-center py-6" padding="md">
          <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-2xl font-bold mb-2">
            ✓
          </div>
          <h3 className="text-base font-bold text-emerald-900">Subscription Already Paid</h3>
          <p className="text-xs text-emerald-700 mt-1">
            Your SchoolPay platform access is fully active.
          </p>
          <div className="mt-4">
            <Button variant="secondary" size="sm" onClick={() => navigate('/admin/profile')}>
              Return to Profile
            </Button>
          </div>
        </Card>
      )}

      {/* Sandbox Simulation Modal (hidden in production builds) */}
      {!import.meta.env.PROD && (
      <Modal
        isOpen={sandboxModalOpen}
        onClose={() => {
          if (!isConfirmingSandbox) setSandboxModalOpen(false);
        }}
        title="SchoolPay Gateway (Sandbox Simulation)"
        size="md"
      >
        <div className="space-y-4 py-1">
          <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs p-3 rounded-lg flex items-start gap-2">
            <span className="text-amber-600 font-bold text-sm">ℹ️</span>
            <div>
              <p className="font-semibold">Developer Sandbox Mode Active</p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Simulating {paymentMethod === 'TELEBIRR' ? 'Telebirr' : 'CBE Birr'} payment
                to SchoolPay corporate account. No actual money will be transferred.
              </p>
            </div>
          </div>

          <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-gray-500">Transaction Ref:</span>
              <span className="font-mono font-bold text-gray-900">{activeTxRef}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Invoice Amount:</span>
              <span className="font-bold text-blue-600 text-sm">
                ETB {formatCurrency(subscription.amount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Payment Destination:</span>
              <span className="font-bold text-gray-800">SchoolPay Ethiopia Corp.</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Channel:</span>
              <span className="font-semibold text-gray-800">
                {paymentMethod === 'TELEBIRR' ? 'Telebirr H5 Checkout' : 'CBE Birr QR'}
              </span>
            </div>
          </div>

          {pollingStatusText && (
            <div className="text-center py-2 space-y-2">
              <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-semibold text-blue-700">{pollingStatusText}</p>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              className="w-1/2 justify-center"
              disabled={isConfirmingSandbox}
              onClick={() => setSandboxModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              className="w-1/2 justify-center"
              loading={isConfirmingSandbox}
              onClick={handleSandboxConfirm}
            >
              Simulate Payment
            </Button>
          </div>
        </div>
      </Modal>
      )}
    </div>
  );
};

export default SubscriptionPaymentPage;
