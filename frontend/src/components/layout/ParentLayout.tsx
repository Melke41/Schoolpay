import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useLanguage } from '../../i18n/LanguageContext';
import { LanguageToggle } from '../parent/LanguageToggle';
import { Button } from '../common/Button';
import { OfflineBanner } from '../common/OfflineBanner';
import { InstallPrompt } from '../common/InstallPrompt';

export const ParentLayout = () => {
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const { t } = useLanguage();

  const handleLogout = () => {
    logout();
    window.location.href = '/login';
  };

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col max-w-[430px] mx-auto border-x border-gray-200 relative">
      {/* Offline Banner */}
      <OfflineBanner message={t('offlineBanner')} />

      {/* Top Bar */}
      <header className="bg-blue-600 text-white px-4 py-3 shadow-xs">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight">SchoolPay</h1>
            <p className="text-xs text-blue-100">{user?.name || t('parent')}</p>
          </div>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="text-white hover:bg-blue-700 focus:ring-blue-400"
            >
              {t('logout')}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 overflow-y-auto">
        <Outlet />
      </main>

      {/* PWA Install Prompt for Parents */}
      <InstallPrompt />

      {/* Bottom Navigation */}
      <nav className="bg-white border-t border-gray-200 px-4 py-2 sticky bottom-0 z-30">
        <div className="flex justify-around">
          <Link
            to="/parent/home"
            className={`flex flex-col items-center py-1.5 px-4 rounded-lg transition ${
              isActive('/parent/home') ? 'text-blue-600 font-semibold' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            <span className="text-[11px] mt-1">{t('home')}</span>
          </Link>
          <Link
            to="/parent/pay"
            className={`flex flex-col items-center py-1.5 px-4 rounded-lg transition ${
              isActive('/parent/pay') ? 'text-blue-600 font-semibold' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-[11px] mt-1">{t('pay')}</span>
          </Link>
          <Link
            to="/parent/history"
            className={`flex flex-col items-center py-1.5 px-3 rounded-lg transition ${
              isActive('/parent/history') ? 'text-blue-600 font-semibold' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <span className="text-[11px] mt-1">{t('history')}</span>
          </Link>
          <Link
            to="/parent/profile"
            className={`flex flex-col items-center py-1.5 px-3 rounded-lg transition ${
              isActive('/parent/profile') ? 'text-blue-600 font-semibold' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            <span className="text-[11px] mt-1">{t('profile')}</span>
          </Link>
        </div>
      </nav>
    </div>
  );
};

export default ParentLayout;
