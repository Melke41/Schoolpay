import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { AdminLayout } from './components/layout/AdminLayout';
import { ParentLayout } from './components/layout/ParentLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminStudentsPage } from './pages/admin/AdminStudentsPage';
import { AdminFeesPage } from './pages/admin/AdminFeesPage';
import { AdminPaymentsPage } from './pages/admin/AdminPaymentsPage';
import { AdminProfilePage } from './pages/admin/AdminProfilePage';
import { SuperAdminDashboardPage } from './pages/superadmin/SuperAdminDashboardPage';
import { SuperAdminSchoolsPage } from './pages/superadmin/SuperAdminSchoolsPage';
import { ParentHomePage } from './pages/parent/ParentHomePage';
import { ParentPayPage } from './pages/parent/ParentPayPage';
import { ParentHistoryPage } from './pages/parent/ParentHistoryPage';

function App() {
  const initializeFromStorage = useAuthStore((state) => state.initializeFromStorage);

  useEffect(() => {
    initializeFromStorage();
  }, [initializeFromStorage]);

  return (
    <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* Admin routes */}
        <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['SCHOOL_ADMIN', 'SUPER_ADMIN']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="students" element={<AdminStudentsPage />} />
          <Route path="fees" element={<AdminFeesPage />} />
          <Route path="payments" element={<AdminPaymentsPage />} />
          <Route path="profile" element={<AdminProfilePage />} />
        </Route>

        {/* Super Admin routes */}
        <Route path="/superadmin" element={<Navigate to="/superadmin/dashboard" replace />} />
        <Route
          path="/superadmin"
          element={
            <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route path="dashboard" element={<SuperAdminDashboardPage />} />
          <Route path="schools" element={<SuperAdminSchoolsPage />} />
        </Route>

        {/* Parent routes */}
        <Route path="/parent" element={<Navigate to="/parent/home" replace />} />
        <Route
          path="/parent"
          element={
            <ProtectedRoute allowedRoles={['PARENT']}>
              <ParentLayout />
            </ProtectedRoute>
          }
        >
          <Route path="home" element={<ParentHomePage />} />
          <Route path="pay" element={<ParentPayPage />} />
          <Route path="history" element={<ParentHistoryPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
