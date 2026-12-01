import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { getSchoolAnalytics } from '../../api/analytics';
import { sendStudentReminder } from '../../api/reminders';
import { getSchoolBranding } from '../../api/branding';
import { getCurrentAcademicPeriod } from '../../utils/calendar';
import { Card, Button, Skeleton, QueryError, Badge } from '../../components/common';
import { showSuccess, showError, getErrorMessage, toastMessages } from '../../utils/toast';

const methodColors: Record<string, string> = {
  CASH: '#4B4B53',
  TELEBIRR: '#46319B',
  CBE: '#C2410C',
};

const methodLabels: Record<string, string> = {
  CASH: 'Cash',
  TELEBIRR: 'Telebirr',
  CBE: 'CBE Birr',
};

export const AdminAnalyticsPage = () => {
  const { data: brandingData } = useQuery({
    queryKey: ['school-branding'],
    queryFn: getSchoolBranding,
  });
  const calendarType = brandingData?.data?.data?.calendarType || 'ETHIOPIAN';

  const [year, setYear] = useState<number>(getCurrentAcademicPeriod(calendarType).year);

  useEffect(() => {
    if (brandingData?.data?.data?.calendarType) {
      setYear(getCurrentAcademicPeriod(brandingData.data.data.calendarType).year);
    }
  }, [brandingData?.data?.data?.calendarType]);

  const [remindingId, setRemindingId] = useState<number | null>(null);
  const [remindedIds, setRemindedIds] = useState<Set<number>>(new Set());

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['school-analytics', year],
    queryFn: () => getSchoolAnalytics(year),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const analytics = data?.data?.data;

  const handleRemind = async (studentId: number) => {
    setRemindingId(studentId);
    try {
      const res = await sendStudentReminder(studentId);
      setRemindedIds((prev) => new Set(prev).add(studentId));
      showSuccess(res.data.data || toastMessages.reminderSent);
    } catch (err: unknown) {
      showError(getErrorMessage(err));
    } finally {
      setRemindingId(null);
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <QueryError
          message="Failed to load analytics data"
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Header & Year Switcher */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Analytics</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
            {analytics.schoolName} collection insights
          </p>
        </div>

        {/* Year Switcher */}
        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-200 shadow-xs">
          <button
            type="button"
            onClick={() => setYear((prev) => prev - 1)}
            className="px-2.5 py-1 text-[18px] md:text-[16px] font-medium text-[#4B4B53] hover:text-gray-900 hover:bg-gray-100 rounded transition"
            title="Previous year"
          >
            ← {year - 1}
          </button>
          <span className="font-semibold text-[18px] md:text-[16px] text-[#2A1B66] px-2.5 py-0.5 bg-[#F3F2F9] rounded">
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

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Collection Rate */}
        <Card className="p-5 border-l-4 border-l-[#46319B]">
          <p className="text-[18px] md:text-[16px] font-medium text-[#4B4B53] uppercase tracking-wider">
            Collection Rate
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-[#15151B]">
              {analytics.collectionRateThisMonth.toFixed(1)}%
            </span>
            <Badge
              variant={analytics.collectionRateThisMonth >= 75 ? 'success' : analytics.collectionRateThisMonth >= 50 ? 'warning' : 'neutral'}
            >
              {analytics.currentMonthName}
            </Badge>
          </div>
          <p className="mt-2 text-[18px] md:text-[16px] text-[#4B4B53]">
            Current month
          </p>
        </Card>

        {/* Card 2: Students Paid */}
        <Card className="p-5 border-l-4 border-l-[#46319B]">
          <p className="text-[18px] md:text-[16px] font-medium text-[#4B4B53] uppercase tracking-wider">
            Students Paid
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-[#15151B]">
              {analytics.totalStudentsPaidThisMonth} / {analytics.totalActiveStudents}
            </span>
            <span className="text-[18px] md:text-[16px] font-medium text-[#46319B] bg-[#F3F2F9] px-2 py-0.5 rounded">
              Active
            </span>
          </div>
          <p className="mt-2 text-[18px] md:text-[16px] text-[#4B4B53]">
            Paid in {analytics.currentMonthName}
          </p>
        </Card>

        {/* Card 3: Collected This Month */}
        <Card className="p-5 border-l-4 border-l-[#46319B]">
          <p className="text-[18px] md:text-[16px] font-medium text-[#4B4B53] uppercase tracking-wider">
            Collected This Month
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-[#15151B] truncate">
              ETB {analytics.totalCollectedThisMonth.toLocaleString()}
            </span>
          </div>
          <p className="mt-2 text-[18px] md:text-[16px] text-[#4B4B53]">
            {analytics.currentMonthName} {year}
          </p>
        </Card>

        {/* Card 4: Total This Year */}
        <Card className="p-5 border-l-4 border-l-[#C2410C]">
          <p className="text-[18px] md:text-[16px] font-medium text-[#4B4B53] uppercase tracking-wider">
            Total This Year
          </p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-extrabold text-gray-900 truncate">
              ETB {analytics.totalCollectedThisYear.toLocaleString()}
            </span>
            <span className="text-[18px] md:text-[16px] font-medium text-[#4B4B53] shrink-0">
              {analytics.totalPaymentsThisYear} txns
            </span>
          </div>
          <p className="mt-2 text-[18px] md:text-[16px] text-[#4B4B53]">
            Full year {year}
          </p>
        </Card>
      </div>

      {/* Monthly Collection Trend (Area Chart) */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-2">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Monthly Collection Trend</h2>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
              Revenue progression for {year}
            </p>
          </div>
          <div className="flex items-center gap-4 text-[18px] md:text-[16px]">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#46319B] inline-block" />
              <span className="text-[#4B4B53]">Collected (ETB)</span>
            </div>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={analytics.monthlyTrend}
              margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="colorCollected" x1="0" y1="0" x2="0" y2="1">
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
                    isCollected ? 'Collected' : 'Collection Rate',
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
                fill="url(#colorCollected)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#46319B' }}
                activeDot={{ r: 5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Breakdowns Row: Fee Type & Payment Method */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Fee Type Breakdown */}
        <Card className="p-6">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Fee Type Breakdown</h2>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
              Collections by fee category
            </p>
          </div>

          {analytics.feeTypeBreakdown && analytics.feeTypeBreakdown.length > 0 ? (
            <div className="space-y-3 divide-y divide-gray-100">
              {analytics.feeTypeBreakdown.map((fee) => (
                <div key={fee.feeTypeName} className="pt-3 first:pt-0 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[18px] md:text-[16px] font-semibold text-gray-900">{fee.feeTypeName}</span>
                      <span className="text-[18px] md:text-[16px] font-medium uppercase px-2 py-0.5 rounded bg-gray-100 text-[#4B4B53]">
                        {fee.feeTypeCategory}
                      </span>
                    </div>
                    <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                      ETB {fee.totalCollected.toLocaleString()} · {fee.paymentCount} {fee.paymentCount === 1 ? 'payment' : 'payments'}
                    </p>
                  </div>
                  <span className="text-xl font-extrabold text-[#46319B] shrink-0">
                    {fee.percentage.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-[18px] md:text-[16px] text-[#4B4B53]">
              No fee breakdown available for {year}
            </div>
          )}
        </Card>

        {/* Payment Method Breakdown */}
        <Card className="p-6">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Payment Method Breakdown</h2>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
              Payment channels in {year}
            </p>
          </div>

          {analytics.methodBreakdown && analytics.methodBreakdown.length > 0 ? (
            <div className="space-y-3 divide-y divide-gray-100">
              {analytics.methodBreakdown.map((m) => {
                const color = methodColors[m.method] || '#4B4B53';
                const label = methodLabels[m.method] || m.method;
                return (
                  <div key={m.method} className="pt-3 first:pt-0 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full inline-block shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <div>
                        <span className="text-[18px] md:text-[16px] font-semibold text-gray-900 block">{label}</span>
                        <span className="text-[18px] md:text-[16px] text-[#4B4B53]">
                          ETB {m.totalAmount.toLocaleString()} · {m.count} txns
                        </span>
                      </div>
                    </div>
                    <span className="text-xl font-extrabold text-gray-900 shrink-0">
                      {m.percentage.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-[18px] md:text-[16px] text-[#4B4B53]">
              No payment transactions recorded for {year}
            </div>
          )}
        </Card>
      </div>

      {/* Outstanding Students This Month */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-2">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Outstanding Students This Month
            </h2>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
              Top unpaid students for {analytics.currentMonthName} {year}
            </p>
          </div>
          {analytics.topUnpaidStudents && analytics.topUnpaidStudents.length > 0 && (
            <Badge variant="warning">
              {analytics.topUnpaidStudents.length} Students Pending
            </Badge>
          )}
        </div>

        {analytics.topUnpaidStudents && analytics.topUnpaidStudents.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[18px] md:text-[16px]">
              <thead>
                <tr className="border-b border-gray-200 text-[18px] md:text-[16px] text-[#4B4B53] font-semibold uppercase tracking-wider">
                  <th className="py-3 px-3">Student</th>
                  <th className="py-3 px-3">Grade</th>
                  <th className="py-3 px-3">Unpaid Fees</th>
                  <th className="py-3 px-3">Outstanding Amount</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {analytics.topUnpaidStudents.map((st) => {
                  const isSent = remindedIds.has(st.studentId);
                  const isSending = remindingId === st.studentId;
                  return (
                    <tr key={st.studentId} className="hover:bg-gray-50/70 transition">
                      <td className="py-3 px-3 font-medium text-gray-900">
                        {st.studentName}
                      </td>
                      <td className="py-3 px-3 text-[#4B4B53]">
                        {st.grade}
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-[18px] md:text-[16px] font-semibold px-2.5 py-0.5 bg-[#FFF0EB] text-[#9A3412] rounded-full border border-[#C2410C]/30">
                          {st.unpaidFeesCount} {st.unpaidFeesCount === 1 ? 'fee' : 'fees'}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-semibold text-gray-900">
                        ETB {st.totalOutstanding.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <Button
                          variant={isSent ? 'secondary' : 'primary'}
                          size="sm"
                          disabled={isSending || isSent}
                          onClick={() => handleRemind(st.studentId)}
                        >
                          {isSending ? 'Sending...' : isSent ? 'Reminded ✓' : 'Remind'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-10 text-center">
            <span className="text-3xl block mb-2">🎉</span>
            <p className="text-[18px] md:text-[16px] font-semibold text-gray-800">
              All students are paid up! 🎉
            </p>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
              No pending fees for {analytics.currentMonthName}.
            </p>
          </div>
        )}
      </Card>

      {/* Peak Payment Days */}
      <Card className="p-6">
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Peak Payment Days</h2>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
            Payments by day of month
          </p>
        </div>

        {analytics.peakPaymentDays && analytics.peakPaymentDays.length > 0 ? (
          <div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.peakPaymentDays}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E1E7EC" />
                  <XAxis
                    dataKey="dayOfMonth"
                    tick={{ fontSize: 16, fill: '#4B4B53' }}
                    tickFormatter={(v: number) => `D${v}`}
                  />
                  <YAxis
                    hide
                  />
                  <Tooltip
                    formatter={(v) => [`${Number(v) || 0}`, 'Payments']}
                    labelFormatter={(label) => `Day ${String(label)} of Month`}
                    contentStyle={{
                      backgroundColor: '#15151B',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#FFFFFF',
                      fontSize: '16px',
                    }}
                  />
                  <Bar dataKey="paymentCount" fill="#C2410C" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-2 text-center">
              Day-of-month payment distribution for {year}
            </p>
          </div>
        ) : (
          <div className="py-8 text-center text-[18px] md:text-[16px] text-[#4B4B53]">
            No payment transaction dates recorded for {year}
          </div>
        )}
      </Card>
    </div>
  );
};
