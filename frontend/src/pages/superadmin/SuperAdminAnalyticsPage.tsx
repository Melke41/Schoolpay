import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { getSystemAnalytics } from '../../api/analytics';
import { Card, Badge, Skeleton, QueryError } from '../../components/common';

export const SuperAdminAnalyticsPage = () => {
  const [year, setYear] = useState<number>(new Date().getFullYear());

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['system-analytics', year],
    queryFn: () => getSystemAnalytics(year),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const analytics = data?.data?.data;

  const getStatusBadge = (status: string) => {
    switch (status?.toUpperCase()) {
      case 'ACTIVE':
        return <Badge variant="success">ACTIVE</Badge>;
      case 'TRIAL':
        return <Badge variant="info">TRIAL</Badge>;
      case 'INACTIVE':
        return <Badge variant="error">INACTIVE</Badge>;
      default:
        return <Badge variant="neutral">{status || 'UNKNOWN'}</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-44" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <QueryError
          message="Failed to load system analytics"
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const inactiveCount = Math.max(
    0,
    analytics.totalSchools - analytics.activeSchoolsCount - analytics.trialSchoolsCount
  );

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header with Year Switcher */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">System Analytics</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
            Cross-tenant payment throughput and subscription revenue
          </p>
        </div>

        {/* Year Switcher */}
        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-200 shadow-xs">
          <button
            type="button"
            onClick={() => setYear((prev) => prev - 1)}
            className="px-2.5 py-1 text-[18px] md:text-[16px] font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded transition"
            title="Previous year"
          >
            ← {year - 1}
          </button>
          <span className="font-semibold text-[18px] md:text-[16px] text-[#46319B] px-2 py-0.5 bg-[#F3F2F9] rounded">
            {year}
          </span>
          <button
            type="button"
            onClick={() => setYear((prev) => prev + 1)}
            className="px-2.5 py-1 text-[18px] md:text-[16px] font-medium text-[#4B4B53] hover:text-[#15151B] hover:bg-[#F4F6F8] rounded transition"
            title="Next year"
          >
            {year + 1} →
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Schools */}
        <Card className="p-5 border-l-4 border-l-[#46319B]">
          <p className="text-[18px] md:text-[16px] font-medium text-[#4B4B53] uppercase tracking-wider">
            Total Schools
          </p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-extrabold text-[#15151B]">
              {analytics.totalSchools}
            </span>
            <span className="text-[18px] md:text-[16px] font-medium text-[#46319B] bg-[#F3F2F9] px-2.5 py-0.5 rounded">
              Platform
            </span>
          </div>
        </Card>

        {/* Card 2: Students */}
        <Card className="p-5 border-l-4 border-l-[#46319B]">
          <p className="text-[18px] md:text-[16px] font-medium text-[#4B4B53] uppercase tracking-wider">
            Total Students
          </p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-extrabold text-[#15151B]">
              {analytics.totalStudents}
            </span>
            <span className="text-[18px] md:text-[16px] font-medium text-[#46319B] bg-[#F3F2F9] px-2.5 py-0.5 rounded">
              Active
            </span>
          </div>
        </Card>

        {/* Card 3: Payment Volume */}
        <Card className="p-5 border-l-4 border-l-[#46319B]">
          <p className="text-[18px] md:text-[16px] font-medium text-[#4B4B53] uppercase tracking-wider">
            Payment Volume
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-[#15151B] truncate">
              ETB {analytics.totalVolumeThisYear.toLocaleString()}
            </span>
          </div>
          <p className="mt-2 text-[18px] md:text-[16px] text-[#4B4B53]">
            {analytics.totalPaymentsThisYear} payments ({year})
          </p>
        </Card>

        {/* Card 4: Subscription Revenue */}
        <Card className="p-5 border-l-4 border-l-[#C2410C]">
          <p className="text-[18px] md:text-[16px] font-medium text-[#4B4B53] uppercase tracking-wider">
            Subscription Revenue
          </p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-extrabold text-[#15151B] truncate">
              ETB {analytics.totalRevenueThisYear.toLocaleString()}
            </span>
            <span className="text-[18px] md:text-[16px] font-medium text-[#9A3412] bg-[#FFF0EB] px-2.5 py-0.5 rounded">
              SaaS
            </span>
          </div>
        </Card>
      </div>

      {/* System Monthly Payment Volume Chart */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-2">
          <div>
            <h2 className="text-xl font-semibold text-[#15151B]">
              System Monthly Payment Volume ({year})
            </h2>
          </div>
          <div className="flex items-center gap-1.5 text-[18px] md:text-[16px] text-[#4B4B53]">
            <span className="w-3 h-3 rounded-full bg-[#46319B] inline-block" />
            <span>Volume (ETB)</span>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={analytics.systemMonthlyTrend}
              margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="colorSysVolume" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#46319B" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#46319B" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E1E7EC" />
              <XAxis
                dataKey="monthName"
                tickFormatter={(v: string) => (v ? v.substring(0, 3) : '')}
                tick={{ fontSize: 16, fill: '#4B4B53' }}
                axisLine={{ stroke: '#E1E7EC' }}
              />
              <YAxis
                tick={{ fontSize: 16, fill: '#4B4B53' }}
                axisLine={{ stroke: '#E1E7EC' }}
                tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)}
              />
              <Tooltip
                formatter={(v, name) => {
                  const numVal = Number(v) || 0;
                  const isCollected = name === 'totalCollected';
                  return [
                    isCollected
                      ? `ETB ${numVal.toLocaleString()}`
                      : `${numVal.toFixed(1)}%`,
                    isCollected ? 'Payment Volume' : 'Collection Rate',
                  ];
                }}
                labelFormatter={(label) => `${String(label)} ${year}`}
                contentStyle={{
                  backgroundColor: '#15151B',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#FFFFFF',
                  fontSize: '16px',
                }}
              />
              <Area
                type="monotone"
                dataKey="totalCollected"
                stroke="#46319B"
                fill="url(#colorSysVolume)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#46319B' }}
                activeDot={{ r: 5, fill: '#C2410C' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Top Performing Schools Table */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-2">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Top Performing Schools ({year})</h2>
          </div>
          <Badge variant="neutral">
            {analytics.topSchools.length} Schools Registered
          </Badge>
        </div>

        {analytics.topSchools && analytics.topSchools.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[18px] md:text-[16px]">
              <thead>
                <tr className="border-b border-gray-200 text-[18px] md:text-[16px] text-[#4B4B53] font-semibold uppercase tracking-wider">
                  <th className="py-3 px-3">#</th>
                  <th className="py-3 px-3">School Name</th>
                  <th className="py-3 px-3">Students</th>
                  <th className="py-3 px-3">Total Collected ({year})</th>
                  <th className="py-3 px-3">Collection Rate</th>
                  <th className="py-3 px-3 text-right">Subscription</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {analytics.topSchools.map((school, index) => (
                  <tr key={school.schoolId} className="hover:bg-gray-50 transition">
                    <td className="py-3 px-3 font-semibold text-[#4B4B53]">
                      {index + 1}
                    </td>
                    <td className="py-3 px-3 font-medium text-gray-900">
                      {school.schoolName}
                    </td>
                    <td className="py-3 px-3 text-[#4B4B53]">
                      {school.totalStudents}
                    </td>
                    <td className="py-3 px-3 font-bold text-gray-900">
                      ETB {school.totalCollectedThisYear.toLocaleString()}
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-[18px] md:text-[16px] font-bold text-gray-900 fintech-num">
                        {school.collectionRate.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      {getStatusBadge(school.subscriptionStatus)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-8 text-center text-[18px] md:text-[16px] text-[#4B4B53]">
            No school performance records found
          </div>
        )}
      </Card>

      {/* School Status Breakdown Card */}
      <Card className="p-6">
        <div className="mb-4">
          <h2 className="text-xl font-semibold text-gray-900">School Status Breakdown</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#F3F2F9] border border-[#E1E7EC]">
            <span className="text-[18px] md:text-[16px] font-medium text-[#2A1B66] uppercase tracking-wide">
              Active Schools
            </span>
            <div className="mt-2 text-2xl font-black text-[#46319B]">
              {analytics.activeSchoolsCount}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#FFF0EB] border border-[#C2410C]/30">
            <span className="text-[18px] md:text-[16px] font-medium text-[#9A3412] uppercase tracking-wide">
              Trial Schools
            </span>
            <div className="mt-2 text-2xl font-black text-[#C2410C]">
              {analytics.trialSchoolsCount}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F4F6F8] border border-[#E1E7EC]">
            <span className="text-[18px] md:text-[16px] font-medium text-[#4B4B53] uppercase tracking-wide">
              Inactive Schools
            </span>
            <div className="mt-2 text-2xl font-black text-[#15151B]">
              {inactiveCount}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};
