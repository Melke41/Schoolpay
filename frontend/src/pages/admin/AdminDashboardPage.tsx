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
import { Button, Badge, Card, Skeleton, EmptyState, QueryError, PaymentMethodBadge, BarChartIcon, FileTextIcon, BriefcaseIcon, CheckCircleIcon } from '../../components/common';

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
      <div className="bg-[#15151B] text-white text-xs rounded-xl py-2 px-3.5 shadow-floating border border-[#252526]">
        <p className="font-semibold text-slate-300">{monthFull}</p>
        <p className="font-bold text-[#20DC86] fintech-num mt-0.5">ETB {val}</p>
      </div>
    );
  }
  return null;
};

export const AdminDashboardPage = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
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
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Greeting & Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#15151B] tracking-tight">
            {greeting}, {user?.name || 'Administrator'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time multi-tenant fee ledger & student collections overview ({calendarType === 'ETHIOPIAN' ? 'Ethiopian Academic Calendar' : 'Gregorian'})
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

      {/* 4 Payoneer-Style KPI Balance Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="stat" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Collected This Month (Payoneer Royal Violet Gradient Accent) */}
          <div className="bg-gradient-to-br from-[#715CC6] via-[#5C42B3] to-[#46319B] text-white rounded-2xl p-5 shadow-floating border border-white/20 flex flex-col justify-between relative overflow-hidden">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-purple-100/90">
                  Collected This Month
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5 fintech-num tracking-tight">
                  ETB {Number(stats?.collectedThisMonth || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
              <span className="w-8 h-8 rounded-xl bg-white/20 text-white flex items-center justify-center text-xs font-bold border border-white/30 backdrop-blur-sm">
                ETB
              </span>
            </div>
            <p className="text-xs text-[#20DC86] font-medium mt-3 flex items-center gap-1.5">
              <span>✓</span>
              <span>{currentMonthName} Collection Hub</span>
            </p>
          </div>

          {/* Card 2: Total Enrollment */}
          <Card padding="md" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Total Students
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-[#15151B] mt-1.5 fintech-num tracking-tight">
                  {Number(stats?.totalStudents || 0).toLocaleString()}
                </p>
              </div>
              <span className="w-8 h-8 rounded-xl bg-[#F3F2F9] text-[#46319B] flex items-center justify-center border border-[#E1E7EC]">
                <BriefcaseIcon className="w-4 h-4 text-[#46319B]" />
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-3">Total registered enrollment</p>
          </Card>

          {/* Card 3: Active Students */}
          <Card padding="md" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Active Students
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-[#15C474] mt-1.5 fintech-num tracking-tight">
                  {Number(stats?.activeStudents || 0).toLocaleString()}
                </p>
              </div>
              <span className="w-8 h-8 rounded-xl bg-[#E8FBF2] text-[#15C474] flex items-center justify-center border border-[#B9F5D6]">
                <CheckCircleIcon className="w-4 h-4 text-[#15C474]" />
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-3">Currently attending campus</p>
          </Card>

          {/* Card 4: Unpaid Status */}
          <Card
            padding="md"
            className={`shadow-card flex flex-col justify-between ${
              unpaidCount > 0
                ? 'border-amber-200/90 bg-amber-50/40'
                : 'border-emerald-200/90 bg-emerald-50/40'
            }`}
          >
            <div className="flex justify-between items-start">
              <div>
                <p
                  className={`text-xs font-bold uppercase tracking-wider ${
                    unpaidCount > 0 ? 'text-amber-800' : 'text-emerald-800'
                  }`}
                >
                  Unpaid This Month
                </p>
                <p
                  className={`text-2xl sm:text-3xl font-extrabold mt-1.5 fintech-num tracking-tight ${
                    unpaidCount > 0 ? 'text-amber-950' : 'text-emerald-950'
                  }`}
                >
                  {unpaidCount} <span className="text-sm font-semibold">{unpaidCount === 1 ? 'student' : 'students'}</span>
                </p>
              </div>
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center text-base border ${
                  unpaidCount > 0
                    ? 'bg-[#FFF0EB] text-[#FF4800] border-[#FFD5C5]'
                    : 'bg-[#E8FBF2] text-[#15C474] border-[#B9F5D6]'
                }`}
              >
                {unpaidCount > 0 ? '⚠️' : '✓'}
              </span>
            </div>
            <p
              className={`text-xs mt-3 font-medium ${
                unpaidCount > 0 ? 'text-amber-700' : 'text-emerald-600'
              }`}
            >
              {unpaidCount > 0 ? 'Pending monthly fees' : 'All accounts settled'}
            </p>
          </Card>
        </div>
      )}

      {/* Bar Chart Section */}
      <Card variant="bento" padding="lg" className="border-[#E1E7EC] shadow-card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#15151B] tracking-tight">
              Collections Trend (Last 6 Months)
            </h2>
            <p className="text-xs text-slate-500">
              Monthly revenue collection progression in ETB
            </p>
          </div>
        </div>

        {isLoading ? (
          <Skeleton variant="card" height="h-[260px]" />
        ) : (
          <div className="w-full h-[260px] overflow-x-auto">
            <ResponsiveContainer width="100%" height={260} minWidth={300}>
              <BarChart
                data={stats?.last6MonthsTrend || []}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="monthName"
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  fontSize={12}
                  tick={{ fill: '#64748B' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={{ stroke: '#CBD5E1' }}
                  fontSize={12}
                  tick={{ fill: '#64748B' }}
                  tickFormatter={(val: number) => `ETB ${val.toLocaleString()}`}
                />
                <Tooltip content={<CustomChartTooltip />} />
                <Bar dataKey="totalCollected" fill="#46319B" radius={[6, 6, 0, 0]} maxBarSize={48} />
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
            <h2 className="text-base font-bold text-[#15151B] mb-1 tracking-tight">
              Fee Collection Breakdown — {currentMonthName}
            </h2>
            <p className="text-xs text-slate-500 mb-6">Proportion of tuition vs bus fees collected</p>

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
              <div className="space-y-6">
                {/* Tuition Row */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-semibold text-slate-700">Tuition Fees</span>
                    <span className="font-bold text-[#15151B] fintech-num">
                      ETB {Number(stats?.tuitionCollected || 0).toLocaleString()} ({tuitionPercent.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full h-3 bg-[#F3F2F9] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#46319B] to-[#715CC6] rounded-full transition-all duration-500"
                      style={{ width: `${tuitionPercent}%` }}
                    ></div>
                  </div>
                </div>

                {/* Bus Row */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-semibold text-slate-700">Bus Fees</span>
                    <span className="font-bold text-[#15151B] fintech-num">
                      ETB {Number(stats?.busCollected || 0).toLocaleString()} ({busPercent.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full h-3 bg-[#F3F2F9] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#20DC86] to-[#15C474] rounded-full transition-all duration-500"
                      style={{ width: `${busPercent}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 mt-6 flex items-center justify-between text-xs text-slate-500">
            <span>Total Collected This Month</span>
            <span className="font-bold text-[#15151B] text-sm fintech-num">
              ETB {Number(stats?.collectedThisMonth || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </Card>

        {/* Right Panel: Recent Payments (56px Rows) */}
        <Card variant="bento" padding="lg" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-base font-bold text-[#15151B] tracking-tight">Recent Payments</h2>
              <Link
                to="/admin/payments"
                className="text-xs font-bold text-[#46319B] hover:text-[#382580] transition"
              >
                View all payments &rarr;
              </Link>
            </div>
            <p className="text-xs text-slate-500 mb-4">Latest 5 payment transactions</p>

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
                    className="h-14 flex items-center justify-between hover:bg-[#F3F2F9]/80 px-2 rounded-xl transition-colors duration-150"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#15151B]">{p.studentName}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.feeTypeName} • <span className="text-slate-400">{formatDate(p.paidAt)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-xs font-bold text-[#15151B] fintech-num">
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
              ? 'bg-[#E8FBF2] border-[#B9F5D6]'
              : subscription.status === 'OVERDUE'
                ? 'bg-rose-50/50 border-rose-200/80'
                : 'bg-[#FFF0EB] border-[#FFD5C5]'
          }`}
        >
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
            <div>
              <p className="text-sm font-bold text-[#15151B]">
                SchoolPay Institutional License
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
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
                {subscription.status}
              </Badge>
              {subscription.status !== 'PAID' && (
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
