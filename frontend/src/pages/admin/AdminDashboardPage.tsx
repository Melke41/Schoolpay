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
import { Button, Badge, Card, Skeleton, EmptyState, QueryError, PaymentMethodBadge } from '../../components/common';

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
    const val = Number(payload[0].value || 0).toLocaleString();
    return (
      <div className="bg-gray-900 text-white text-xs rounded-lg py-1.5 px-3 shadow-md border border-gray-800">
        <p className="font-medium">{monthFull} — ETB {val}</p>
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

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <Skeleton key={i} variant="stat" />
          ))}
        </div>

        {/* Chart area */}
        <div className="bg-white rounded-xl border border-gray-100 p-4 animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-40 mb-4" />
          <div className="h-48 bg-gray-100 rounded-lg" />
        </div>

        {/* Recent payments */}
        <div className="bg-white rounded-xl border border-gray-100 p-4">
          <div className="h-4 bg-gray-200 rounded w-36 mb-4 animate-pulse" />
          <Skeleton variant="table" rows={5} />
        </div>
      </div>
    );
  }

  const totalFeeCollected = Number(stats?.tuitionCollected || 0) + Number(stats?.busCollected || 0);
  const tuitionPercent = totalFeeCollected > 0 ? (Number(stats?.tuitionCollected || 0) / totalFeeCollected) * 100 : 0;
  const busPercent = totalFeeCollected > 0 ? (Number(stats?.busCollected || 0) / totalFeeCollected) * 100 : 0;
  const unpaidCount = Number(stats?.unpaidThisMonth || 0);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            {greeting}, {user?.name || 'Administrator'}
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Here is an overview of your school&apos;s collections and student activities
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="md"
            onClick={() => navigate('/admin/payments')}
          >
            <span>+</span> Record Payment
          </Button>
        </div>
      </div>

      {/* 4 Stat Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="card" height="h-28" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Students - Blue */}
          <Card className="bg-blue-50/70 border-blue-100" padding="sm">
            <p className="text-xs font-semibold text-blue-800 uppercase tracking-wider">Total Students</p>
            <p className="text-2xl sm:text-3xl font-bold text-blue-950 mt-1">
              {Number(stats?.totalStudents || 0).toLocaleString()}
            </p>
            <p className="text-xs text-blue-600/90 mt-1">Total enrollment</p>
          </Card>

          {/* Active Students - Green */}
          <Card className="bg-emerald-50/70 border-emerald-100" padding="sm">
            <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">Active Students</p>
            <p className="text-2xl sm:text-3xl font-bold text-emerald-950 mt-1">
              {Number(stats?.activeStudents || 0).toLocaleString()}
            </p>
            <p className="text-xs text-emerald-600/90 mt-1">Currently attending</p>
          </Card>

          {/* Collected This Month - Accent */}
          <Card className="bg-indigo-50/70 border-indigo-100" padding="sm">
            <p className="text-xs font-semibold text-indigo-800 uppercase tracking-wider">Collected This Month</p>
            <p className="text-2xl sm:text-3xl font-bold text-indigo-950 mt-1">
              ETB {Number(stats?.collectedThisMonth || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-indigo-600/90 mt-1">{currentMonthName} collection</p>
          </Card>

          {/* Unpaid This Month - Amber if > 0, Green if 0 */}
          <Card
            className={`${
              unpaidCount > 0
                ? 'bg-amber-50/80 border-amber-200'
                : 'bg-emerald-50/70 border-emerald-100'
            }`}
            padding="sm"
          >
            <p
              className={`text-xs font-semibold uppercase tracking-wider ${
                unpaidCount > 0 ? 'text-amber-800' : 'text-emerald-800'
              }`}
            >
              Unpaid This Month
            </p>
            <p
              className={`text-2xl sm:text-3xl font-bold mt-1 ${
                unpaidCount > 0 ? 'text-amber-950' : 'text-emerald-950'
              }`}
            >
              {unpaidCount} {unpaidCount === 1 ? 'student' : 'students'}
            </p>
            <p
              className={`text-xs mt-1 ${
                unpaidCount > 0 ? 'text-amber-700/90' : 'text-emerald-600/90'
              }`}
            >
              {unpaidCount > 0 ? 'Pending monthly fees' : 'All fees settled'}
            </p>
          </Card>
        </div>
      )}

      {/* Bar Chart Section */}
      <Card className="border-gray-200 space-y-4" padding="md">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Collections Trend (Last 6 Months)</h2>
            <p className="text-xs text-gray-500">Monthly revenue collection trajectory in ETB</p>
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
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis
                  dataKey="monthName"
                  tickLine={false}
                  axisLine={{ stroke: '#e5e7eb' }}
                  fontSize={12}
                  tick={{ fill: '#6b7280' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={{ stroke: '#e5e7eb' }}
                  fontSize={12}
                  tick={{ fill: '#6b7280' }}
                  tickFormatter={(val: number) => `ETB ${val.toLocaleString()}`}
                />
                <Tooltip content={<CustomChartTooltip />} />
                <Bar dataKey="totalCollected" fill="#1A56DB" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Fee Breakdown & Recent Payments (Split Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Panel: Fee Collection Breakdown */}
        <Card className="border-gray-200 flex flex-col justify-between" padding="md">
          <div>
            <h2 className="text-base font-semibold text-gray-900 mb-1">
              Fee Collection Breakdown — {currentMonthName}
            </h2>
            <p className="text-xs text-gray-500 mb-5">Proportion of tuition vs bus fees collected</p>

            {isLoading ? (
              <div className="space-y-4">
                <Skeleton variant="line" height="h-6" />
                <Skeleton variant="line" height="h-6" />
              </div>
            ) : totalFeeCollected === 0 ? (
              <EmptyState
                icon="📊"
                title="No collections this month"
                description="No payments recorded yet for the current month."
              />
            ) : (
              <div className="space-y-5">
                {/* Tuition Row */}
                <div>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-medium text-gray-700">Tuition Fees</span>
                    <span className="font-semibold text-gray-900">
                      ETB {Number(stats?.tuitionCollected || 0).toLocaleString()} ({tuitionPercent.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all duration-500"
                      style={{ width: `${tuitionPercent}%` }}
                    ></div>
                  </div>
                </div>

                {/* Bus Row */}
                <div>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-medium text-gray-700">Bus Fees</span>
                    <span className="font-semibold text-gray-900">
                      ETB {Number(stats?.busCollected || 0).toLocaleString()} ({busPercent.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                      style={{ width: `${busPercent}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-gray-100 mt-6 flex items-center justify-between text-xs text-gray-500">
            <span>Total Collected This Month</span>
            <span className="font-bold text-gray-900 text-sm">
              ETB {Number(stats?.collectedThisMonth || 0).toLocaleString()}
            </span>
          </div>
        </Card>

        {/* Right Panel: Recent Payments */}
        <Card className="border-gray-200 flex flex-col justify-between" padding="md">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-base font-semibold text-gray-900">Recent Payments</h2>
              <Link
                to="/admin/payments"
                className="text-xs font-semibold text-[#1A56DB] hover:text-blue-800 transition"
              >
                View all payments &rarr;
              </Link>
            </div>
            <p className="text-xs text-gray-500 mb-4">Latest 5 payment transactions</p>

            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Skeleton key={n} variant="line" height="h-10" />
                ))}
              </div>
            ) : (stats?.recentPayments || []).length === 0 ? (
              <EmptyState
                icon="📋"
                title="No recent payments"
                description="No payments have been recorded yet."
              />
            ) : (
              <div className="divide-y divide-gray-100">
                {(stats?.recentPayments || []).map((p: RecentPayment) => (
                  <div key={p.id} className="py-3 flex items-center justify-between hover:bg-gray-50/50 px-1 rounded-md transition">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{p.studentName}</p>
                      <p className="text-xs text-gray-500">
                        {p.feeTypeName} • <span className="text-gray-400">{formatDate(p.paidAt)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-sm font-bold text-gray-900">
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
                        className="text-blue-600 hover:text-blue-800"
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
          className={`rounded-xl p-4 border ${
            subscription.status === 'PAID'
              ? 'bg-green-50 border-green-200'
              : subscription.status === 'OVERDUE'
                ? 'bg-red-50 border-red-200'
                : 'bg-amber-50 border-amber-200'
          }`}
        >
          <div className="flex justify-between items-center">
            <div>
              <p className="text-sm font-medium text-gray-800">
                SchoolPay Subscription
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {subscription.billingPeriod}
              </p>
            </div>
            <div className="text-right">
              <Badge
                variant={
                  subscription.status === 'PAID'
                    ? 'success'
                    : subscription.status === 'OVERDUE'
                      ? 'error'
                      : 'warning'
                }
              >
                {subscription.status}
              </Badge>
              {subscription.status !== 'PAID' && (
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/admin/subscription/pay?subscriptionId=${subscription.id}`
                    )
                  }
                  className="block mt-1 text-xs text-blue-600 hover:underline cursor-pointer"
                >
                  Pay ETB {subscription.amount?.toLocaleString()} →
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboardPage;
