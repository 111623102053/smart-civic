import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ACCESS_KEY,
  REFRESH_KEY,
  authApi,
  clearSession,
  getStoredUser,
  roleHome,
  storeSession,
} from '../lib/api';
import type { Role, User } from '../lib/types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (payload: { email: string; password: string; role: Role }) => Promise<User>;
  register: (role: Role, payload: Record<string, unknown>) => Promise<{ requiresApproval?: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => getStoredUser());
  const [loading, setLoading] = useState<boolean>(() => Boolean(localStorage.getItem(ACCESS_KEY)));

  const setUser = useCallback((next: User) => {
    setUserState(next);
    localStorage.setItem('smartcivic.user', JSON.stringify(next));
  }, []);

  const refreshUser = useCallback(async () => {
    if (!localStorage.getItem(ACCESS_KEY)) {
      setLoading(false);
      return;
    }
    try {
      const me = await authApi.me();
      setUser(me);
    } catch {
      // Token refresh is attempted by the axios interceptor; if it still fails, clear.
      if (!localStorage.getItem(REFRESH_KEY)) {
        clearSession();
        setUserState(null);
      }
    } finally {
      setLoading(false);
    }
  }, [setUser]);

  useEffect(() => {
    if (localStorage.getItem(ACCESS_KEY)) {
      void refreshUser();
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(
    async (payload: { email: string; password: string; role: Role }) => {
      const data = await authApi.login(payload);
      storeSession(data.accessToken, data.refreshToken, data.user);
      setUserState(data.user);
      return data.user as User;
    },
    [],
  );

  const register = useCallback(async (role: Role, payload: Record<string, unknown>) => {
    const data = await authApi.register(role, payload as unknown as Parameters<typeof authApi.register>[1]);
    if (data.requiresApproval) {
      return { requiresApproval: true, message: data.message };
    }
    if (data.accessToken) {
      storeSession(data.accessToken, data.refreshToken, data.user);
      setUserState(data.user);
    }
    return { requiresApproval: false, message: data.message };
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    try {
      if (refreshToken) await authApi.logout(refreshToken);
    } catch {
      // Ignore network errors on sign-out.
    }
    clearSession();
    setUserState(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refreshUser, setUser }),
    [user, loading, login, register, logout, refreshUser, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export { roleHome };
