import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AdminLayout } from './components/layout/AdminLayout';
import { ParentLayout } from './components/layout/ParentLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminStudentsPage } from './pages/admin/AdminStudentsPage';
import { AdminFeesPage } from './pages/admin/AdminFeesPage';
import { AdminPaymentsPage } from './pages/admin/AdminPaymentsPage';
import { AdminProfilePage } from './pages/admin/AdminProfilePage';
import { SchoolBrandingPage } from './pages/admin/SchoolBrandingPage';
import { SuperAdminDashboardPage } from './pages/superadmin/SuperAdminDashboardPage';
import { SuperAdminSchoolsPage } from './pages/superadmin/SuperAdminSchoolsPage';
import { SuperAdminSubscriptionsPage } from './pages/superadmin/SuperAdminSubscriptionsPage';
import { SubscriptionPaymentPage } from './pages/admin/SubscriptionPaymentPage';
import { SubscriptionPaymentResultPage } from './pages/admin/SubscriptionPaymentResultPage';
import { SubscriptionHistoryPage } from './pages/admin/SubscriptionHistoryPage';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminPaymentSettingsPage } from './pages/admin/AdminPaymentSettingsPage';
import { AuditLogPage } from './pages/admin/AuditLogPage';
import { SuperAdminAnalyticsPage } from './pages/superadmin/SuperAdminAnalyticsPage';
import { SuperAdminReportsPage } from './pages/superadmin/SuperAdminReportsPage';
import { SuperAdminAuditPage } from './pages/superadmin/SuperAdminAuditPage';
import { SuperAdminRegistrationsPage } from './pages/superadmin/SuperAdminRegistrationsPage';
import { SuperAdminPaymentReviewsPage } from './pages/superadmin/SuperAdminPaymentReviewsPage';
import { SchoolRegistrationPage } from './pages/public/SchoolRegistrationPage';
import { LandingPage } from './pages/LandingPage';
import { LanguageProvider } from './i18n/LanguageContext';
import { ParentHomePage } from './pages/parent/ParentHomePage';
import { ParentPayPage } from './pages/parent/ParentPayPage';
import { ParentHistoryPage } from './pages/parent/ParentHistoryPage';
import { ParentProfilePage } from './pages/parent/ParentProfilePage';
import { ParentPaymentResultPage } from './pages/parent/ParentPaymentResultPage';
import { Toaster } from 'sonner';

function App() {
  const initializeFromStorage = useAuthStore((state) => state.initializeFromStorage);

  useEffect(() => {
    initializeFromStorage();
  }, [initializeFromStorage]);

  return (
    <>
      <Toaster
        position="top-center"
        richColors
        closeButton
        duration={4000}
        toastOptions={{
          style: {
            fontFamily: 'Inter, sans-serif',
            fontSize: '14px',
          },
          classNames: {
            error: 'bg-red-50 text-red-800 border-red-200',
            success: 'bg-green-50 text-green-800 border-green-200',
            warning: 'bg-amber-50 text-amber-800 border-amber-200',
            info: 'bg-blue-50 text-blue-800 border-blue-200',
          },
        }}
      />
      <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route
          path="/"
          element={
            <LanguageProvider>
              <ErrorBoundary>
                <LandingPage />
              </ErrorBoundary>
            </LanguageProvider>
          }
        />
        <Route
          path="/login"
          element={
            <LanguageProvider>
              <ErrorBoundary>
                <LoginPage />
              </ErrorBoundary>
            </LanguageProvider>
          }
        />
        <Route
          path="/register"
          element={
            <LanguageProvider>
              <ErrorBoundary>
                <SchoolRegistrationPage />
              </ErrorBoundary>
            </LanguageProvider>
          }
        />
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
            <LanguageProvider>
              <ProtectedRoute allowedRoles={['PARENT']}>
                <ErrorBoundary>
                  <ParentLayout />
                </ErrorBoundary>
              </ProtectedRoute>
            </LanguageProvider>
          }
        >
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
    </BrowserRouter>
    </>
  );
}

export default App;
