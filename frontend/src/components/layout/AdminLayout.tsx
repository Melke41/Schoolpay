import { useState, useEffect } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useQuery } from '@tanstack/react-query';
import { getPendingRegistrations, getSchoolBranding } from '../../api';
import { getPendingPaymentReviewsCount } from '../../api/payment-reviews';
import { Button } from '../common/Button';
import { OfflineBanner } from '../common/OfflineBanner';
import { NotificationBell } from '../admin/NotificationBell';
import { TrialBanner } from '../admin/TrialBanner';

export const AdminLayout = () => {
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Close on route change
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    window.location.href = '/login';
  };

  const isActive = (path: string) => location.pathname === path;
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const { data: pendingRegs } = useQuery({
    queryKey: ['registrations', 'pending'],
    queryFn: () => getPendingRegistrations().then((res) => res.data.data),
    enabled: isSuperAdmin,
    refetchInterval: 15000,
  });
  const pendingRegistrationsCount = (pendingRegs || []).length;

  const { data: pendingReviewsData } = useQuery({
    queryKey: ['payment-reviews', 'pending-count'],
    queryFn: () => getPendingPaymentReviewsCount().then((res) => res.data.data),
    enabled: isSuperAdmin,
    refetchInterval: 15000,
  });
  const pendingReviewsCount = pendingReviewsData ?? 0;

  const { data: brandingData } = useQuery({
    queryKey: ['school-branding'],
    queryFn: getSchoolBranding,
    enabled: user?.role === 'SCHOOL_ADMIN',
    staleTime: 5 * 60 * 1000, // cache 5 min
  });
  const branding = brandingData?.data?.data;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col relative">
      {/* Offline Banner */}
      <OfflineBanner />

      {/* Mobile Backdrop Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden backdrop-blur-xs transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-blue-900 text-white flex flex-col transition-transform duration-200 ease-in-out md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand / Logo */}
        <div className="p-4 border-b border-blue-800 flex items-center justify-between">
          {!isSuperAdmin && branding ? (
            <div className="flex items-center gap-3 overflow-hidden">
              {branding.logoUrl ? (
                <img
                  src={branding.logoUrl}
                  alt="School logo"
                  className="w-9 h-9 object-contain rounded-lg bg-white p-0.5 shrink-0 shadow-xs"
                />
              ) : (
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-xs"
                  style={{ backgroundColor: branding.primaryColor || '#1A56DB' }}
                >
                  {branding.name?.substring(0, 2).toUpperCase() || 'SP'}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate max-w-[140px]">
                  {branding.name || 'SchoolPay'}
                </p>
                {branding.tagline && (
                  <p className="text-xs text-blue-200 truncate max-w-[140px]">
                    {branding.tagline}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">SchoolPay</h1>
              <p className="text-xs text-blue-200 mt-0.5">
                {isSuperAdmin ? 'Super Admin Portal' : 'School Admin Portal'}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="md:hidden text-blue-200 hover:text-white p-1 rounded-lg hover:bg-blue-800"
            aria-label="Close menu"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="p-4 flex-1 overflow-y-auto">
          <ul className="space-y-1.5">
            {isSuperAdmin ? (
              <>
                <li>
                  <Link
                    to="/superadmin/dashboard"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/superadmin/dashboard')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                    </svg>
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/registrations"
                    className={`flex items-center justify-between py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/superadmin/registrations')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Registrations
                    </div>
                    {pendingRegistrationsCount > 0 && (
                      <span className="bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full animate-pulse">
                        {pendingRegistrationsCount}
                      </span>
                    )}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/payment-reviews"
                    className={`flex items-center justify-between py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/superadmin/payment-reviews')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                      Payment Reviews
                    </div>
                    {pendingReviewsCount > 0 && (
                      <span className="bg-amber-500 text-white text-xs font-bold px-2 py-0.5 rounded-full animate-pulse">
                        {pendingReviewsCount}
                      </span>
                    )}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/schools"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/superadmin/schools')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                    Schools
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/subscriptions"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/superadmin/subscriptions')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                    Subscriptions
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/analytics"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/superadmin/analytics')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    Analytics
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/reports"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/superadmin/reports')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Reports
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/audit-logs"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/superadmin/audit-logs')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                    </svg>
                    Audit Log
                  </Link>
                </li>
              </>
            ) : (
              <>
                <li>
                  <Link
                    to="/admin/dashboard"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/admin/dashboard')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                    </svg>
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/students"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/admin/students')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                    </svg>
                    Students
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/fees"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/admin/fees')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Fees
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/payments"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/admin/payments')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    Payments
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/analytics"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/admin/analytics')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    Analytics
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/reports"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/admin/reports')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Reports
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/subscription/history"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/admin/subscription/history')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Billing
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/audit-logs"
                    className={`flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                      isActive('/admin/audit-logs')
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-blue-100 hover:bg-blue-800 hover:text-white'
                    }`}
                  >
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                    </svg>
                    Audit Log
                  </Link>
                </li>
              </>
            )}
          </ul>
        </nav>

        {/* Footer Actions */}
        <div className="p-4 border-t border-blue-800 space-y-2 shrink-0">
          <Link
            to="/admin/profile"
            className={`flex items-center gap-3 py-2 px-3 rounded-lg text-sm font-medium transition ${
              isActive('/admin/profile')
                ? 'bg-blue-700 text-white'
                : 'text-blue-100 hover:bg-blue-800 hover:text-white'
            }`}
          >
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>Profile</span>
          </Link>
          {!isSuperAdmin && (
            <Link
              to="/admin/branding"
              className={`flex items-center gap-3 py-2 px-3 rounded-lg text-sm font-medium transition ${
                isActive('/admin/branding')
                  ? 'bg-blue-700 text-white'
                  : 'text-blue-100 hover:bg-blue-800 hover:text-white'
              }`}
            >
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
              </svg>
              <span>Branding</span>
            </Link>
          )}
          <Button
            variant="danger"
            size="md"
            onClick={handleLogout}
            className="w-full justify-center"
          >
            Logout
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen">
        {/* Top Bar Header */}
        <header className="bg-white border-b border-gray-200 sticky top-0 z-30 px-4 sm:px-6 py-3.5">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              {/* Hamburger Button for Mobile */}
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="md:hidden p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                aria-label="Open sidebar"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>

              <h2 className="text-base sm:text-lg font-semibold text-gray-900 truncate">
                {user?.schoolId ? 'School Admin' : 'Super Admin'}
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <NotificationBell />
              <Link
                to="/admin/profile"
                className="flex items-center space-x-3 hover:opacity-85 transition cursor-pointer p-1 rounded-lg"
                title="View Profile"
              >
                <span className="text-sm font-medium text-gray-700 hidden sm:inline-block">
                  {user?.name}
                </span>
                <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-xs">
                  {user?.name?.charAt(0) || 'A'}
                </div>
              </Link>
            </div>
          </div>
        </header>

        {/* Trial Banner — only for SCHOOL_ADMIN */}
        {!isSuperAdmin && <TrialBanner />}

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
