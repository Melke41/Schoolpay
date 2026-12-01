import React, { useState, useEffect } from 'react';

interface OfflineBannerProps {
  message?: string;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({ message }) => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  const defaultMessage =
    '📵 You are offline — showing cached data. Payments require internet connection.';

  return (
    <div
      className="fixed top-0 left-0 right-0 z-50 bg-amber-800 text-white text-center py-2.5 px-4 text-[18px] md:text-[16px] font-medium shadow-md"
      style={{ animation: 'fade-in-up 200ms cubic-bezier(0.23, 1, 0.32, 1)' }}
    >
      {message || defaultMessage}
    </div>
  );
};

export default OfflineBanner;
