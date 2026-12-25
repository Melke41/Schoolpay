import { useState } from 'react';
import { getPendingRegistrations } from '../../api';
import { getPendingPaymentReviewsCount } from '../../api/payment-reviews';
import { useQuery } from '@tanstack/react-query';
import { getAllSchools } from '../../api/schools';
import { getSubscriptionSummary } from '../../api/subscriptions';
import { getAppMetrics, getDetailedHealth } from '../../api/monitoring';
import { useAuthStore } from '../../store/authStore';
import { Link, useNavigate } from 'react-router-dom';
import type { School } from '../../types';
import { Button, Badge, Card, Skeleton, EmptyState, QueryError, ShieldIcon, MessageSquareIcon, SchoolIcon } from '../../components/common';

export const SuperAdminDashboardPage = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const { data: schoolsData, isLoading, error, refetch } = useQuery({
    queryKey: ['schools'],
    queryFn: getAllSchools,
  });

  const { data: summaryData } = useQuery({
    queryKey: ['subscription-summary'],
    queryFn: getSubscriptionSummary,
  });

  // Fetch system metrics
  const { data: metricsData } = useQuery({
    queryKey: ['app-metrics'],
    queryFn: getAppMetrics,
    refetchInterval: 60000,
    staleTime: 30000,
  });

  const metrics = metricsData?.data?.data;

  // Fetch detailed health
  const { data: healthData } = useQuery({
    queryKey: ['detailed-health'],
    queryFn: getDetailedHealth,
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const health = healthData?.data?.data;
  const summary = summaryData?.data?.data;
  const schools: School[] = schoolsData?.data || [];

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const { data: registrations } = useQuery({
    queryKey: ['registrations', 'pending'],
    queryFn: () => getPendingRegistrations().then(response => response.data.data),
    staleTime: 15000,
  });
  const { data: reviews } = useQuery({
    queryKey: ['payment-reviews', 'pending-count'],
    queryFn: () => getPendingPaymentReviewsCount().then(response => response.data.data),
    staleTime: 15000,
  });
  const matches = schools.filter(school =>
    (!statusFilter || (school.subscriptionStatus || 'INACTIVE') === statusFilter) &&
    [school.name, school.phone, school.address].some(field =>
      field?.toLowerCase().includes(search.trim().toLowerCase()))
  );
  const activeSchools = schools.filter((s) => s.subscriptionStatus === 'ACTIVE').length;
  const trialSchools = schools.filter((s) => s.subscriptionStatus === 'TRIAL').length;
  const inactiveSchools = schools.filter((s) => s.subscriptionStatus === 'INACTIVE').length;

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
      case 'ACTIVE':
        return <Badge variant="success" dot>ACTIVE</Badge>;
      case 'TRIAL':
        return <Badge variant="info" dot>TRIAL</Badge>;
      case 'INACTIVE':
        return <Badge variant="error" dot>INACTIVE</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="overview max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#E1E7EC] pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#15151B] tracking-tight">
            Platform overview
          </h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
            Signed in as <span className="font-semibold text-slate-900">{user?.name}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="md"
            onClick={() => navigate('/admin/profile')}
            className="rounded-full"
          >
            My Profile
          </Button>
          <Button
            variant="orange"
            size="md"
            iconArrow
            onClick={() => navigate('/superadmin/schools')}
            className="shadow-btn-orange font-bold rounded-full"
          >
            Manage Schools
          </Button>
        </div>
      </div>

      <section className="review-links" aria-label="Pending work">
        <Link to="/superadmin/registrations"><span>School applications</span><strong>{registrations?.length ?? '—'} pending →</strong></Link>
        <Link to="/superadmin/payment-reviews"><span>Payment reviews</span><strong>{reviews ?? '—'} pending →</strong></Link>
        <Link to="/superadmin/security"><span>Security</span><strong>Review incidents →</strong></Link>
      </section>
      <Card variant="default" padding="md" className="border-[#E1E7EC] shadow-card">
        <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
          <h3 className="text-[18px] md:text-[16px] font-bold text-[#15151B] uppercase tracking-wider flex items-center gap-2">
            <ShieldIcon className="w-5 h-5 text-[#46319B]" /> Service health
          </h3>
          <Badge variant="neutral" size="sm">
            Live
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="text-center p-3 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC]">
            <div
              className={`w-2.5 h-2.5 rounded-full mx-auto mb-1.5 ${
                health?.status === 'UP' ? 'bg-[#46319B] animate-pulse' : 'bg-[#C2410C]'
              }`}
            />
            <p className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] uppercase">Spring Boot API</p>
            <p
              className={`text-[18px] md:text-[16px] font-bold fintech-num mt-0.5 ${
                health?.status === 'UP' ? 'text-[#46319B]' : 'text-[#9A3412]'
              }`}
            >
              {health?.status ?? 'Checking...'}
            </p>
          </div>

          <div className="text-center p-3 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC]">
            <div
              className={`w-2.5 h-2.5 rounded-full mx-auto mb-1.5 ${
                health?.database === 'UP' ? 'bg-[#46319B] animate-pulse' : 'bg-[#C2410C]'
              }`}
            />
            <p className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] uppercase">PostgreSQL RLS</p>
            <p
              className={`text-[18px] md:text-[16px] font-bold fintech-num mt-0.5 ${
                health?.database === 'UP' ? 'text-[#46319B]' : 'text-[#9A3412]'
              }`}
            >
              {health?.database ?? 'Checking...'}
            </p>
          </div>

          <div className="text-center p-3 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC]">
            <p className="text-2xl font-bold text-[#46319B] fintech-num">
              {metrics?.totalPaymentsProcessed ?? 0}
            </p>
            <p className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] uppercase mt-0.5">Payments (Session)</p>
          </div>

          <div className="text-center p-3 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC]">
            <p className="text-2xl font-bold text-[#46319B] fintech-num">
              {health?.paymentsToday ?? 0}
            </p>
            <p className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] uppercase mt-0.5">Payments Today</p>
          </div>
        </div>
      </Card>

      {/* Error state */}
      {error && (
        <QueryError
          message="Failed to load schools overview. Please check your connection."
          onRetry={() => refetch()}
        />
      )}

      {/* Schools & Subscription Overview Stats */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="stat" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Active Schools */}
            <Card padding="md" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
              <p className="text-[18px] md:text-[16px] font-bold text-[#46319B] uppercase tracking-wider">Active Schools</p>
              <p className="text-3xl font-extrabold text-[#46319B] mt-2 fintech-num">
                {summary?.activeSchools ?? activeSchools}
              </p>
            </Card>

            {/* Trial Schools */}
            <Card padding="md" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
              <p className="text-[18px] md:text-[16px] font-bold text-[#15151B] uppercase tracking-wider">Trial Schools</p>
              <p className="text-3xl font-extrabold text-[#15151B] mt-2 fintech-num">
                {summary?.trialSchools ?? trialSchools}
              </p>
            </Card>

            {/* Inactive Schools */}
            <Card padding="md" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
              <p className="text-[18px] md:text-[16px] font-bold text-[#9A3412] uppercase tracking-wider">Inactive Schools</p>
              <p className="text-3xl font-extrabold text-[#C2410C] mt-2 fintech-num">
                {summary?.inactiveSchools ?? inactiveSchools}
              </p>
            </Card>

            {/* Overdue */}
            <Card padding="md" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
              <p className="text-[18px] md:text-[16px] font-bold text-[#9A3412] uppercase tracking-wider">Overdue Licenses</p>
              <p className="text-3xl font-extrabold text-[#C2410C] mt-2 fintech-num">
                {summary?.overdueCount ?? 0}
              </p>
            </Card>
          </div>

          {/* Revenue Highlight Banner: Payoneer Royal Violet Gradient */}
          <div className="bg-gradient-to-br from-[#46319B] via-[#3E2A8B] to-[#312070] rounded-3xl p-6 sm:p-8 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 shadow-floating border border-white/20">
            <div className="space-y-2">
              <Badge variant="orange" size="sm">
                PLATFORM REVENUE LEDGER
              </Badge>
              <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                SchoolPay subscription revenue
              </h3>
              <div className="flex flex-wrap items-baseline gap-6 sm:gap-8 pt-2">
                <div>
                  <span className="text-[18px] md:text-[16px] text-white block">Revenue This Month</span>
                  <span className="text-2xl sm:text-3xl font-extrabold text-white fintech-num">
                    ETB {(summary?.totalRevenueThisMonth ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="text-[18px] md:text-[16px] text-white block">Total All-Time</span>
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#FFF0EB] fintech-num">
                    ETB {(summary?.totalRevenueAllTime ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>
            <Button
              variant="secondary"
              size="md"
              onClick={() => navigate('/superadmin/subscriptions')}
              className="bg-white/15 hover:bg-white/25 text-white border-white/30 font-bold self-start sm:self-center rounded-full"
            >
              Manage Subscriptions →
            </Button>
          </div>
        </div>
      )}

      {/* SMS Notifications Status Card */}
      <Card variant="default" padding="md" className="border-[#E1E7EC] shadow-card">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FFF0EB] border border-[#C2410C]/30 flex items-center justify-center">
              <MessageSquareIcon className="w-5 h-5 text-[#C2410C]" />
            </div>
            <div>
              <h3 className="text-[18px] md:text-[16px] font-bold text-[#15151B]">
                Africa's Talking SMS Dispatcher
              </h3>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                Sandbox mode active
              </p>
            </div>
          </div>
          <Badge variant="warning" size="sm" dot>
            SANDBOX
          </Badge>
        </div>
      </Card>

      {/* Compact Schools List Table (56px Rows) */}
      <Card padding="none" className="border-[#E1E7EC] shadow-card overflow-hidden rounded-3xl">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#15151B] tracking-tight">Schools Directory</h2>
          </div>
          <span className="text-[18px] md:text-[16px] font-bold text-[#46319B] bg-[#F3F2F9] border border-[#E1E7EC] px-3 py-1 rounded-full">
            {matches.length} of {schools.length}
          </span>
        </div>

        <div className="directory-tools">
          <input type="search" aria-label="Find a school" placeholder="Name, phone or address"
            value={search} onChange={event => setSearch(event.target.value)} />
          <select aria-label="Subscription status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
            <option value="">All statuses</option>
            {Array.from(new Set(schools.map(school => school.subscriptionStatus || 'INACTIVE'))).sort()
              .map(status => <option key={status} value={status}>{status}</option>)}
          </select>
        </div>
        {schools.length > 0 && !matches.length && <p className="p-5" role="status">No matching schools.</p>}

        {isLoading ? (
          <Skeleton variant="table" rows={4} />
        ) : schools.length === 0 ? (
          <EmptyState
            icon={<SchoolIcon className="w-8 h-8 text-[#46319B]" />}
            title="No schools registered yet"
            description="Add your first school institution to get started."
            action={{
              label: 'Manage Schools',
              onClick: () => navigate('/superadmin/schools'),
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[18px] md:text-[16px] text-[#4B4B53] min-w-[700px]">
              <thead className="bg-slate-50 text-slate-800 font-bold text-[18px] md:text-[16px] uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3 px-5">School Name</th>
                  <th className="py-3 px-5">Subscription Status</th>
                  <th className="py-3 px-5">Phone</th>
                  <th className="py-3 px-5">Address</th>
                  <th className="py-3 px-5">Subscription Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {matches.map((school) => (
                  <tr
                    key={school.id}
                    className="h-14 hover:bg-slate-50 transition-colors duration-150"
                  >
                    <td className="py-3 px-5 font-bold text-[#15151B]">{school.name}</td>
                    <td className="py-3 px-5">{getStatusBadge(school.subscriptionStatus || 'INACTIVE')}</td>
                    <td className="py-3 px-5 text-[#4B4B53] fintech-num">{school.phone || '-'}</td>
                    <td className="py-3 px-5 text-[#4B4B53]">{school.address || '-'}</td>
                    <td className="py-3 px-5 text-[#4B4B53]">
                      {formatDate(school.subscriptionEndDate || null)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default SuperAdminDashboardPage;
