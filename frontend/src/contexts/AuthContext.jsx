import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, clearTokens, getAccessToken, setTokens, readStoredUser, storeUser } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(readStoredUser);
  const [booting, setBooting] = useState(() => Boolean(getAccessToken()));

  useEffect(() => {
    let alive = true;
    if (!getAccessToken()) {
      setBooting(false);
      return undefined;
    }
    api('/profile')
      .then((data) => {
        if (!alive) return;
        setUserState(data.user);
        storeUser(data.user);
      })
      .catch(() => {
        if (!alive) return;
        clearTokens();
        setUserState(null);
      })
      .finally(() => {
        if (alive) setBooting(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onLogout = () => {
      clearTokens();
      setUserState(null);
    };
    window.addEventListener('bfsi:logout', onLogout);
    return () => window.removeEventListener('bfsi:logout', onLogout);
  }, []);

  const setUser = useCallback((next) => {
    setUserState(next);
    storeUser(next);
  }, []);

  const signIn = useCallback((result) => {
    setTokens(result.tokens);
    setUserState(result.user);
    storeUser(result.user);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // Local logout should still work if the server call fails.
    }
    clearTokens();
    setUserState(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, booting, signIn, signOut, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
