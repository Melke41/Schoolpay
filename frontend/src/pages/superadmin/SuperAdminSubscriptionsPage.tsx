import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getSubscriptionSummary,
  getAllSubscriptions,
  generateSubscriptions,
  markSubscriptionPaid,
} from '../../api/subscriptions';
import type { SubscriptionResponse } from '../../api/subscriptions';
import { Button, Badge, Card, Skeleton, EmptyState, QueryError } from '../../components/common';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { getRevenueAnalytics, downloadSubscriptionInvoice } from '../../api/subscription-payment';
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';

export const SuperAdminSubscriptionsPage = () => {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<number | undefined>(undefined);
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined);
  const [analyticsYear, setAnalyticsYear] = useState<number>(new Date().getFullYear());
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  // Mark Paid Modal state
  const [payingSub, setPayingSub] = useState<SubscriptionResponse | null>(null);
  const [paymentNotes, setPaymentNotes] = useState<string>('');

  // Queries
  const { data: summaryData, isLoading: isSummaryLoading } = useQuery({
    queryKey: ['subscription-summary'],
    queryFn: getSubscriptionSummary,
  });

  const { data: analyticsData } = useQuery({
    queryKey: ['revenue-analytics', analyticsYear],
    queryFn: () => getRevenueAnalytics(analyticsYear),
  });

  const {
    data: subscriptionsData,
    isLoading: isSubsLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['subscriptions', statusFilter, selectedMonth, selectedYear],
    queryFn: () =>
      getAllSubscriptions({
        status: statusFilter || undefined,
        month: selectedMonth,
        year: selectedYear,
      }),
  });

  // Mutations
  const generateMutation = useMutation({
    mutationFn: generateSubscriptions,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
      queryClient.invalidateQueries({ queryKey: ['subscription-summary'] });
      showSuccess(res.data.message || 'Subscriptions generated successfully!');
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: ({ id, notes }: { id: number; notes: string }) =>
      markSubscriptionPaid(id, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
      queryClient.invalidateQueries({ queryKey: ['subscription-summary'] });
      setPayingSub(null);
      setPaymentNotes('');
      showSuccess('Subscription marked as PAID and school status activated!');
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const summary = summaryData?.data?.data;
  const subscriptions = subscriptionsData?.data?.data || [];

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

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PAID':
        return <Badge variant="success">PAID</Badge>;
      case 'UNPAID':
        return <Badge variant="warning">UNPAID</Badge>;
      case 'OVERDUE':
        return <Badge variant="error">OVERDUE</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const handleDownloadInvoice = async (id: number) => {
    try {
      setDownloadingId(id);
      await downloadSubscriptionInvoice(id, true);
    } catch (err: unknown) {
      console.error('Failed to download invoice:', err);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
            Subscription Management
          </h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
            Track school billing and subscription status.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            size="md"
            disabled={generateMutation.isPending}
            onClick={() => generateMutation.mutate()}
          >
            {generateMutation.isPending ? 'Generating...' : "⚡ Generate This Month's Subscriptions"}
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      {isSummaryLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="card" height="h-28" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Revenue Overview Card */}
          <Card className="border-gray-200 bg-white shadow-sm" padding="md">
            <div className="border-b border-gray-100 pb-3 mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[18px] md:text-[16px] font-bold text-[#4B4B53] uppercase tracking-wider">
                  Revenue Overview
                </h2>
                <p className="text-xl font-bold text-gray-900 mt-0.5">
                  SchoolPay Subscription Collections
                </p>
              </div>
              <Link
                to="/plans"
                className="text-[18px] md:text-[16px] font-semibold text-[#46319B] hover:text-[#2A1B66] hover:underline"
              >
                View Public Plans →
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 divide-y md:divide-y-0 md:divide-x divide-[#E1E7EC]">
              <div className="pt-2 md:pt-0">
                <span className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] uppercase tracking-wide">
                  This Month ({summary?.currentMonthName || 'Current'})
                </span>
                <p className="text-2xl font-black text-[#46319B] mt-1">
                  ETB {(summary?.totalRevenueThisMonth ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                  {summary?.paidThisMonth ?? 0} {summary?.paidThisMonth === 1 ? 'school' : 'schools'} paid
                </p>
              </div>

              <div className="pt-2 md:pt-0 md:pl-4">
                <span className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] uppercase tracking-wide">
                  All Time
                </span>
                <p className="text-2xl font-black text-[#46319B] mt-1">
                  ETB {(summary?.totalRevenueAllTime ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                  Lifetime collections
                </p>
              </div>

              <div className="pt-2 md:pt-0 md:pl-4">
                <span className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] uppercase tracking-wide">
                  Pending Collections
                </span>
                <p className="text-2xl font-black text-[#C2410C] mt-1">
                  ETB {(summary?.unpaidAmountThisMonth ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                  {summary?.unpaidThisMonth ?? 0} {summary?.unpaidThisMonth === 1 ? 'school' : 'schools'} unpaid
                </p>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border-[#E1E7EC]" padding="sm">
              <p className="text-[18px] md:text-[16px] font-semibold text-[#46319B] uppercase tracking-wider">Active Schools</p>
              <p className="text-3xl font-bold text-[#46319B] mt-1">{summary?.activeSchools ?? 0}</p>
            </Card>

            <Card className="border-[#E1E7EC]" padding="sm">
              <p className="text-[18px] md:text-[16px] font-semibold text-[#15151B] uppercase tracking-wider">Trial Schools</p>
              <p className="text-3xl font-bold text-[#15151B] mt-1">{summary?.trialSchools ?? 0}</p>
            </Card>

            <Card className="border-[#E1E7EC]" padding="sm">
              <p className="text-[18px] md:text-[16px] font-semibold text-[#9A3412] uppercase tracking-wider">Inactive Schools</p>
              <p className="text-3xl font-bold text-[#C2410C] mt-1">{summary?.inactiveSchools ?? 0}</p>
            </Card>

            <Card className="border-[#E1E7EC]" padding="sm">
              <p className="text-[18px] md:text-[16px] font-semibold text-[#9A3412] uppercase tracking-wider">Overdue</p>
              <p className="text-3xl font-bold text-[#C2410C] mt-1">{summary?.overdueCount ?? 0}</p>
            </Card>
          </div>
        </div>
      )}

      {/* Revenue Analytics Chart */}
      <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="text-xl font-semibold text-gray-900">
              Revenue — {analyticsYear}
            </h3>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
              Monthly subscription collections
            </p>
          </div>
          <div className="flex gap-2 items-center bg-gray-50 px-3 py-1 rounded-lg border border-gray-200">
            <button
              type="button"
              onClick={() => setAnalyticsYear((y) => y - 1)}
              className="p-1.5 hover:bg-gray-200 rounded text-gray-800 text-[18px] md:text-[16px] cursor-pointer font-bold"
              title="Previous Year"
            >
              ←
            </button>
            <span className="text-[18px] md:text-[16px] font-semibold text-gray-900 px-2">{analyticsYear}</span>
            <button
              type="button"
              onClick={() => setAnalyticsYear((y) => y + 1)}
              disabled={analyticsYear >= new Date().getFullYear()}
              className="p-1.5 hover:bg-gray-200 rounded text-gray-800 text-[18px] md:text-[16px] cursor-pointer font-bold disabled:opacity-40 disabled:cursor-not-allowed"
              title="Next Year"
            >
              →
            </button>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={analyticsData?.data?.data || []}>
            <XAxis
              dataKey="monthName"
              tickFormatter={(v: string) => (v ? v.substring(0, 3) : '')}
              tick={{ fontSize: 16, fill: '#4B4B53' }}
            />
            <YAxis
              tickFormatter={(v: number) => `${v / 1000}k`}
              tick={{ fontSize: 16, fill: '#4B4B53' }}
            />
            <Tooltip
              formatter={(v) => [
                `ETB ${(Number(v) || 0).toLocaleString()}`,
                'Revenue',
              ]}
              contentStyle={{ fontSize: '16px' }}
            />
            <Bar dataKey="totalRevenue" fill="#46319B" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Error state */}
      {error && (
        <QueryError
          message="Failed to load subscriptions list. Please try again."
          onRetry={() => refetch()}
        />
      )}

      {/* Filter Bar */}
      <Card padding="sm" className="border-[#E1E7EC]">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label className="text-[18px] md:text-[16px] font-semibold text-[#15151B] uppercase tracking-wider">
              Status:
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-[18px] md:text-[16px] border border-[#E1E7EC] rounded-lg px-3 py-1.5 bg-white text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
            >
              <option value="">All Statuses</option>
              <option value="PAID">PAID</option>
              <option value="UNPAID">UNPAID</option>
              <option value="OVERDUE">OVERDUE</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[18px] md:text-[16px] font-semibold text-[#15151B] uppercase tracking-wider">
              Month:
            </label>
            <select
              value={selectedMonth || ''}
              onChange={(e) =>
                setSelectedMonth(e.target.value ? Number(e.target.value) : undefined)
              }
              className="text-[18px] md:text-[16px] border border-[#E1E7EC] rounded-lg px-3 py-1.5 bg-white text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
            >
              <option value="">All Months</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {new Date(2026, m - 1).toLocaleString('default', { month: 'long' })}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[18px] md:text-[16px] font-semibold text-[#15151B] uppercase tracking-wider">
              Year:
            </label>
            <select
              value={selectedYear || ''}
              onChange={(e) =>
                setSelectedYear(e.target.value ? Number(e.target.value) : undefined)
              }
              className="text-[18px] md:text-[16px] border border-[#E1E7EC] rounded-lg px-3 py-1.5 bg-white text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
            >
              <option value="">All Years</option>
              <option value="2026">2026</option>
              <option value="2027">2027</option>
            </select>
          </div>

          {(statusFilter || selectedMonth || selectedYear) && (
            <button
              onClick={() => {
                setStatusFilter('');
                setSelectedMonth(undefined);
                setSelectedYear(undefined);
              }}
              className="text-[18px] md:text-[16px] text-[#46319B] hover:text-[#2A1B66] ml-auto font-medium hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>
      </Card>

      {/* Subscriptions Table */}
      <Card padding="none" className="border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900">Subscriptions Directory</h2>
          <span className="text-[18px] md:text-[16px] text-[#4B4B53]">{subscriptions.length} records</span>
        </div>

        {isSubsLoading ? (
          <Skeleton variant="table" rows={5} />
        ) : subscriptions.length === 0 ? (
          <EmptyState
            icon="💳"
            title="No subscriptions found"
            description="Generate subscription records for schools or adjust your active filters."
            action={{
              label: "Generate This Month's Subscriptions",
              onClick: () => generateMutation.mutate(),
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[18px] md:text-[16px] text-gray-800 min-w-[800px]">
              <thead className="bg-gray-50 text-gray-800 font-semibold border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">School</th>
                  <th className="py-3 px-4">Period</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Paid At</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {subscriptions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-gray-50 transition">
                    <td className="py-3.5 px-4 font-medium text-gray-900">{sub.schoolName}</td>
                    <td className="py-3.5 px-4 font-medium text-gray-800">{sub.billingPeriod}
                      {sub.activeStudents != null && <span className="block text-slate-600">{sub.activeStudents} active · from {sub.serviceFrom}</span>}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-gray-900">
                      ETB {sub.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4">{getStatusBadge(sub.status)}</td>
                    <td className="py-3.5 px-4 text-[#4B4B53]">{formatDate(sub.dueDate)}</td>
                    <td className="py-3.5 px-4 text-[#4B4B53]">{formatDate(sub.paidAt)}</td>
                    <td className="py-3.5 px-4 text-[18px] md:text-[16px] text-[#4B4B53] max-w-[150px] truncate">
                      {sub.notes || '-'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {sub.status === 'PAID' && (
                          <button
                            type="button"
                            onClick={() => handleDownloadInvoice(sub.id)}
                            disabled={downloadingId === sub.id}
                            className="text-[#46319B] hover:text-[#2A1B66] text-[18px] md:text-[16px] font-medium transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                          >
                            {downloadingId === sub.id ? 'Downloading...' : 'Invoice ↓'}
                          </button>
                        )}
                        {sub.status !== 'PAID' ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setPayingSub(sub);
                              setPaymentNotes('');
                            }}
                          >
                            Mark Paid
                          </Button>
                        ) : (
                          <span className="text-[18px] md:text-[16px] text-[#46319B] font-medium">✓ Settled</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Mark Paid Modal */}
      {payingSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E1E7EC] space-y-5 animate-in fade-in duration-150">
            <div className="flex items-center justify-between border-b border-[#E1E7EC] pb-3">
              <h3 className="text-xl font-bold text-[#15151B]">Mark Subscription Paid</h3>
              <button
                onClick={() => setPayingSub(null)}
                className="text-[#4B4B53] hover:text-[#15151B] text-xl"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 bg-[#F4F6F8] rounded-xl p-4 text-[18px] md:text-[16px]">
              <div className="flex justify-between">
                <span className="text-[#4B4B53]">School:</span>
                <span className="font-semibold text-[#15151B]">{payingSub.schoolName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4B4B53]">Period:</span>
                <span className="font-semibold text-[#15151B]">{payingSub.billingPeriod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4B4B53]">Amount:</span>
                <span className="font-bold text-[#46319B]">
                  ETB {payingSub.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[18px] md:text-[16px] font-semibold text-[#15151B] uppercase tracking-wider mb-1.5">
                Payment Reference / Notes
              </label>
              <textarea
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                rows={3}
                placeholder="e.g. Paid via CBE deposit slip #982144"
                className="w-full text-[18px] md:text-[16px] border border-[#E1E7EC] rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-[#46319B]"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setPayingSub(null)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={markPaidMutation.isPending}
                onClick={() =>
                  markPaidMutation.mutate({
                    id: payingSub.id,
                    notes: paymentNotes,
                  })
                }
              >
                {markPaidMutation.isPending ? 'Confirming...' : 'Confirm Paid & Activate'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminSubscriptionsPage;
