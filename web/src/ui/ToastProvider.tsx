import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';

import styles from './Toast.module.scss';
import { ToastContext } from './toast';

const DISPLAY_MS = 4000;

type Toast = { id: number; message: string };

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((message: string) => {
    setToasts((t) => [...t, { id: nextId++, message }]);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.filter((toast) => toast.id !== id));
  }, []);

  return (
    <ToastContext value={notify}>
      {children}
      <div className={styles.region} role="status" aria-live="polite">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <button type="button" className={styles.toast} onClick={() => onDismiss(toast.id)}>
      {toast.message}
      <span className="visually-hidden"> (dismiss)</span>
    </button>
  );
}
