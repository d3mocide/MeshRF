import React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, CheckCircle2, X } from 'lucide-react';
import { Button } from '../ui';

const UpdatePrompt = () => {
  const sw = useRegisterSW({
    onRegistered() {},
    onRegisterError() {},
  });

  const offlineReadyState =
    sw && Array.isArray(sw.offlineReady) ? sw.offlineReady : [false, () => {}];
  const needUpdateState =
    sw && Array.isArray(sw.needUpdate) ? sw.needUpdate : [false, () => {}];

  const [offlineReady, setOfflineReady] = offlineReadyState;
  const [needUpdate, setNeedUpdate] = needUpdateState;
  const updateServiceWorker = sw?.updateServiceWorker;

  const close = () => {
    if (typeof setOfflineReady === 'function') setOfflineReady(false);
    if (typeof setNeedUpdate === 'function') setNeedUpdate(false);
  };

  if (!offlineReady && !needUpdate) return null;

  return (
    <div
      role="dialog"
      aria-label={needUpdate ? 'App update available' : 'Offline ready'}
      style={{
        top: 'calc(var(--safe-area-top) + 12px)',
        animation: 'meshrf-slide-up 0.25s ease-out',
      }}
      className="fixed right-3 z-[900] w-[300px] max-w-[calc(100vw-24px)] rounded-[10px] bg-panel backdrop-blur-md border border-border-strong shadow-popover p-3.5 text-ink"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          {needUpdate ? (
            <RefreshCw size={15} className="text-accent shrink-0" />
          ) : (
            <CheckCircle2 size={15} className="text-good shrink-0" />
          )}
          <h4 className="m-0 text-xs font-semibold text-ink">
            {needUpdate ? 'Update Available' : 'Ready for Offline Use'}
          </h4>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Dismiss"
          className="text-ink-muted hover:text-ink cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <p className="mt-1.5 mb-3 text-xs text-ink-secondary leading-relaxed">
        {needUpdate
          ? 'A newer version of meshRF is ready. Reload to apply updates.'
          : 'meshRF has been cached for offline field operation.'}
      </p>

      <div className="flex items-center gap-2">
        {needUpdate && (
          <Button
            variant="primary"
            size="xs"
            className="flex-1"
            onClick={() => updateServiceWorker(true)}
          >
            Reload Now
          </Button>
        )}
        <Button variant="secondary" size="xs" className="flex-1" onClick={close}>
          Dismiss
        </Button>
      </div>
    </div>
  );
};

export default UpdatePrompt;
