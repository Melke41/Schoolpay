import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { LandingPage } from './pages/LandingPage';
import { LanguageProvider } from './i18n/LanguageContext';
import { RouteMetadataUpdater } from './components/common/RouteMetadataUpdater';
import { Toaster } from 'sonner';

const SecurityPage = lazy(()=>import("./pages/SecurityPage"));
const AdminLayout = lazy(() =>
  import('./components/layout/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const ParentLayout = lazy(() =>
  import('./components/layout/ParentLayout').then((m) => ({ default: m.ParentLayout }))
);

const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const SchoolRegistrationPage = lazy(() =>
  import('./pages/public/SchoolRegistrationPage').then((m) => ({
    default: m.SchoolRegistrationPage,
  }))
);
const UnauthorizedPage = lazy(() =>
  import('./pages/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage }))
);
const TrustPage = lazy(() => import("./pages/public/TrustPage").then(m => ({default: m.TrustPage})));
const PaymentPlansPage = lazy(() =>
  import('./pages/public/PaymentPlansPage').then((m) => ({
    default: m.PaymentPlansPage,
  }))
);

const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminStudentsPage = lazy(() =>
  import('./pages/admin/AdminStudentsPage').then((m) => ({ default: m.AdminStudentsPage }))
);
const AdminFeesPage = lazy(() =>
  import('./pages/admin/AdminFeesPage').then((m) => ({ default: m.AdminFeesPage }))
);
const AdminPaymentsPage = lazy(() =>
  import('./pages/admin/AdminPaymentsPage').then((m) => ({ default: m.AdminPaymentsPage }))
);
const AdminProfilePage = lazy(() =>
  import('./pages/admin/AdminProfilePage').then((m) => ({ default: m.AdminProfilePage }))
);
const SchoolBrandingPage = lazy(() =>
  import('./pages/admin/SchoolBrandingPage').then((m) => ({ default: m.SchoolBrandingPage }))
);
const SubscriptionPaymentPage = lazy(() =>
  import('./pages/admin/SubscriptionPaymentPage').then((m) => ({
    default: m.SubscriptionPaymentPage,
  }))
);
const SubscriptionPaymentResultPage = lazy(() =>
  import('./pages/admin/SubscriptionPaymentResultPage').then((m) => ({
    default: m.SubscriptionPaymentResultPage,
  }))
);
const SubscriptionHistoryPage = lazy(() =>
  import('./pages/admin/SubscriptionHistoryPage').then((m) => ({
    default: m.SubscriptionHistoryPage,
  }))
);
const AdminAnalyticsPage = lazy(() =>
  import('./pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminAnalyticsPage }))
);
const AdminReportsPage = lazy(() =>
  import('./pages/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminPaymentSettingsPage = lazy(() =>
  import('./pages/admin/AdminPaymentSettingsPage').then((m) => ({
    default: m.AdminPaymentSettingsPage,
  }))
);
const AuditLogPage = lazy(() =>
  import('./pages/admin/AuditLogPage').then((m) => ({ default: m.AuditLogPage }))
);

const SuperAdminDashboardPage = lazy(() =>
  import('./pages/superadmin/SuperAdminDashboardPage').then((m) => ({
    default: m.SuperAdminDashboardPage,
  }))
);
const SuperAdminSchoolsPage = lazy(() =>
  import('./pages/superadmin/SuperAdminSchoolsPage').then((m) => ({
    default: m.SuperAdminSchoolsPage,
  }))
);
const SuperAdminSubscriptionsPage = lazy(() =>
  import('./pages/superadmin/SuperAdminSubscriptionsPage').then((m) => ({
    default: m.SuperAdminSubscriptionsPage,
  }))
);
const SuperAdminAnalyticsPage = lazy(() =>
  import('./pages/superadmin/SuperAdminAnalyticsPage').then((m) => ({
    default: m.SuperAdminAnalyticsPage,
  }))
);
const SuperAdminReportsPage = lazy(() =>
  import('./pages/superadmin/SuperAdminReportsPage').then((m) => ({
    default: m.SuperAdminReportsPage,
  }))
);
const SuperAdminAuditPage = lazy(() =>
  import('./pages/superadmin/SuperAdminAuditPage').then((m) => ({
    default: m.SuperAdminAuditPage,
  }))
);
const SuperAdminRegistrationsPage = lazy(() =>
  import('./pages/superadmin/SuperAdminRegistrationsPage').then((m) => ({
    default: m.SuperAdminRegistrationsPage,
  }))
);
const SuperAdminPaymentReviewsPage = lazy(() =>
  import('./pages/superadmin/SuperAdminPaymentReviewsPage').then((m) => ({
    default: m.SuperAdminPaymentReviewsPage,
  }))
);

const ParentHomePage = lazy(() =>
  import('./pages/parent/ParentHomePage').then((m) => ({ default: m.ParentHomePage }))
);
const ParentPayPage = lazy(() =>
  import('./pages/parent/ParentPayPage').then((m) => ({ default: m.ParentPayPage }))
);
const ParentHistoryPage = lazy(() =>
  import('./pages/parent/ParentHistoryPage').then((m) => ({ default: m.ParentHistoryPage }))
);
const ParentProfilePage = lazy(() =>
  import('./pages/parent/ParentProfilePage').then((m) => ({ default: m.ParentProfilePage }))
);
const ParentPaymentResultPage = lazy(() =>
  import('./pages/parent/ParentPaymentResultPage').then((m) => ({
    default: m.ParentPaymentResultPage,
  }))
);

function PageLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="min-h-[75vh] flex flex-col items-center justify-center gap-3 px-4 py-12"
    >
      <div
        aria-hidden="true"
        className="h-9 w-9 rounded-full border-[3px] border-[#46319B]/20 border-t-[#46319B] motion-safe:animate-spin motion-reduce:animate-none"
      />
      <span className="text-[18px] md:text-[16px] font-medium text-[#4B4B53]">Loading…</span>
    </div>
  );
}

function App() {
  const initializeFromStorage = useAuthStore((state) => state.initializeFromStorage);

  useEffect(() => {
    initializeFromStorage();
  }, [initializeFromStorage]);

  return (
    <LanguageProvider>
      <Toaster
        position="top-center"
        richColors
        closeButton
        duration={4000}
        toastOptions={{
          style: {
            fontFamily: '"Avenir Next World", "Plus Jakarta Sans", Inter, sans-serif',
          },
          className: 'text-[18px] md:text-[16px] leading-relaxed',
          classNames: {
            title: 'text-[18px] md:text-[16px] font-semibold',
            description: 'text-[18px] md:text-[16px]',
            actionButton: 'text-[18px] md:text-[16px]',
            cancelButton: 'text-[18px] md:text-[16px]',
            error: 'bg-red-50 text-red-800 border-red-200',
            success: 'bg-green-50 text-green-800 border-green-200',
            warning: 'bg-amber-50 text-amber-800 border-amber-200',
            info: 'bg-blue-50 text-blue-800 border-blue-200',
          },
        }}
      />
      <BrowserRouter>
        <RouteMetadataUpdater />
        <Suspense fallback={<PageLoader />}>
          <Routes>
        {/* Public routes */}
        <Route
          path="/"
          element={
            <ErrorBoundary>
              <LandingPage />
            </ErrorBoundary>
          }
        />
        <Route
          path="/login"
          element={
            <ErrorBoundary>
              <LoginPage />
            </ErrorBoundary>
          }
        />
        <Route
          path="/register"
          element={
            <ErrorBoundary>
              <SchoolRegistrationPage />
            </ErrorBoundary>
          }
        />
        <Route
          path="/plans"
          element={
            <ErrorBoundary>
              <PaymentPlansPage />
            </ErrorBoundary>
          }
        />
        <Route path="/trust" element={<ErrorBoundary><TrustPage /></ErrorBoundary>} />
        <Route path="/pricing" element={<Navigate to="/plans" replace />} />
        <Route
          path="/unauthorized"
          element={
            <ErrorBoundary>
              <UnauthorizedPage />
            </ErrorBoundary>
          }
        />

        {/* Admin routes */}
        <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['SCHOOL_ADMIN', 'SUPER_ADMIN']}>
              <ErrorBoundary>
                <AdminLayout />
              </ErrorBoundary>
            </ProtectedRoute>
          }
        >
          <Route path="security" element={<SecurityPage />} />
          <Route
            path="dashboard"
            element={
              <ErrorBoundary>
                <AdminDashboardPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="students"
            element={
              <ErrorBoundary>
                <AdminStudentsPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="fees"
            element={
              <ErrorBoundary>
                <AdminFeesPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="payments"
            element={
              <ErrorBoundary>
                <AdminPaymentsPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="analytics"
            element={
              <ErrorBoundary>
                <AdminAnalyticsPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="reports"
            element={
              <ErrorBoundary>
                <AdminReportsPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="audit-logs"
            element={
              <ErrorBoundary>
                <AuditLogPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="profile"
            element={
              <ErrorBoundary>
                <AdminProfilePage />
              </ErrorBoundary>
            }
          />
          <Route
            path="branding"
            element={
              <ErrorBoundary>
                <SchoolBrandingPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="subscription/pay"
            element={
              <ErrorBoundary>
                <SubscriptionPaymentPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="subscription/payment/result"
            element={
              <ErrorBoundary>
                <SubscriptionPaymentResultPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="subscription/payment/sandbox"
            element={
              <ErrorBoundary>
                <SubscriptionPaymentPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="subscription/history"
            element={
              <ErrorBoundary>
                <SubscriptionHistoryPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="settings/payments"
            element={
              <ErrorBoundary>
                <AdminPaymentSettingsPage />
              </ErrorBoundary>
            }
          />
        </Route>

        {/* Super Admin routes */}
        <Route path="/superadmin" element={<Navigate to="/superadmin/dashboard" replace />} />
        <Route
          path="/superadmin"
          element={
            <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
              <ErrorBoundary>
                <AdminLayout />
              </ErrorBoundary>
            </ProtectedRoute>
          }
        >
          <Route path="security" element={<SecurityPage />} />
          <Route
            path="dashboard"
            element={
              <ErrorBoundary>
                <SuperAdminDashboardPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="schools"
            element={
              <ErrorBoundary>
                <SuperAdminSchoolsPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="registrations"
            element={
              <ErrorBoundary>
                <SuperAdminRegistrationsPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="payment-reviews"
            element={
              <ErrorBoundary>
                <SuperAdminPaymentReviewsPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="subscriptions"
            element={
              <ErrorBoundary>
                <SuperAdminSubscriptionsPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="analytics"
            element={
              <ErrorBoundary>
                <SuperAdminAnalyticsPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="reports"
            element={
              <ErrorBoundary>
                <SuperAdminReportsPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="audit-logs"
            element={
              <ErrorBoundary>
                <SuperAdminAuditPage />
              </ErrorBoundary>
            }
          />
        </Route>

        {/* Parent routes */}
        <Route path="/parent" element={<Navigate to="/parent/home" replace />} />
        <Route
          path="/parent"
          element={
            <ProtectedRoute allowedRoles={['PARENT']}>
              <ErrorBoundary>
                <ParentLayout />
              </ErrorBoundary>
            </ProtectedRoute>
          }
        >
          <Route path="security" element={<SecurityPage />} />
          <Route
            path="home"
            element={
              <ErrorBoundary>
                <ParentHomePage />
              </ErrorBoundary>
            }
          />
          <Route
            path="pay"
            element={
              <ErrorBoundary>
                <ParentPayPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="history"
            element={
              <ErrorBoundary>
                <ParentHistoryPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="profile"
            element={
              <ErrorBoundary>
                <ParentProfilePage />
              </ErrorBoundary>
            }
          />
          <Route
            path="payment/result"
            element={
              <ErrorBoundary>
                <ParentPaymentResultPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="payment/sandbox"
            element={
              <ErrorBoundary>
                <ParentPayPage />
              </ErrorBoundary>
            }
          />
          </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </LanguageProvider>
  );
}

export default App;
