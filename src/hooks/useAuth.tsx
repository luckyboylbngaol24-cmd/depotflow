import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getActiveSession,
  hasOwnerAccount,
  logoutOwner,
  type AuthSessionState,
} from '../services/authService';
import { generateDailyReminders, refreshOverdueReceivables } from '../services/reminderService';
import { requestPersistentStorage } from '../lib/storagePersistence';

interface AuthContextValue {
  loading: boolean;
  hasAccount: boolean;
  session: AuthSessionState | null;
  refreshAuth: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [hasAccount, setHasAccount] = useState(false);
  const [session, setSession] = useState<AuthSessionState | null>(null);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const [accountExists, activeSess] = await Promise.all([hasOwnerAccount(), getActiveSession()]);
      setHasAccount(accountExists);
      setSession(activeSess);
      if (activeSess) {
        void requestPersistentStorage();
        await refreshOverdueReceivables(activeSess.ownerId);
        await generateDailyReminders(activeSess.ownerId);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const signOut = useCallback(async () => {
    await logoutOwner();
    setSession(null);
  }, []);

  return (
    <AuthContext.Provider value={{ loading, hasAccount, session, refreshAuth, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider');
  return ctx;
}
