import { useQuery } from '@tanstack/react-query';
import { getAllSchools } from '../../api/schools';
import { useAuthStore } from '../../store/authStore';
import { Link } from 'react-router-dom';
import type { School } from '../../types';

export const SuperAdminDashboardPage = () => {
  const { user } = useAuthStore();

  const { data: schoolsData, isLoading } = useQuery({
    queryKey: ['schools'],
    queryFn: getAllSchools,
  });

  const schools: School[] = schoolsData?.data || [];

  const totalSchools = schools.length;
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
        return <span className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-2.5 py-0.5 rounded-full">ACTIVE</span>;
      case 'TRIAL':
        return <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-0.5 rounded-full">TRIAL</span>;
      case 'INACTIVE':
        return <span className="bg-rose-100 text-rose-800 text-xs font-semibold px-2.5 py-0.5 rounded-full">INACTIVE</span>;
      default:
        return <span className="bg-gray-100 text-gray-700 text-xs font-semibold px-2.5 py-0.5 rounded-full">{status}</span>;
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Platform Overview</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Welcome, <span className="font-semibold text-gray-800">{user?.name}</span> (Super Admin)
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/admin/profile"
            className="px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-sm font-medium transition shadow-xs flex items-center gap-1.5"
          >
            <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            My Profile
          </Link>
          <Link
            to="/superadmin/schools"
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition shadow-xs flex items-center gap-1.5"
          >
            <span>+</span> Manage Schools
          </Link>
        </div>
      </div>

      {/* Schools Overview Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Schools */}
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Total Schools</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">
            {isLoading ? '...' : totalSchools}
          </p>
          <p className="text-xs text-gray-400 mt-1">Registered institutions</p>
        </div>

        {/* Active Schools */}
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">Active Schools</p>
          <p className="text-3xl font-bold text-emerald-700 mt-2">
            {isLoading ? '...' : activeSchools}
          </p>
          <p className="text-xs text-emerald-600/80 mt-1">Paid subscription</p>
        </div>

        {/* Trial Schools */}
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Trial Schools</p>
          <p className="text-3xl font-bold text-blue-700 mt-2">
            {isLoading ? '...' : trialSchools}
          </p>
          <p className="text-xs text-blue-600/80 mt-1">Evaluation period</p>
        </div>

        {/* Inactive Schools */}
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-semibold text-rose-700 uppercase tracking-wider">Inactive Schools</p>
          <p className="text-3xl font-bold text-rose-700 mt-2">
            {isLoading ? '...' : inactiveSchools}
          </p>
          <p className="text-xs text-rose-600/80 mt-1">Suspended or expired</p>
        </div>
      </div>

      {/* Compact Schools List Table */}
      <div className="bg-white shadow-xs rounded-xl border border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Schools Directory</h2>
          <span className="text-xs text-gray-500">{schools.length} schools</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-600">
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
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-gray-400">
                    Loading schools...
                  </td>
                </tr>
              ) : schools.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-gray-400">
                    No schools registered yet.
                  </td>
                </tr>
              ) : (
                schools.map((school) => (
                  <tr
                    key={school.id}
                    className="hover:bg-gray-50/80 transition cursor-pointer"
                    title="Click for school detail (coming soon)"
                  >
                    <td className="py-3.5 px-4 font-medium text-gray-900">{school.name}</td>
                    <td className="py-3.5 px-4">{getStatusBadge(school.subscriptionStatus || 'INACTIVE')}</td>
                    <td className="py-3.5 px-4 text-gray-500">{school.phone || '-'}</td>
                    <td className="py-3.5 px-4 text-gray-500">{school.address || '-'}</td>
                    <td className="py-3.5 px-4 text-gray-500">
                      {formatDate(school.subscriptionEndDate || null)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
