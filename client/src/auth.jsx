import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = loading
  const [meta, setMeta] = useState(null);
  useEffect(() => {
    api.get('/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null));
    api.get('/meta').then(setMeta).catch(() => {});
  }, []);
  const login = useCallback(async (email, password) => { const d = await api.post('/auth/login', { email, password }); setUser(d.user); return d.user; }, []);
  const register = useCallback(async (body) => { const d = await api.post('/auth/register', body); setUser(d.user); return d.user; }, []);
  const logout = useCallback(async () => { await api.post('/auth/logout'); setUser(null); }, []);
  return <Ctx.Provider value={{ user, setUser, login, register, logout, meta }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
/** Where each kind of account lands after signing in. */
export const homeFor = (u) => (u?.role === 'admin' ? '/admin' : u?.role === 'staff' ? '/workspace' : '/dashboard');
export const isStaff = (u) => u?.role === 'admin' || u?.role === 'staff';
