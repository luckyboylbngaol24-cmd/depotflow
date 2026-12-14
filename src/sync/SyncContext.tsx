import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { syncEngine, type SyncSnapshot } from './syncEngine';

interface SyncContextValue extends SyncSnapshot {
  syncNow: () => Promise<{ synced: number; failed: number }>;
  retryAllFailed: () => Promise<{ synced: number; failed: number }>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export const SyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [snapshot, setSnapshot] = useState<SyncSnapshot>({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isSyncing: false,
    cloudConfigured: false,
    pendingCount: 0,
    failedCount: 0,
    lastSyncedAt: null,
    lastError: null,
  });

  useEffect(() => {
    const unsub = syncEngine.subscribe(setSnapshot);

    const handleOnline = () => {
      void syncEngine.notifyListeners();
      void syncEngine.flushQueue();
    };
    const handleOffline = () => {
      void syncEngine.notifyListeners();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncEngine.flushQueue();
      }
    };
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'TRIGGER_SYNC') {
        void syncEngine.flushQueue();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    navigator.serviceWorker?.addEventListener('message', handleSwMessage);

    return () => {
      unsub();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      navigator.serviceWorker?.removeEventListener('message', handleSwMessage);
    };
  }, []);

  const syncNow = useCallback(async () => syncEngine.flushQueue(), []);
  const retryAllFailed = useCallback(async () => syncEngine.retryAllFailed(), []);

  return (
    <SyncContext.Provider value={{ ...snapshot, syncNow, retryAllFailed }}>
      {children}
    </SyncContext.Provider>
  );
};

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) {
    throw new Error('useSync harus digunakan di dalam SyncProvider');
  }
  return ctx;
}
