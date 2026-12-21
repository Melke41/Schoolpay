import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getCurrentSubscription } from '../../api/subscriptions';
import {
  getSubscriptionHistory,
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

  const current = subResponse?.data?.data;
  const differentInvoice = paramSubId != null && current?.id !== paramSubId;
  const history = useQuery({
    queryKey: ['subscription-history'], queryFn: getSubscriptionHistory,
    enabled: differentInvoice && !!current && current.status !== 'TRIAL',
  });
  const subscription = differentInvoice && current?.status !== 'TRIAL'
    ? history.data?.data.data?.find(item => item.id === paramSubId) : current;
  const targetSubId = subscription?.id;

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
              `/admin/subscription/payment/result?txRef=${encodeURIComponent(activeTxRef)}`
            );
          }
        } catch {
          // Retry on next interval
        }

        if (attempts >= 15) {
          if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
          setPollingStatusText('Checking payment status…');
          navigate(
            `/admin/subscription/payment/result?txRef=${encodeURIComponent(activeTxRef)}`
          );
        }
      }, 1500);

      pollingTimeoutRef.current = window.setTimeout(() => {
        if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
        navigate(
          `/admin/subscription/payment/result?txRef=${encodeURIComponent(activeTxRef)}`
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

  if (isSubLoading || (differentInvoice && history.isLoading)) {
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
        <div className="w-12 h-12 bg-[#FFF0EB] text-[#9A3412] rounded-full flex items-center justify-center mx-auto text-xl font-bold">
          !
        </div>
        <h2 className="text-lg font-bold text-gray-900">Subscription Invoice Not Found</h2>
        <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
          Unable to retrieve your current school subscription details.
        </p>
        <Button variant="secondary" onClick={() => navigate('/admin/profile')}>
          Back to Profile
        </Button>
      </div>
    );
  }

  if (!subscription.id || subscription.status === 'TRIAL' || subscription.status === 'NOT_ISSUED') {
    return <Card><h2 className="font-bold">{subscription.status === 'TRIAL' ? 'Free trial in progress' : 'No invoice issued'}</h2>
      <p>There is no payment due for this period.</p>
      <Button onClick={() => navigate('/admin/profile')}>Back to profile</Button></Card>;
  }
  const isAlreadyPaid = subscription.status === 'PAID';
  const methodLabel =
    paymentMethod === 'CHAPA' ? 'Chapa' : paymentMethod === 'TELEBIRR' ? 'Telebirr' : 'CBE Birr';

  return (
    <div className="max-w-xl mx-auto space-y-5 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => navigate('/admin/profile')}
          className="inline-flex items-center gap-1.5 text-[18px] md:text-[16px] font-semibold text-[#4B4B53] hover:text-gray-900 cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Profile
        </button>
        <h1 className="text-lg font-bold text-gray-900">Pay Subscription</h1>
      </div>

      {/* Invoice Card */}
      <Card className="border-gray-200" padding="md">
        <div className="border-b border-gray-100 pb-3 mb-4 flex items-center justify-between">
          <div>
            <span className="text-[18px] md:text-[16px] font-bold tracking-wider text-[#46319B] uppercase">
              Subscription invoice
            </span>
            <h2 className="text-lg font-bold text-gray-900">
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

        {subscription.activeStudents != null && (
          <p className="mb-3 text-slate-700">{subscription.activeStudents} active students at issue · ETB {subscription.monthlyRate?.toLocaleString()} per month · Service from {subscription.serviceFrom}</p>
        )}
        <div className="space-y-2.5 text-[18px] md:text-[16px]">
          <div className="flex justify-between py-1 border-b border-gray-50">
            <span className="text-[#4B4B53]">Period</span>
            <span className="font-semibold text-gray-900">
              {subscription.billingPeriod || 'Current Month'}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-gray-50">
            <span className="text-[#4B4B53]">School</span>
            <span className="font-semibold text-gray-900">
              {subscription.schoolName || 'Your School'}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-gray-50">
            <span className="text-[#4B4B53]">Due Date</span>
            <span className="font-semibold text-gray-800">
              {formatDate(subscription.dueDate)}
            </span>
          </div>
          <div className="flex justify-between py-1 pt-2 items-baseline">
            <span className="text-[18px] md:text-[16px] font-semibold text-[#15151B]">Amount Due</span>
            <span className="text-xl font-black text-[#46319B]">
              ETB {formatCurrency(subscription.amount)}
            </span>
          </div>
        </div>
      </Card>

      {/* Pay To Account Info Card */}
      <Card className="border-[#E1E7EC] bg-[#F4F6F8]" padding="md">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F3F2F9] text-[#46319B] flex items-center justify-center font-bold text-lg shrink-0">
            🏛️
          </div>
          <div className="flex-1 text-[18px] md:text-[16px]">
            <p className="font-bold text-gray-900 uppercase tracking-wide">
              Pay Directly To
            </p>
            <p className="font-bold text-gray-800 mt-0.5">
              SchoolPay Ethiopia
            </p>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#4B4B53]">
              <div className="bg-white p-2 rounded border border-gray-200">
                <span className="font-semibold text-gray-800 block">Telebirr Merchant:</span>
                <span className="font-mono text-gray-900">+251 900 000 000</span>
              </div>
              <div className="bg-white p-2 rounded border border-gray-200">
                <span className="font-semibold text-gray-800 block">CBE Account:</span>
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
            <h3 className="text-[18px] md:text-[16px] font-bold text-gray-800 uppercase tracking-wider">
              Select Payment Method
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Chapa Hosted Checkout */}
            <button
              type="button"
              onClick={() => setPaymentMethod('CHAPA')}
              className={`p-3.5 rounded-xl border-2 text-left transition cursor-pointer flex flex-col justify-between ${
                paymentMethod === 'CHAPA'
                  ? 'border-[#46319B] bg-[#F3F2F9] shadow-sm'
                  : 'border-[#E1E7EC] hover:border-[#4B4B53] bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-black text-[#46319B] text-[18px] md:text-[16px]">Chapa</span>
                {paymentMethod === 'CHAPA' && (
                  <span className="w-2.5 h-2.5 bg-[#46319B] rounded-full" />
                )}
              </div>
              <div>
                <p className="text-[18px] md:text-[16px] font-bold text-[#15151B]">Chapa Checkout</p>
              </div>
            </button>

            {/* Telebirr */}
            <button
              type="button"
              onClick={() => setPaymentMethod('TELEBIRR')}
              className={`p-3.5 rounded-xl border-2 text-left transition cursor-pointer flex flex-col justify-between ${
                paymentMethod === 'TELEBIRR'
                  ? 'border-[#46319B] bg-[#F3F2F9] shadow-sm'
                  : 'border-[#E1E7EC] hover:border-[#4B4B53] bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-black text-[#46319B] text-[18px] md:text-[16px]">telebirr</span>
                {paymentMethod === 'TELEBIRR' && (
                  <span className="w-2.5 h-2.5 bg-[#46319B] rounded-full" />
                )}
              </div>
              <div>
                <p className="text-[18px] md:text-[16px] font-bold text-[#15151B]">Telebirr Wallet</p>
              </div>
            </button>

            {/* CBE Birr */}
            <button
              type="button"
              onClick={() => setPaymentMethod('CBE')}
              className={`p-3.5 rounded-xl border-2 text-left transition cursor-pointer flex flex-col justify-between ${
                paymentMethod === 'CBE'
                  ? 'border-[#46319B] bg-[#F3F2F9] shadow-sm'
                  : 'border-[#E1E7EC] hover:border-[#4B4B53] bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-black text-[#46319B] text-[18px] md:text-[16px]">CBE Birr</span>
                {paymentMethod === 'CBE' && (
                  <span className="w-2.5 h-2.5 bg-[#46319B] rounded-full" />
                )}
              </div>
              <div>
                <p className="text-[18px] md:text-[16px] font-bold text-[#15151B]">CBE Birr App</p>
              </div>
            </button>
          </div>

          <div className="pt-2">
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full justify-center text-[18px] md:text-[16px] font-bold shadow-md"
              loading={initiateMutation.isPending}
              onClick={handleInitiatePayment}
            >
              Pay ETB {formatCurrency(subscription.amount)} with {methodLabel}
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="border-[#46319B]/20 bg-[#F3F2F9] text-center py-6" padding="md">
          <div className="w-12 h-12 bg-white text-[#46319B] rounded-full flex items-center justify-center mx-auto text-2xl font-bold mb-2">
            ✓
          </div>
          <h3 className="text-lg font-bold text-[#2A1B66]">Subscription Already Paid</h3>
          <p className="text-[18px] md:text-[16px] text-[#46319B] mt-1">
            Your SchoolPay platform access is active.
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
          <div className="bg-[#FFF0EB] border border-[#C2410C]/30 text-[#9A3412] text-[18px] md:text-[16px] p-3 rounded-lg flex items-start gap-2">
            <span className="text-[#9A3412] font-bold text-lg">ℹ️</span>
            <div>
              <p className="font-semibold">Developer Sandbox Mode Active</p>
              <p className="text-[18px] md:text-[16px] text-[#9A3412] mt-0.5">
                Simulating {methodLabel} payment to SchoolPay corporate account.
              </p>
            </div>
          </div>

          <div className="bg-[#F4F6F8] rounded-xl p-4 border border-[#E1E7EC] space-y-2 text-[18px] md:text-[16px]">
            <div className="flex justify-between">
              <span className="text-[#4B4B53]">Transaction Ref:</span>
              <span className="font-mono font-bold text-[#15151B]">{activeTxRef}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4B4B53]">Invoice Amount:</span>
              <span className="font-bold text-[#46319B]">
                ETB {formatCurrency(subscription.amount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4B4B53]">Payment Destination:</span>
              <span className="font-bold text-[#15151B]">SchoolPay Ethiopia Corp.</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4B4B53]">Channel:</span>
              <span className="font-semibold text-[#15151B]">
                {paymentMethod === 'CHAPA'
                  ? 'Chapa Hosted Checkout'
                  : paymentMethod === 'TELEBIRR'
                  ? 'Telebirr H5 Checkout'
                  : 'CBE Birr QR'}
              </span>
            </div>
          </div>

          {pollingStatusText && (
            <div className="text-center py-2 space-y-2">
              <div className="w-6 h-6 border-2 border-[#46319B] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-[18px] md:text-[16px] font-semibold text-[#46319B]">{pollingStatusText}</p>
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
