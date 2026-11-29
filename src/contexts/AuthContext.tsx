import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ckcService, hasStaffPanelAccess } from '../services/ckcService';
import { AuthSession } from '../types/ckc';

interface AuthContextValue {
  session: AuthSession | null;
  setSession: (s: AuthSession | null) => void;
  signOut: () => void;
  isAdmin: boolean;
  isStaff: boolean;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSessionState] = useState<AuthSession | null>(() =>
    ckcService.getSession()
  );

  const setSession = useCallback((s: AuthSession | null) => {
    setSessionState(s);
  }, []);

  const signOut = useCallback(() => {
    ckcService.signOut();
    setSessionState(null);
  }, []);

  const refreshSession = useCallback(async () => {
    const refreshed = await ckcService.refreshSession();
    setSessionState(refreshed);
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const isAdmin = session?.user.role === 'admin';
  const isStaff = !!session && hasStaffPanelAccess(session.user);

  return (
    <AuthContext.Provider value={{ session, setSession, signOut, isAdmin, isStaff, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
