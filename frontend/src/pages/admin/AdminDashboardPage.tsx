import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getDashboardStats } from '../../api/dashboard';
import { downloadReceipt } from '../../api/payments';
import { getSchoolBranding } from '../../api/branding';
import { getCurrentAcademicPeriod } from '../../utils/calendar';
import { useAuthStore } from '../../store/authStore';
import { Link, useNavigate } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { getCurrentSubscription } from '../../api/subscriptions';
import type { MonthTrend, DashboardStatsResponse, RecentPayment } from '../../types';
import { Button, Badge, Card, Skeleton, EmptyState, QueryError, PaymentMethodBadge, BarChartIcon, FileTextIcon } from '../../components/common';

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    value?: number;
    payload: MonthTrend;
  }>;
  label?: string;
}

const CustomChartTooltip = ({ active, payload, label }: CustomTooltipProps) => {
  if (active && payload && payload.length) {
    const item = payload[0].payload;
    const monthFull = item?.year ? `${item.monthName} ${item.year}` : label;
    const val = Number(payload[0].value || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return (
      <div className="bg-[#15151B] text-white text-[18px] md:text-[16px] rounded-xl py-2.5 px-3.5 shadow-floating border border-[#4B4B53]">
        <p className="font-semibold text-[#E1E7EC]">{monthFull}</p>
        <p className="font-bold text-[#F3F2F9] fintech-num mt-0.5">ETB {val}</p>
      </div>
    );
  }
  return null;
};

export const AdminDashboardPage = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [months, setMonths] = useState(6);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const handleDownloadReceipt = async (paymentId: number) => {
    setDownloadingId(paymentId);
    try {
      await downloadReceipt(paymentId);
    } catch (error) {
      console.error('Failed to download receipt:', error);
    } finally {
      setDownloadingId(null);
    }
  };

  const { data: brandingData } = useQuery({
    queryKey: ['school-branding'],
    queryFn: getSchoolBranding,
  });
  const calendarType = brandingData?.data?.data?.calendarType || 'ETHIOPIAN';
  const currentPeriod = getCurrentAcademicPeriod(calendarType);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const currentMonthName = currentPeriod.monthNameEn;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: getDashboardStats,
    refetchInterval: 60000,
    retry: false,
  });

  const { data: subData } = useQuery({
    queryKey: ['current-subscription'],
    queryFn: getCurrentSubscription,
    staleTime: 5 * 60 * 1000,
  });

  const subscription = subData?.data?.data;
  const stats: DashboardStatsResponse | undefined = data?.data;

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  if (error) {
    return (
      <div className="max-w-7xl mx-auto py-6">
        <QueryError
          message="Could not load dashboard data. Please check your connection and try again."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const totalFeeCollected = Number(stats?.tuitionCollected || 0) + Number(stats?.busCollected || 0);
  const tuitionPercent = totalFeeCollected > 0 ? (Number(stats?.tuitionCollected || 0) / totalFeeCollected) * 100 : 0;
  const busPercent = totalFeeCollected > 0 ? (Number(stats?.busCollected || 0) / totalFeeCollected) * 100 : 0;
  const unpaidCount = Number(stats?.unpaidThisMonth || 0);

  return (
    <div className="overview max-w-7xl mx-auto space-y-6">
      {/* Top Greeting & Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#15151B] tracking-tight">
            Collections overview
          </h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
            {greeting}, {user?.name || 'Administrator'} · {calendarType === 'ETHIOPIAN' ? 'Ethiopian Calendar' : 'Gregorian Calendar'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="orange"
            size="md"
            iconArrow
            onClick={() => navigate('/admin/payments')}
            className="shadow-btn-orange font-bold rounded-full"
          >
            Record Payment
          </Button>
        </div>
      </div>

      {isLoading ? <Skeleton variant="stat" /> : (
        <section className="school-totals" aria-label="Monthly collections and enrollment">
          <Link to="/admin/payments" className="balance">
            <span>Collected this month</span>
            <strong>ETB {Number(stats?.collectedThisMonth ?? 0).toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}</strong>
            <span>{currentMonthName} · View payments →</span>
          </Link>
          <Link to="/admin/students">
            <span>Active students</span>
            <strong>{Number(stats?.activeStudents ?? 0).toLocaleString()}</strong>
            <span>Of {Number(stats?.totalStudents ?? 0).toLocaleString()} enrolled →</span>
          </Link>
          <Link to="/admin/students">
            <span>Unpaid this month</span>
            <strong className={unpaidCount ? 'text-orange-800' : 'text-teal-700'}>{unpaidCount}</strong>
            <span>{unpaidCount ? 'Review students' : 'All settled'} →</span>
          </Link>
        </section>
      )}

      {/* Bar Chart Section */}
      <Card variant="bento" padding="lg" className="border-[#E1E7EC] shadow-card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#15151B] tracking-tight">
              Collections trend
            </h2>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
              Monthly collections in ETB
            </p>
          </div>
          <select aria-label="Chart period" value={months} onChange={event => setMonths(Number(event.target.value))}>
            <option value={6}>6 months</option>
            <option value={3}>3 months</option>
          </select>
        </div>

        {isLoading ? (
          <Skeleton variant="card" height="h-[260px]" />
        ) : (
          <div className="w-full h-[280px] overflow-x-auto">
            <ResponsiveContainer width="100%" height={280} minWidth={0}>
              <BarChart
                data={stats?.last6MonthsTrend?.slice(-months) || []}
                margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E1E7EC" />
                <XAxis
                  dataKey="monthName"
                  tickLine={false}
                  axisLine={{ stroke: '#E1E7EC' }}
                  fontSize={16}
                  tick={{ fill: '#4B4B53', fontSize: 16 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={{ stroke: '#E1E7EC' }}
                  fontSize={16}
                  tick={{ fill: '#4B4B53', fontSize: 16 }}
                  tickFormatter={(val: number) => val.toLocaleString('en', {notation:'compact'})}
                />
                <Tooltip content={<CustomChartTooltip />} />
                <Bar isAnimationActive={false} dataKey="totalCollected" fill="#107974" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Fee Breakdown & Recent Payments (Split Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Panel: Fee Collection Breakdown */}
        <Card variant="bento" padding="lg" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#15151B] mb-1 tracking-tight">
              Fee Collection Breakdown — {currentMonthName}
            </h2>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-6">Tuition vs bus fees</p>

            {isLoading ? (
              <div className="space-y-4">
                <Skeleton variant="line" height="h-6" />
                <Skeleton variant="line" height="h-6" />
              </div>
            ) : totalFeeCollected === 0 ? (
              <EmptyState
                icon={<BarChartIcon className="w-8 h-8 text-[#46319B]" />}
                title="No collections this month"
                description="No payments recorded yet for the current month."
              />
            ) : (
              <div className="space-y-4">
                {/* Tuition Row */}
                <div className="p-4 rounded-xl bg-[#F4F6F8] border border-[#E1E7EC] flex items-center justify-between gap-4">
                  <div>
                    <span className="text-[18px] md:text-[16px] font-semibold text-[#15151B] block">Tuition Fees</span>
                    <span className="text-[18px] md:text-[16px] font-bold text-[#15151B] fintech-num">
                      ETB {Number(stats?.tuitionCollected || 0).toLocaleString()}
                    </span>
                  </div>
                  <span className="text-2xl font-extrabold text-[#46319B] fintech-num">
                    {tuitionPercent.toFixed(1)}%
                  </span>
                </div>

                {/* Bus Row */}
                <div className="p-4 rounded-xl bg-[#F4F6F8] border border-[#E1E7EC] flex items-center justify-between gap-4">
                  <div>
                    <span className="text-[18px] md:text-[16px] font-semibold text-[#15151B] block">Bus Fees</span>
                    <span className="text-[18px] md:text-[16px] font-bold text-[#15151B] fintech-num">
                      ETB {Number(stats?.busCollected || 0).toLocaleString()}
                    </span>
                  </div>
                  <span className="text-2xl font-extrabold text-[#C2410C] fintech-num">
                    {busPercent.toFixed(1)}%
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 mt-6 flex items-center justify-between text-[18px] md:text-[16px] text-[#4B4B53]">
            <span>Total Collected This Month</span>
            <span className="font-bold text-[#15151B] fintech-num">
              ETB {Number(stats?.collectedThisMonth || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </Card>

        {/* Right Panel: Recent Payments */}
        <Card variant="bento" padding="lg" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-lg font-bold text-[#15151B] tracking-tight">Recent Payments</h2>
              <Link
                to="/admin/payments"
                className="text-[18px] md:text-[16px] font-bold text-[#46319B] hover:text-[#382580] transition"
              >
                View all &rarr;
              </Link>
            </div>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-4">Latest 5 transactions</p>

            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Skeleton key={n} variant="line" height="h-12" />
                ))}
              </div>
            ) : (stats?.recentPayments || []).length === 0 ? (
              <EmptyState
                icon={<FileTextIcon className="w-8 h-8 text-[#46319B]" />}
                title="No recent payments"
                description="No payments have been recorded yet."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {(stats?.recentPayments || []).map((p: RecentPayment) => (
                  <div
                    key={p.id}
                    className="min-h-[60px] py-2 flex items-center justify-between hover:bg-[#F3F2F9]/80 px-2 rounded-xl transition-colors duration-150"
                  >
                    <div>
                      <p className="text-[18px] md:text-[16px] font-bold text-[#15151B]">{p.studentName}</p>
                      <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                        {p.feeTypeName} • <span>{formatDate(p.paidAt)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-[18px] md:text-[16px] font-bold text-[#15151B] fintech-num">
                          ETB {Number(p.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                        <PaymentMethodBadge method={p.paymentMethod} />
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDownloadReceipt(p.id)}
                        disabled={downloadingId === p.id}
                        loading={downloadingId === p.id}
                        className="text-[#46319B] hover:text-[#382580] font-semibold"
                      >
                        Receipt
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Subscription Status Widget */}
      {subscription && (
        <div
          className={`rounded-2xl p-5 border shadow-card transition-all ${
            subscription.status === 'PAID'
              ? 'bg-[#F3F2F9] border-[#46319B]/20'
              : 'bg-[#FFF0EB] border-[#C2410C]/30'
          }`}
        >
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
            <div>
              <p className="text-[18px] md:text-[16px] font-bold text-[#15151B]">
                SchoolPay Institutional License
              </p>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                Billing Cycle: {subscription.billingPeriod}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Badge
                variant={
                  subscription.status === 'PAID'
                    ? 'success'
                    : subscription.status === 'OVERDUE'
                      ? 'error'
                      : 'warning'
                }
                size="md"
                dot
              >
                {subscription.status === 'NOT_ISSUED' ? 'No invoice issued' : subscription.status}
              </Badge>
              {subscription.id && ['UNPAID','OVERDUE'].includes(subscription.status) && (
                <Button
                  variant="orange"
                  size="sm"
                  onClick={() =>
                    navigate(
                      `/admin/subscription/pay?subscriptionId=${subscription.id}`
                    )
                  }
                  className="font-bold shadow-btn-orange rounded-full"
                >
                  Pay ETB {subscription.amount?.toLocaleString()} →
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboardPage;
