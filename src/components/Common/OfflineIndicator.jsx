import React, { useState, useEffect } from 'react';
import { WifiOff } from 'lucide-react';

const OfflineIndicator = () => {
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

  return (
    <div
      role="status"
      style={{
        bottom: 'calc(var(--safe-area-bottom) + 14px)',
        animation: 'meshrf-slide-up 0.2s ease-out',
      }}
      className="fixed left-1/2 -translate-x-1/2 z-[900] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-bad text-white text-xs font-semibold shadow-popover"
    >
      <WifiOff size={14} />
      <span>Offline Mode — Cached Data Only</span>
    </div>
  );
};

export default OfflineIndicator;
