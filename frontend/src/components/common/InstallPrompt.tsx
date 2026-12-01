import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../i18n/LanguageContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const InstallPrompt: React.FC = () => {
  let t = (key: 'installApp' | 'installDescription' | 'notNow' | 'install'): string => {
    switch (key) {
      case 'installApp':
        return 'Install SchoolPay';
      case 'installDescription':
        return 'Add to your home screen for quick access to pay school fees anytime';
      case 'notNow':
        return 'Not now';
      case 'install':
        return 'Install App';
    }
  };

  try {
    const lang = useLanguage();
    if (lang && lang.t) {
      t = lang.t;
    }
  } catch {
    // Graceful fallback outside LanguageProvider
  }
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Check if already installed or dismissed within the last 7 days
    const alreadyDismissed = localStorage.getItem('schoolpay_install_dismissed');
    if (alreadyDismissed) {
      const dismissedTime = parseInt(alreadyDismissed, 10);
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
      if (!isNaN(dismissedTime) && Date.now() - dismissedTime < sevenDaysMs) {
        return;
      }
      localStorage.removeItem('schoolpay_install_dismissed');
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Show banner after 30 seconds of using the app
      const timer = setTimeout(() => setShowBanner(true), 30000);
      return () => clearTimeout(timer);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setShowBanner(false);
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    setShowBanner(false);
    setDismissed(true);
    // Remember dismissal for 7 days
    localStorage.setItem('schoolpay_install_dismissed', Date.now().toString());
  };

  if (!showBanner || dismissed) return null;

  return (
    <div
      className="fixed bottom-20 left-4 right-4 z-50 bg-white rounded-2xl shadow-xl border border-slate-200/80 p-4 mx-auto max-w-[430px]"
      style={{ animation: 'modal-scale-in 200ms cubic-bezier(0.23, 1, 0.32, 1)' }}
    >
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 bg-[#46319B] rounded-xl flex items-center justify-center shrink-0 shadow-xs">
          <span className="text-white text-xl">💳</span>
        </div>
        <div className="flex-1">
          <p className="font-semibold text-gray-900 text-[18px] md:text-[16px]">
            {t('installApp')}
          </p>
          <p className="text-gray-600 text-[18px] md:text-[16px] mt-0.5">
            {t('installDescription')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="text-gray-600 hover:text-gray-900 text-lg leading-none cursor-pointer p-1.5 rounded-full enabled:active:scale-[0.96] transition-transform duration-150"
          aria-label="Close"
        >
          ✕
        </button>
      </div>
      <div className="flex gap-2 mt-3">
        <button
          type="button"
          onClick={handleDismiss}
          className="flex-1 min-h-[44px] py-2.5 px-3 text-[18px] md:text-[16px] text-gray-700 border border-gray-200 rounded-xl hover:bg-gray-50 transition-[background-color,border-color] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer font-medium"
        >
          {t('notNow')}
        </button>
        <button
          type="button"
          onClick={handleInstall}
          className="flex-1 min-h-[44px] py-2.5 px-3 text-[18px] md:text-[16px] text-white bg-[#46319B] hover:bg-[#382580] rounded-xl font-medium transition-[background-color] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer shadow-xs"
        >
          {t('install')}
        </button>
      </div>
    </div>
  );
};

export default InstallPrompt;
