import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';

export const AdminLayout = () => {
  const location = useLocation();
  const { user, logout } = useAuthStore();

  const handleLogout = () => {
    logout();
    window.location.href = '/login';
  };

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="flex">
        {/* Sidebar */}
        <aside className="w-64 bg-blue-900 min-h-screen text-white fixed left-0 top-0">
          <div className="p-4 border-b border-blue-800">
            <h1 className="text-xl font-bold">SchoolPay</h1>
            <p className="text-sm text-blue-200 mt-1">Admin Portal</p>
          </div>
          
          <nav className="p-4">
            <ul className="space-y-2">
              <li>
                <Link
                  to="/admin/dashboard"
                  className={`block py-2 px-3 rounded ${isActive('/admin/dashboard') ? 'bg-blue-700' : 'hover:bg-blue-800'}`}
                >
                  Dashboard
                </Link>
              </li>
              <li>
                <Link
                  to="/admin/students"
                  className={`block py-2 px-3 rounded ${isActive('/admin/students') ? 'bg-blue-700' : 'hover:bg-blue-800'}`}
                >
                  Students
                </Link>
              </li>
              <li>
                <Link
                  to="/admin/fees"
                  className={`block py-2 px-3 rounded ${isActive('/admin/fees') ? 'bg-blue-700' : 'hover:bg-blue-800'}`}
                >
                  Fees
                </Link>
              </li>
              <li>
                <Link
                  to="/admin/payments"
                  className={`block py-2 px-3 rounded ${isActive('/admin/payments') ? 'bg-blue-700' : 'hover:bg-blue-800'}`}
                >
                  Payments
                </Link>
              </li>
            </ul>
          </nav>

          <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-blue-800 space-y-2">
            <Link
              to="/admin/profile"
              className={`flex items-center gap-2.5 py-2 px-3 rounded text-sm transition ${
                isActive('/admin/profile') ? 'bg-blue-700 text-white' : 'text-blue-100 hover:bg-blue-800'
              }`}
            >
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Profile</span>
            </Link>
            <button
              onClick={handleLogout}
              className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 text-sm font-medium"
            >
              Logout
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <div className="ml-64 flex-1">
          {/* Top Bar */}
          <header className="bg-white shadow-sm px-6 py-4">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-lg font-semibold text-gray-800">
                  {user?.schoolId ? 'School Admin' : 'Super Admin'}
                </h2>
              </div>
              <Link to="/admin/profile" className="flex items-center space-x-4 hover:opacity-80 transition cursor-pointer">
                <span className="text-gray-600">{user?.name}</span>
                <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white font-bold">
                  {user?.name?.charAt(0)}
                </div>
              </Link>
            </div>
          </header>

          {/* Page Content */}
          <main className="p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
};
