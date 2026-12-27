import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, setApiAuthToken } from '../lib/api';
import type { UserRole } from '../crypto/types';

export interface DemoUser {
  user_id: string;
  username: string;
  display_name: string;
  role: UserRole;
  dept_id: string | null;
  witness_id: string | null;
  email: string;
  title: string;
}

interface AuthContextValue {
  user: DemoUser | null;
  accounts: DemoUser[];
  loading: boolean;
  loginAs: (userId: string) => Promise<DemoUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<DemoUser | null>(null);
  const [accounts, setAccounts] = useState<DemoUser[]>([]);
  const [loading, setLoading] = useState(true);

  const loginAs = useCallback(async (userId: string) => {
    const res = await apiFetch<{ token: string; user: DemoUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ user_id: userId }),
    });
    setApiAuthToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    setApiAuthToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ accounts: DemoUser[] }>('/auth/demo-accounts');
        if (!active) return;
        setAccounts(res.accounts);
        // Auto-authenticate Super Admin demo account for immediate interactive exploration
        const admin = res.accounts.find((a) => a.role === 'SUPER_ADMIN');
        if (admin) {
          await loginAs(admin.user_id);
        }
      } catch {
        // Ignore initial load error
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loginAs]);

  return (
    <AuthContext.Provider value={{ user, accounts, loading, loginAs, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
