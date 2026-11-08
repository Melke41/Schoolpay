import { useQuery } from '@tanstack/react-query';
import { getAllSchools } from '../../api/schools';
import { getSubscriptionSummary } from '../../api/subscriptions';
import { getAppMetrics, getDetailedHealth } from '../../api/monitoring';
import { useAuthStore } from '../../store/authStore';
import { useNavigate } from 'react-router-dom';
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
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#E1E7EC] pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#15151B] tracking-tight">
            Platform Master Console
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Super Administrator: <span className="font-semibold text-slate-800">{user?.name}</span> • Multi-Tenant Enterprise Health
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

      {/* System Status Section (Payoneer Glass Surface) */}
      <Card variant="default" padding="md" className="border-[#E1E7EC] shadow-card">
        <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
          <h3 className="text-xs font-bold text-[#15151B] uppercase tracking-wider flex items-center gap-2">
            <ShieldIcon className="w-4 h-4 text-[#46319B]" /> System Telemetry & Gateways
          </h3>
          <Badge variant="neutral" size="sm">
            Live Diagnostics
          </Badge>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center p-3 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC]">
            <div
              className={`w-2.5 h-2.5 rounded-full mx-auto mb-1.5 ${
                health?.status === 'UP' ? 'bg-[#15C474] animate-pulse' : 'bg-rose-500'
              }`}
            />
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Spring Boot API</p>
            <p
              className={`text-sm font-bold fintech-num mt-0.5 ${
                health?.status === 'UP' ? 'text-[#15C474]' : 'text-rose-700'
              }`}
            >
              {health?.status ?? 'Checking...'}
            </p>
          </div>

          <div className="text-center p-3 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC]">
            <div
              className={`w-2.5 h-2.5 rounded-full mx-auto mb-1.5 ${
                health?.database === 'UP' ? 'bg-[#15C474] animate-pulse' : 'bg-rose-500'
              }`}
            />
            <p className="text-[11px] font-semibold text-slate-500 uppercase">PostgreSQL RLS</p>
            <p
              className={`text-sm font-bold fintech-num mt-0.5 ${
                health?.database === 'UP' ? 'text-[#15C474]' : 'text-rose-700'
              }`}
            >
              {health?.database ?? 'Checking...'}
            </p>
          </div>

          <div className="text-center p-3 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC]">
            <p className="text-xl font-bold text-[#46319B] fintech-num">
              {metrics?.totalPaymentsProcessed ?? 0}
            </p>
            <p className="text-[11px] font-semibold text-slate-500 uppercase mt-0.5">Payments (Session)</p>
          </div>

          <div className="text-center p-3 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC]">
            <p className="text-xl font-bold text-[#15C474] fintech-num">
              {health?.paymentsToday ?? 0}
            </p>
            <p className="text-[11px] font-semibold text-slate-500 uppercase mt-0.5">Payments Today</p>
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="stat" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Active Schools */}
            <Card padding="md" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
              <p className="text-xs font-bold text-[#15C474] uppercase tracking-wider">Active Schools</p>
              <p className="text-3xl font-extrabold text-[#15C474] mt-1 fintech-num">
                {summary?.activeSchools ?? activeSchools}
              </p>
              <p className="text-xs text-slate-500 mt-2">Paid institutional license</p>
            </Card>

            {/* Trial Schools */}
            <Card padding="md" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
              <p className="text-xs font-bold text-[#46319B] uppercase tracking-wider">Trial Schools</p>
              <p className="text-3xl font-extrabold text-[#46319B] mt-1 fintech-num">
                {summary?.trialSchools ?? trialSchools}
              </p>
              <p className="text-xs text-slate-500 mt-2">30-day evaluation active</p>
            </Card>

            {/* Inactive Schools */}
            <Card padding="md" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
              <p className="text-xs font-bold text-rose-600 uppercase tracking-wider">Inactive Schools</p>
              <p className="text-3xl font-extrabold text-rose-600 mt-1 fintech-num">
                {summary?.inactiveSchools ?? inactiveSchools}
              </p>
              <p className="text-xs text-slate-500 mt-2">Suspended or expired</p>
            </Card>

            {/* Overdue */}
            <Card padding="md" className="border-[#E1E7EC] shadow-card flex flex-col justify-between">
              <p className="text-xs font-bold text-amber-600 uppercase tracking-wider">Overdue Licenses</p>
              <p className="text-3xl font-extrabold text-amber-600 mt-1 fintech-num">
                {summary?.overdueCount ?? 0}
              </p>
              <p className="text-xs text-slate-500 mt-2">Renewal action required</p>
            </Card>
          </div>

          {/* Revenue Highlight Banner: Payoneer Royal Violet Gradient */}
          <div className="bg-gradient-to-br from-[#715CC6] via-[#5C42B3] to-[#46319B] rounded-3xl p-6 sm:p-8 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 shadow-floating border border-white/20">
            <div className="space-y-2">
              <Badge variant="orange" size="sm">
                PLATFORM REVENUE LEDGER
              </Badge>
              <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                Institutional Subscription Revenue
              </h3>
              <div className="flex flex-wrap items-baseline gap-6 sm:gap-8 pt-2">
                <div>
                  <span className="text-xs text-purple-100/80 block">Revenue This Month</span>
                  <span className="text-2xl sm:text-3xl font-extrabold text-white fintech-num">
                    ETB {(summary?.totalRevenueThisMonth ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-purple-100/80 block">Total All-Time</span>
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#20DC86] fintech-num">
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
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center">
              <MessageSquareIcon className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#15151B]">
                Africa's Talking SMS Dispatcher
              </h3>
              <p className="text-xs text-slate-500">
                Sandbox mode active — outgoing parent SMS receipts logged safely to console.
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
            <h2 className="text-base font-bold text-[#15151B] tracking-tight">Schools Directory</h2>
            <p className="text-xs text-slate-500">Active tenants enrolled on the platform</p>
          </div>
          <span className="text-xs font-bold text-[#46319B] bg-[#F3F2F9] border border-[#E1E7EC] px-3 py-1 rounded-full">
            {schools.length} schools
          </span>
        </div>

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
            <table className="w-full text-left text-sm text-slate-600 min-w-[700px]">
              <thead className="bg-slate-50 text-slate-700 font-bold text-xs uppercase tracking-wider border-b border-slate-200/80">
                <tr>
                  <th className="py-3 px-5">School Name</th>
                  <th className="py-3 px-5">Subscription Status</th>
                  <th className="py-3 px-5">Phone</th>
                  <th className="py-3 px-5">Address</th>
                  <th className="py-3 px-5">Subscription Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schools.map((school) => (
                  <tr
                    key={school.id}
                    className="h-14 hover:bg-slate-50/80 transition-colors duration-150"
                  >
                    <td className="py-3 px-5 font-bold text-[#15151B]">{school.name}</td>
                    <td className="py-3 px-5">{getStatusBadge(school.subscriptionStatus || 'INACTIVE')}</td>
                    <td className="py-3 px-5 text-slate-500 fintech-num">{school.phone || '-'}</td>
                    <td className="py-3 px-5 text-slate-500">{school.address || '-'}</td>
                    <td className="py-3 px-5 text-slate-500">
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
