import { createContext, useContext, useEffect, useState } from 'react';
import { api, authHeaders } from './api.js';
import { clearLegacyTokens, clearPrivateCache } from './session.js';

const AuthContext = createContext(null);
const TOKEN_KEY = 'wwwd_gateway_token';

export function captureToken() {
  return clearLegacyTokens(window.location.href, sessionStorage, (url) =>
    history.replaceState(null, '', url),
  );
}

function signIn() {
  sessionStorage.removeItem(TOKEN_KEY);
  window.location.assign('/api/auth/login');
}

export function AuthProvider({ initialToken, children }) {
  const [token, setToken] = useState(initialToken);
  const [profile, setProfile] = useState(null);

  async function signOut() {
    const response = await api('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error('退出失败，请重试。');
    sessionStorage.removeItem(TOKEN_KEY);
    clearPrivateCache(sessionStorage);
    setToken('');
    setProfile(null);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function loadProfile() {
      const response = await api('/api/profile', {
        headers: authHeaders(token),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        setToken('');
        setProfile(null);
      } else if (response.ok) setProfile((await response.json()).profile || null);
    }
    loadProfile().catch(() => {});
    return () => controller.abort();
  }, [token]);

  return (
    <AuthContext.Provider value={{ token, profile, signedIn: Boolean(profile), signOut, signIn }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
