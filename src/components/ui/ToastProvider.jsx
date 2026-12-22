/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext({
  toast: () => {},
});

export const useToast = () => useContext(ToastContext);

const TONE_STYLES = {
  success: {
    border: 'border-good/40',
    iconClass: 'text-good',
    Icon: CheckCircle2,
  },
  error: {
    border: 'border-bad/40',
    iconClass: 'text-bad',
    Icon: AlertCircle,
  },
  info: {
    border: 'border-border-strong',
    iconClass: 'text-accent',
    Icon: Info,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, message, type = 'info', duration = 3500 }) => {
      const id = ++idRef.current;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type }]);
      if (duration > 0) {
        window.setTimeout(() => dismiss(id), duration);
      }
      return id;
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[900] flex flex-col gap-2 max-w-[340px] w-[calc(100vw-2rem)] pointer-events-none"
      >
        {toasts.map((item) => {
          const tone = TONE_STYLES[item.type] || TONE_STYLES.info;
          const Icon = tone.Icon;
          return (
            <div
              key={item.id}
              style={{ animation: 'meshrf-slide-up 0.2s ease-out' }}
              className={[
                'pointer-events-auto flex items-start gap-2.5 p-3 rounded-[10px] bg-panel backdrop-blur-md border shadow-popover text-ink',
                tone.border,
              ].join(' ')}
            >
              <Icon size={16} className={['shrink-0 mt-0.5', tone.iconClass].join(' ')} />
              <div className="flex-1 min-w-0">
                {item.title && <div className="text-xs font-semibold leading-tight">{item.title}</div>}
                {item.message && (
                  <div className="text-xs text-ink-secondary leading-snug mt-0.5 break-words">
                    {item.message}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="text-ink-muted hover:text-ink p-0.5 rounded cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
