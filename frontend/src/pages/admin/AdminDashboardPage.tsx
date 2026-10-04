import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getDashboardStats } from '../../api/dashboard';
import { downloadReceipt } from '../../api/payments';
import { useAuthStore } from '../../store/authStore';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { MonthTrend, DashboardStatsResponse, RecentPayment } from '../../types';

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

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const currentMonthName = new Date().toLocaleString('en-US', { month: 'long' });

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: getDashboardStats,
    refetchInterval: 60000,
  });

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
      <div className="p-6 max-w-7xl mx-auto">
        <div className="bg-red-50 border border-red-200 text-red-700 p-6 rounded-xl shadow-xs text-center">
          <p className="font-semibold text-lg">Could not load dashboard data. Please refresh the page.</p>
          <p className="text-sm mt-1 text-red-500">Please check your network connection and try again.</p>
        </div>
      </div>
    );
  }

  const totalFeeCollected = Number(stats?.tuitionCollected || 0) + Number(stats?.busCollected || 0);
  const tuitionPercent = totalFeeCollected > 0 ? (Number(stats?.tuitionCollected || 0) / totalFeeCollected) * 100 : 0;
  const busPercent = totalFeeCollected > 0 ? (Number(stats?.busCollected || 0) / totalFeeCollected) * 100 : 0;
  const unpaidCount = Number(stats?.unpaidThisMonth || 0);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {greeting}, {user?.name || 'Administrator'}
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Here is an overview of your school&apos;s collections and student activities</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/admin/payments"
            className="px-4 py-2 bg-[#1A56DB] hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition shadow-xs flex items-center gap-1.5"
          >
            <span>+</span> Record Payment
          </Link>
        </div>
      </div>

      {/* 4 Stat Cards */}
      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs animate-pulse">
              <div className="h-3.5 bg-gray-200 rounded w-24 mb-3"></div>
              <div className="h-7 bg-gray-200 rounded w-16 mb-2"></div>
              <div className="h-3 bg-gray-100 rounded w-20"></div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Students - Blue */}
          <div className="bg-blue-50/70 p-5 rounded-xl border border-blue-100 shadow-xs">
            <p className="text-xs font-semibold text-blue-800 uppercase tracking-wider">Total Students</p>
            <p className="text-2xl sm:text-3xl font-bold text-blue-950 mt-1">
              {Number(stats?.totalStudents || 0).toLocaleString()}
            </p>
            <p className="text-xs text-blue-600/90 mt-1">Total enrollment</p>
          </div>

          {/* Active Students - Green */}
          <div className="bg-emerald-50/70 p-5 rounded-xl border border-emerald-100 shadow-xs">
            <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">Active Students</p>
            <p className="text-2xl sm:text-3xl font-bold text-emerald-950 mt-1">
              {Number(stats?.activeStudents || 0).toLocaleString()}
            </p>
            <p className="text-xs text-emerald-600/90 mt-1">Currently attending</p>
          </div>

          {/* Collected This Month - Accent */}
          <div className="bg-indigo-50/70 p-5 rounded-xl border border-indigo-100 shadow-xs">
            <p className="text-xs font-semibold text-indigo-800 uppercase tracking-wider">Collected This Month</p>
            <p className="text-2xl sm:text-3xl font-bold text-indigo-950 mt-1">
              ETB {Number(stats?.collectedThisMonth || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-indigo-600/90 mt-1">{currentMonthName} collection</p>
          </div>

          {/* Unpaid This Month - Amber if > 0, Green if 0 */}
          <div
            className={`p-5 rounded-xl border shadow-xs ${
              unpaidCount > 0
                ? 'bg-amber-50/80 border-amber-200'
                : 'bg-emerald-50/70 border-emerald-100'
            }`}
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
          </div>
        </div>
      )}

      {/* Bar Chart Section */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-gray-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Collections Trend (Last 6 Months)</h2>
            <p className="text-xs text-gray-500">Monthly revenue collection trajectory in ETB</p>
          </div>
        </div>

        {isLoading ? (
          <div className="h-[260px] w-full bg-gray-100 rounded-lg animate-pulse"></div>
        ) : (
          <div className="w-full h-[260px]">
            <ResponsiveContainer width="100%" height={260}>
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
      </div>

      {/* Fee Breakdown & Recent Payments (Split Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Panel: Fee Collection Breakdown */}
        <div className="bg-white p-5 sm:p-6 rounded-xl border border-gray-200 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900 mb-1">
              Fee Collection Breakdown — {currentMonthName}
            </h2>
            <p className="text-xs text-gray-500 mb-5">Proportion of tuition vs bus fees collected</p>

            {isLoading ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-full"></div>
                <div className="h-4 bg-gray-200 rounded w-full"></div>
              </div>
            ) : totalFeeCollected === 0 ? (
              <div className="py-12 text-center text-gray-400 text-sm">
                No payments recorded yet
              </div>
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
        </div>

        {/* Right Panel: Recent Payments */}
        <div className="bg-white p-5 sm:p-6 rounded-xl border border-gray-200 shadow-xs flex flex-col justify-between">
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
              <div className="space-y-3 animate-pulse">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className="h-10 bg-gray-100 rounded-lg"></div>
                ))}
              </div>
            ) : (stats?.recentPayments || []).length === 0 ? (
              <div className="py-12 text-center text-gray-400 text-sm">
                No payments recorded yet
              </div>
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
                        <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded">
                          {p.paymentMethod}
                        </span>
                      </div>
                      <button
                        onClick={() => handleDownloadReceipt(p.id)}
                        disabled={downloadingId === p.id}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-50 disabled:cursor-not-allowed px-1.5 py-1 rounded hover:bg-blue-50 transition"
                      >
                        {downloadingId === p.id ? '...' : 'Receipt'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
