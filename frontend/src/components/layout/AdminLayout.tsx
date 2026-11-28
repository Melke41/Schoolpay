import { useState, useEffect, useCallback } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useQuery } from '@tanstack/react-query';
import { getPendingRegistrations, getSchoolBranding } from '../../api';
import { getPendingPaymentReviewsCount } from '../../api/payment-reviews';
import { useIdleTimeout } from '../../hooks/useIdleTimeout';
import { OfflineBanner } from '../common/OfflineBanner';
import { NotificationBell } from '../admin/NotificationBell';
import { TrialBanner } from '../admin/TrialBanner';
import { SchoolPayLogo } from '../common/SchoolPayLogo';

export const AdminLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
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
  const isAdminSession = user?.role === 'SCHOOL_ADMIN' || user?.role === 'SUPER_ADMIN';

  const handleIdleTimeout = useCallback(async () => {
    await logout();
    navigate('/login', { replace: true });
  }, [logout, navigate]);

  const { isWarning: isIdleWarning } = useIdleTimeout({
    onTimeout: handleIdleTimeout,
    enabled: isAdminSession,
  });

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

  // Format today's date for header badge
  const todayDateStr = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="min-h-screen bg-pearl flex flex-col relative font-sans">
      {/* Offline Banner */}
      <OfflineBanner />

      {/* Mobile Backdrop Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-navy-950/60 z-40 md:hidden backdrop-blur-xs transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar: Payoneer Obsidian #15151B with #46319B Royal Violet active tabs */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-60 bg-[#15151B] border-r border-[#252526] text-white flex flex-col transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand / Logo Section */}
        <div className="p-4 border-b border-[#252526] flex items-center justify-between">
          {!isSuperAdmin && branding ? (
            <div className="w-full bg-[#252526]/80 border border-[#38383F] rounded-2xl p-2.5 flex items-center gap-2.5 overflow-hidden">
              {branding.logoUrl ? (
                <img
                  src={branding.logoUrl}
                  alt="School logo"
                  className="w-9 h-9 object-contain rounded-xl bg-white p-0.5 shrink-0 shadow-xs outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                />
              ) : (
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-xs"
                  style={{ backgroundColor: branding.primaryColor || '#46319B' }}
                >
                  {branding.name?.substring(0, 2).toUpperCase() || 'SP'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{branding.name || 'SchoolPay'}</p>
                <p className="text-[10px] text-[#A896FF] font-medium truncate">
                  {branding.tagline || 'Powered by SchoolPay'}
                </p>
              </div>
            </div>
          ) : (
            <div className="w-full">
              <SchoolPayLogo variant="light" size="sm" showBadge badgeText={isSuperAdmin ? 'SUPER' : 'PORTAL'} />
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#252526] transition-colors ml-1 enabled:active:scale-[0.96] motion-reduce:transform-none"
            aria-label="Close menu"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="p-3 flex-1 overflow-y-auto overscroll-contain">
          <ul className="space-y-1">
            {isSuperAdmin ? (
              <>
                <li>
                  <Link
                    to="/superadmin/dashboard"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/superadmin/dashboard')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
                      />
                    </svg>
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/registrations"
                    className={`flex items-center justify-between py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/superadmin/registrations')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                        />
                      </svg>
                      Registrations
                    </div>
                    {pendingRegistrationsCount > 0 && (
                      <span className="bg-red-500 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full animate-pulse">
                        {pendingRegistrationsCount}
                      </span>
                    )}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/payment-reviews"
                    className={`flex items-center justify-between py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/superadmin/payment-reviews')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                        />
                      </svg>
                      Payment Reviews
                    </div>
                    {pendingReviewsCount > 0 && (
                      <span className="bg-amber-500 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full animate-pulse">
                        {pendingReviewsCount}
                      </span>
                    )}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/schools"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/superadmin/schools')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                      />
                    </svg>
                    Schools
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/subscriptions"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/superadmin/subscriptions')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                      />
                    </svg>
                    Subscriptions
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/analytics"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/superadmin/analytics')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                      />
                    </svg>
                    Analytics
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/reports"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/superadmin/reports')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    Reports
                  </Link>
                </li>
                <li>
                  <Link
                    to="/superadmin/audit-logs"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/superadmin/audit-logs')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"
                      />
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
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/admin/dashboard')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                      />
                    </svg>
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/students"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/admin/students')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                      />
                    </svg>
                    Students
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/fees"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/admin/fees')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    Fees
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/payments"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/admin/payments')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"
                      />
                    </svg>
                    Payments
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/analytics"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/admin/analytics')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                      />
                    </svg>
                    Analytics
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/reports"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/admin/reports')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    Reports
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/subscription/history"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/admin/subscription/history')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    Billing
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/audit-logs"
                    className={`flex items-center gap-3 py-2 px-3 rounded-xl text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none ${
                      isActive('/admin/audit-logs')
                        ? 'bg-[#46319B] text-white font-bold shadow-sm shadow-[#46319B]/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"
                      />
                    </svg>
                    Audit Log
                  </Link>
                </li>
              </>
            )}
          </ul>
        </nav>

        {/* Bottom Profile / Quick Actions */}
        <div className="p-3 border-t border-[#252526] space-y-2 shrink-0 bg-[#111116]">
          <div className="flex items-center justify-between px-2 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#46319B] flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm shadow-[#46319B]/30">
                {user?.name?.charAt(0) || 'A'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate max-w-[110px]">{user?.name}</p>
                <p className="text-[10px] text-slate-400 truncate">{isSuperAdmin ? 'Super Admin' : 'School Admin'}</p>
              </div>
            </div>
            <Link
              to="/admin/profile"
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#252526] transition"
              title="Profile Settings"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </Link>
          </div>

          <div className="flex gap-1.5 pt-1">
            {!isSuperAdmin && (
              <Link
                to="/admin/branding"
                className="flex-1 py-1.5 rounded-lg text-[11px] font-semibold text-center bg-[#252526] hover:bg-[#333338] text-slate-200 hover:text-white transition"
              >
                Branding
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="flex-1 py-1.5 rounded-lg text-[11px] font-semibold text-center bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 transition"
            >
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:ml-60 flex flex-col min-h-screen">
        {/* Top Bar Header: 64px Sticky Glassmorphic Navbar */}
        <header className="glass-navbar border-b border-[#E1E7EC] sticky top-0 z-30 px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Hamburger Button for Mobile */}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-xl focus:outline-none"
              aria-label="Open sidebar"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#15151B] tracking-tight">
                {isSuperAdmin ? 'Platform Management' : branding?.name || 'School Operations'}
              </span>
              <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F3F2F9] text-[#46319B] border border-[#E1E7EC]">
                {todayDateStr}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Subtle Session Security Indicator */}
            {isAdminSession && (
              <span
                className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-[background-color,color,border-color] duration-150 ease-out select-none ${
                  isIdleWarning
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-[#F3F2F9]/80 text-[#46319B] border-[#E1E7EC]'
                }`}
                title={
                  isIdleWarning
                    ? 'Inactivity warning active: session will lock in under 60 seconds'
                    : 'Session security active: auto-locks after 15 minutes of inactivity'
                }
                aria-label="15 minute inactivity auto-lock active"
              >
                <svg
                  className="w-3.5 h-3.5 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  />
                </svg>
                <span>15m Auto-Lock</span>
              </span>
            )}

            {/* Notification Bell */}
            <NotificationBell />

            {/* Quick Profile Pill */}
            <Link
              to="/admin/profile"
              className="flex items-center gap-2.5 p-1.5 pl-2.5 rounded-full bg-white hover:bg-[#F3F2F9] border border-[#E1E7EC] transition cursor-pointer shadow-2xs"
            >
              <span className="text-xs font-semibold text-[#15151B] hidden sm:inline-block">
                {user?.name}
              </span>
              <div className="w-7 h-7 bg-[#46319B] rounded-full flex items-center justify-center text-white text-xs font-bold shadow-xs">
                {user?.name?.charAt(0) || 'A'}
              </div>
            </Link>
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
