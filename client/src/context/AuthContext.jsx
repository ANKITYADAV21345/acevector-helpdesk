import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getToken, setToken } from '../api/client.js';
import { useI18n } from '../i18n/index.jsx';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { setLocale } = useI18n();
  const [user, setUser] = useState(null);
  const [leaveBalance, setLeaveBalance] = useState(null);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [demoError, setDemoError] = useState('');
  const [badges, setBadges] = useState({ unread_notifications: 0, open_tickets: 0, critical_safety: 0, awaiting_confirmation: 0 });
  const [bootstrapping, setBootstrapping] = useState(Boolean(getToken()));

  const loadDemoAccounts = useCallback(async () => {
    try {
      const d = await apiRequest('/auth/demo-accounts');
      setDemoAccounts(d.enabled ? d.accounts || [] : []);
      setDemoError('');
    } catch (err) {
      setDemoError(err?.message || 'Backend API unreachable (port 5000).');
    }
  }, []);

  useEffect(() => {
    loadDemoAccounts();
  }, [loadDemoAccounts]);

  const refreshMe = useCallback(async () => {
    if (!getToken()) { setUser(null); setBootstrapping(false); return; }
    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      setLeaveBalance(data.leave_balance);
      setBadges(data.badges);
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        setToken('');
        setUser(null);
      }
    } finally {
      setBootstrapping(false);
    }
  }, []);

  useEffect(() => { refreshMe(); }, [refreshMe]);

  const login = useCallback(async (email, password, remember = true) => {
    const data = await apiRequest('/auth/login', { method: 'POST', body: { email, password } });
    setToken(data.token, remember);
    setUser(data.user);
    if (data.user?.preferred_locale) setLocale(data.user.preferred_locale);
    refreshMe().catch(() => {});
    return data.user;
  }, [refreshMe, setLocale]);

  const switchDemo = useCallback(async (email, remember = true) => {
    const data = await apiRequest('/auth/demo-switch', { method: 'POST', body: { email } });
    setToken(data.token, remember);
    setUser(data.user);
    if (data.user?.preferred_locale) setLocale(data.user.preferred_locale);
    refreshMe().catch(() => {});
    return data.user;
  }, [refreshMe, setLocale]);

  const register = useCallback(async (payload) => {
    const data = await apiRequest('/auth/register', { method: 'POST', body: payload });
    setToken(data.token);
    setUser(data.user);
    refreshMe().catch(() => {});
    return data.user;
  }, [refreshMe]);

  const logout = useCallback(() => {
    setToken('');
    setUser(null);
    setLeaveBalance(null);
    setBadges({ unread_notifications: 0, open_tickets: 0, critical_safety: 0, awaiting_confirmation: 0 });
    window.location.hash = '';
  }, []);

  return (
    <AuthContext.Provider value={{ user, leaveBalance, demoAccounts, demoError, loadDemoAccounts, badges, bootstrapping, login, switchDemo, register, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
