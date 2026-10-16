import { useQuery } from '@tanstack/react-query';
import { getAllSchools } from '../../api/schools';
import { getSubscriptionSummary } from '../../api/subscriptions';
import { getAppMetrics, getDetailedHealth } from '../../api/monitoring';
import { useAuthStore } from '../../store/authStore';
import { useNavigate } from 'react-router-dom';
import type { School } from '../../types';
import { Button, Badge, Card, Skeleton, EmptyState, QueryError } from '../../components/common';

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
    refetchInterval: 60000, // every minute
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
        return <Badge variant="success">ACTIVE</Badge>;
      case 'TRIAL':
        return <Badge variant="info">TRIAL</Badge>;
      case 'INACTIVE':
        return <Badge variant="error">INACTIVE</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Platform Overview</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Welcome, <span className="font-semibold text-gray-800">{user?.name}</span> (Super Admin)
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="md"
            onClick={() => navigate('/admin/profile')}
          >
            <svg className="w-4 h-4 mr-1 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            My Profile
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => navigate('/superadmin/schools')}
          >
            <span>+</span> Manage Schools
          </Button>
        </div>
      </div>

      {/* System Status Section */}
      <div className="bg-white rounded-xl p-6 border border-gray-100 mb-6">
        <h3 className="font-semibold text-gray-800 mb-4">
          System Status
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center">
            <div className={`w-3 h-3 rounded-full mx-auto mb-1 ${
              health?.status === 'UP' 
                ? 'bg-green-500' 
                : 'bg-red-500'
            }`} />
            <p className="text-xs text-gray-500">API</p>
            <p className={`text-sm font-medium ${
              health?.status === 'UP' 
                ? 'text-green-700' 
                : 'text-red-700'
            }`}>
              {health?.status ?? 'Checking...'}
            </p>
          </div>
          <div className="text-center">
            <div className={`w-3 h-3 rounded-full mx-auto mb-1 ${
              health?.database === 'UP' 
                ? 'bg-green-500' 
                : 'bg-red-500'
            }`} />
            <p className="text-xs text-gray-500">Database</p>
            <p className={`text-sm font-medium ${
              health?.database === 'UP' 
                ? 'text-green-700' 
                : 'text-red-700'
            }`}>
              {health?.database ?? 'Checking...'}
            </p>
          </div>
          <div className="text-center">
            <p className="text-lg font-bold text-blue-600">
              {metrics?.totalPaymentsProcessed ?? 0}
            </p>
            <p className="text-xs text-gray-500">
              Payments (session)
            </p>
          </div>
          <div className="text-center">
            <p className="text-lg font-bold text-green-600">
              {health?.paymentsToday ?? 0}
            </p>
            <p className="text-xs text-gray-500">
              Payments Today
            </p>
          </div>
        </div>
      </div>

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
            <Skeleton key={i} variant="card" height="h-28" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Active Schools */}
            <Card className="border-gray-200" padding="sm">
              <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">Active Schools</p>
              <p className="text-3xl font-bold text-emerald-700 mt-1">{summary?.activeSchools ?? activeSchools}</p>
              <p className="text-xs text-emerald-600/80 mt-1">Paid subscription</p>
            </Card>

            {/* Trial Schools */}
            <Card className="border-gray-200" padding="sm">
              <p className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Trial Schools</p>
              <p className="text-3xl font-bold text-blue-700 mt-1">{summary?.trialSchools ?? trialSchools}</p>
              <p className="text-xs text-blue-600/80 mt-1">Evaluation period</p>
            </Card>

            {/* Inactive Schools */}
            <Card className="border-gray-200" padding="sm">
              <p className="text-xs font-semibold text-rose-700 uppercase tracking-wider">Inactive Schools</p>
              <p className="text-3xl font-bold text-rose-700 mt-1">{summary?.inactiveSchools ?? inactiveSchools}</p>
              <p className="text-xs text-rose-600/80 mt-1">Suspended or expired</p>
            </Card>

            {/* Overdue */}
            <Card className="border-gray-200" padding="sm">
              <p className="text-xs font-semibold text-amber-700 uppercase tracking-wider">Overdue</p>
              <p className="text-3xl font-bold text-amber-700 mt-1">{summary?.overdueCount ?? 0}</p>
              <p className="text-xs text-amber-600/80 mt-1">Action required</p>
            </Card>
          </div>

          {/* Revenue Highlight Banner */}
          <div className="bg-gradient-to-r from-blue-900 to-indigo-900 rounded-xl p-5 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-sm">
            <div className="space-y-1">
              <p className="text-xs font-medium text-blue-200 uppercase tracking-wider">Subscription Revenue</p>
              <div className="flex flex-wrap items-baseline gap-6">
                <div>
                  <span className="text-xs text-blue-200">Revenue This Month: </span>
                  <span className="text-xl font-bold text-white">ETB {(summary?.totalRevenueThisMonth ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
                <div>
                  <span className="text-xs text-blue-200">Revenue All Time: </span>
                  <span className="text-xl font-bold text-emerald-400">ETB {(summary?.totalRevenueAllTime ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/superadmin/subscriptions')}
              className="bg-white/10 hover:bg-white/20 text-white border-white/20"
            >
              Manage Subscriptions →
            </Button>
          </div>
        </div>
      )}

      {/* SMS Notifications Status Card */}
      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-xs">
        <h3 className="font-semibold text-gray-800 mb-3 text-sm">
          SMS Notifications
        </h3>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
          <span className="text-sm text-gray-600">
            Sandbox mode — SMS logged, not sent
          </span>
        </div>
        <p className="text-xs text-gray-400 mt-2">
          Configure AT_USERNAME and AT_API_KEY env vars to enable real SMS delivery
        </p>
      </div>

      {/* Compact Schools List Table */}
      <Card padding="none" className="border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Schools Directory</h2>
          <span className="text-xs text-gray-500">{schools.length} schools</span>
        </div>

        {isLoading ? (
          <Skeleton variant="table" rows={4} />
        ) : schools.length === 0 ? (
          <EmptyState
            icon="🏫"
            title="No schools registered yet"
            description="Add your first school institution to get started."
            action={{
              label: 'Manage Schools',
              onClick: () => navigate('/superadmin/schools'),
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600 min-w-[700px]">
              <thead className="bg-gray-50 text-gray-700 font-semibold border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">School Name</th>
                  <th className="py-3 px-4">Subscription Status</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4">Created Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {schools.map((school) => (
                  <tr
                    key={school.id}
                    className="hover:bg-gray-50/80 transition"
                  >
                    <td className="py-3.5 px-4 font-medium text-gray-900">{school.name}</td>
                    <td className="py-3.5 px-4">{getStatusBadge(school.subscriptionStatus || 'INACTIVE')}</td>
                    <td className="py-3.5 px-4 text-gray-500">{school.phone || '-'}</td>
                    <td className="py-3.5 px-4 text-gray-500">{school.address || '-'}</td>
                    <td className="py-3.5 px-4 text-gray-500">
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
