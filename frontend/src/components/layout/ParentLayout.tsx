import './portals.css';
import { useIdleTimeout } from '../../hooks/useIdleTimeout';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useLanguage } from '../../i18n/LanguageContext';
import { LanguageToggle } from '../parent/LanguageToggle';
import { Button } from '../common/Button';
import { OfflineBanner } from '../common/OfflineBanner';
import { InstallPrompt } from '../common/InstallPrompt';
import { SchoolPayLogo } from '../common/SchoolPayLogo';

export const ParentLayout = () => {
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const { t } = useLanguage();

  const handleLogout = async () => {
    await logout();
    window.location.href = '/login';
  };

  useIdleTimeout({onTimeout:handleLogout, enabled:!!user});

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="family min-h-screen bg-pearl flex flex-col w-full max-w-[720px] mx-auto border-x border-[#E1E7EC] relative shadow-subtle overflow-x-clip">
      {/* Offline Banner */}
      <OfflineBanner message={t('offlineBanner')} />

      {/* Top Bar: Glassmorphic FinTech Header */}
      <header className="glass-navbar border-b border-[#E1E7EC] px-3 sm:px-4 py-2.5 sticky top-0 z-30 transition-all">
        <div className="flex justify-between items-center gap-2">
          <div className="flex items-center shrink-0">
            <SchoolPayLogo variant="dark" size="sm" />
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageToggle />
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] hover:text-[#15151B] py-1.5 px-2.5 rounded-full whitespace-nowrap"
            >
              {t('logout')}
            </Button>
          </div>
        </div>
        {user?.name && (
          <div className="mt-1.5 pt-1.5 border-t border-[#E1E7EC] flex items-center justify-between gap-2 text-[18px] md:text-[16px] text-[#4B4B53]">
            <span className="min-w-0 flex-1 truncate">
              {t('welcomeBack')}, <strong className="text-[#15151B]">{user.name}</strong>
            </span>
            <Link to="/parent/security" className="text-[18px] md:text-[16px] bg-[#F3F2F9] text-[#46319B] border border-[#E1E7EC] px-2.5 py-0.5 rounded-full font-bold shrink-0 leading-snug">
              Security
            </Link>
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-3 sm:p-4 overflow-y-auto overscroll-contain pb-24 min-w-0">
        <Outlet />
      </main>

      {/* PWA Install Prompt for Parents */}
      <InstallPrompt />

      {/* Bottom Navigation: Frosted Glass FinTech Wallet Shell with Payoneer Royal Violet active states */}
      <nav className="bg-white/95 backdrop-blur-md border-t border-[#E1E7EC] px-1.5 py-2 sticky bottom-0 z-30 shadow-floating">
        <div className="grid grid-cols-4 gap-1 items-stretch">
          {/* Home */}
          <Link
            to="/parent/home"
            className={`flex flex-col items-center justify-center min-w-0 py-1.5 px-1 rounded-xl transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.96] motion-reduce:transform-none ${
              isActive('/parent/home')
                ? 'text-[#46319B] font-bold bg-[#F3F2F9]'
                : 'text-[#4B4B53] hover:text-[#15151B]'
            }`}
          >
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            <span className="text-[18px] md:text-[16px] leading-tight mt-0.5 whitespace-nowrap truncate max-w-full text-center">{t('home')}</span>
          </Link>

          {/* Pay */}
          <Link
            to="/parent/pay"
            className={`flex flex-col items-center justify-center min-w-0 py-1.5 px-1 rounded-xl transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.96] motion-reduce:transform-none ${
              isActive('/parent/pay')
                ? 'text-[#46319B] font-bold bg-[#F3F2F9]'
                : 'text-[#4B4B53] hover:text-[#15151B]'
            }`}
          >
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-[18px] md:text-[16px] leading-tight mt-0.5 whitespace-nowrap truncate max-w-full text-center">{t('pay')}</span>
          </Link>

          {/* History */}
          <Link
            to="/parent/history"
            className={`flex flex-col items-center justify-center min-w-0 py-1.5 px-1 rounded-xl transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.96] motion-reduce:transform-none ${
              isActive('/parent/history')
                ? 'text-[#46319B] font-bold bg-[#F3F2F9]'
                : 'text-[#4B4B53] hover:text-[#15151B]'
            }`}
          >
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <span className="text-[18px] md:text-[16px] leading-tight mt-0.5 whitespace-nowrap truncate max-w-full text-center">{t('history')}</span>
          </Link>

          {/* Profile */}
          <Link
            to="/parent/profile"
            className={`flex flex-col items-center justify-center min-w-0 py-1.5 px-1 rounded-xl transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.96] motion-reduce:transform-none ${
              isActive('/parent/profile')
                ? 'text-[#46319B] font-bold bg-[#F3F2F9]'
                : 'text-[#4B4B53] hover:text-[#15151B]'
            }`}
          >
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            <span className="text-[18px] md:text-[16px] leading-tight mt-0.5 whitespace-nowrap truncate max-w-full text-center">{t('profile')}</span>
          </Link>
        </div>
      </nav>
    </div>
  );
};

export default ParentLayout;
