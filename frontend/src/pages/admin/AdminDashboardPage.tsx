import { useQuery } from '@tanstack/react-query';
import { getStudents } from '../../api/students';
import { getPaymentSummary } from '../../api/payments';
import { useAuthStore } from '../../store/authStore';
import { Link } from 'react-router-dom';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const AdminDashboardPage = () => {
  const { user } = useAuthStore();

  const currentDate = new Date();
  const currentMonth = currentDate.getMonth() + 1;
  const currentYear = currentDate.getFullYear();
  const currentMonthName = MONTH_NAMES[currentMonth - 1];

  const { data: studentsData, isLoading: studentsLoading } = useQuery({
    queryKey: ['students'],
    queryFn: () => getStudents(),
  });

  const { data: summaryData, isLoading: summaryLoading } = useQuery({
    queryKey: ['payment-summary', currentMonth, currentYear],
    queryFn: () => getPaymentSummary(currentMonth, currentYear),
  });

  const students = studentsData?.data || [];
  const totalStudents = students.length;
  const activeStudents = students.filter((s) => s.isActive).length;
  const studentsWithBus = students.filter((s) => s.hasBus).length;

  const summary = summaryData?.data?.data;
  const totalCollected = summary?.totalAmountCollected || 0;
  const paymentsRecorded = summary?.totalPaidCount || 0;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-gray-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Welcome back, <span className="font-semibold text-gray-800">{user?.name}</span> ({user?.role})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/admin/payments"
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition shadow-xs"
          >
            Record Payment
          </Link>
          <Link
            to="/admin/students"
            className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-sm font-medium transition shadow-xs"
          >
            Manage Students
          </Link>
        </div>
      </div>

      {/* Row 1: Student Overview Cards */}
      <div>
        <h2 className="text-base font-semibold text-gray-800 mb-3">Student Overview</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Total Students</p>
            <p className="text-3xl font-extrabold text-gray-900 mt-2">
              {studentsLoading ? '...' : totalStudents}
            </p>
            <p className="text-xs text-gray-400 mt-1">Enrolled in school</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Active Students</p>
            <p className="text-3xl font-extrabold text-emerald-600 mt-2">
              {studentsLoading ? '...' : activeStudents}
            </p>
            <p className="text-xs text-gray-400 mt-1">Currently attending</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Students with Bus</p>
            <p className="text-3xl font-extrabold text-blue-600 mt-2">
              {studentsLoading ? '...' : studentsWithBus}
            </p>
            <p className="text-xs text-gray-400 mt-1">Bus service subscribed</p>
          </div>
        </div>
      </div>

      {/* Row 2: Current Month Payment Statistics */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-gray-800">Payment Collection</h2>
            <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-0.5 rounded-full">
              This Month: {currentMonthName} {currentYear}
            </span>
          </div>
          <Link to="/admin/payments" className="text-xs font-medium text-blue-600 hover:text-blue-800">
            View all payments &rarr;
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">ETB Collected This Month</p>
              <p className="text-3xl font-extrabold text-emerald-700 mt-2">
                {summaryLoading ? '...' : `ETB ${Number(totalCollected).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Total for {currentMonthName} {currentYear}
              </p>
            </div>
            <div className="w-14 h-14 bg-emerald-50 text-emerald-700 rounded-2xl flex items-center justify-center font-bold text-xl">
              ETB
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Payments Recorded</p>
              <p className="text-3xl font-extrabold text-blue-700 mt-2">
                {summaryLoading ? '...' : paymentsRecorded}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Completed transactions this month
              </p>
            </div>
            <div className="w-14 h-14 bg-blue-50 text-blue-700 rounded-2xl flex items-center justify-center font-bold text-2xl">
              #
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
