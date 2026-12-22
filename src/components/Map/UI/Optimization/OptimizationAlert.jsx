import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '../../../ui';

const OptimizationAlert = ({ notification, setNotification, setShowResults }) => {
  useEffect(() => {
    if (notification && notification.transient) {
      const timer = setTimeout(() => setNotification(null), 1500);
      return () => clearTimeout(timer);
    }
  }, [notification, setNotification]);

  if (!notification) return null;

  const isSuccess = notification.type === 'success';

  return (
    <div
      role="alertdialog"
      style={{ animation: 'meshrf-fade 0.2s ease-out' }}
      className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[800] rounded-[14px] bg-panel-solid/95 backdrop-blur-md border border-border shadow-popover px-6 py-5 text-center flex flex-col items-center gap-3 w-[min(90vw,320px)] text-ink"
    >
      <div
        className={[
          'w-11 h-11 rounded-full flex items-center justify-center border',
          isSuccess
            ? 'bg-good-soft border-good/40 text-good'
            : 'bg-bad-soft border-bad/40 text-bad',
        ].join(' ')}
      >
        {isSuccess ? <CheckCircle2 size={22} /> : <AlertCircle size={22} />}
      </div>

      <div className="space-y-1">
        <div className="text-sm font-semibold text-ink">
          {isSuccess ? 'Scan Complete' : 'Analysis Failed'}
        </div>
        <div className="text-xs text-ink-secondary leading-relaxed">
          {notification.message}
        </div>
      </div>

      {!notification.transient && (
        <Button
          variant={isSuccess ? 'primary' : 'secondary'}
          size="sm"
          className="w-full"
          onClick={() => {
            if (isSuccess) setShowResults(true);
            setNotification(null);
          }}
        >
          {isSuccess ? 'View Results' : 'Close'}
        </Button>
      )}
    </div>
  );
};

export default OptimizationAlert;
