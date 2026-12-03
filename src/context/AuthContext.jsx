import { createContext, useContext, useCallback, useMemo } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { signIn, signInAs, signOut } from '../services/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useLocalStorage('nirvana:pms-user', null);

  const login = useCallback(
    async (username, password) => {
      const profile = await signIn(username, password);
      setUser(profile);
      return profile;
    },
    [setUser]
  );

  const loginAs = useCallback(
    async (username) => {
      const profile = await signInAs(username);
      setUser(profile);
      return profile;
    },
    [setUser]
  );

  const logout = useCallback(async () => {
    await signOut();
    setUser(null);
  }, [setUser]);

  const value = useMemo(
    () => ({ user, isAuthenticated: Boolean(user), login, loginAs, logout }),
    [user, login, loginAs, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an <AuthProvider>');
  }
  return ctx;
}
