import { createContext, useContext, useEffect, useState } from 'react';
import { api, authHeaders } from './api.js';
import { clearLegacyTokens, clearPrivateCache } from './session.js';
import { studioLoginPath } from './studio-login-binding.mjs';

const AuthContext = createContext(null);
const TOKEN_KEY = 'wwwd_gateway_token';

export function captureToken() {
  return clearLegacyTokens(window.location.href, sessionStorage, (url) =>
    history.replaceState(null, '', url),
  );
}

function signIn(method = 'google', { signal, returnOnly } = {}) {
  if (signal?.aborted) return;
  const target = studioLoginPath(method, window.location);
  sessionStorage.removeItem(TOKEN_KEY);
  if (returnOnly) return target;
  window.location.assign(target);
}

export function AuthProvider({ initialToken, children }) {
  const [token, setToken] = useState(initialToken);
  const [profile, setProfile] = useState(null);
  const [access, setAccess] = useState({ role: 'anonymous', administrator: false });
  const [sessionStatus, setSessionStatus] = useState('loading');

  async function signOut(scope = 'application') {
    const response = await api(
      scope === 'studio' ? '/api/auth/logout/studio' : '/api/auth/logout',
      { method: 'POST' },
    );
    const result = await response.json().catch(() => ({}));
    if (response.ok || result.localSignedOut === true) {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem('wwwd_test_session');
      clearPrivateCache(sessionStorage);
      setToken('');
      setProfile(null);
      setAccess({ role: 'anonymous', administrator: false });
      setSessionStatus('anonymous');
    }
    if (!response.ok)
      throw Object.assign(new Error('退出工作室的确认失败，请重试。'), {
        localSignedOut: result.localSignedOut === true,
      });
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
        setAccess({ role: 'anonymous', administrator: false });
        setSessionStatus('anonymous');
      } else if (response.ok) {
        const data = await response.json();
        setProfile(data.profile || null);
        setAccess(data.access || { role: 'learner', administrator: false });
        setSessionStatus('authenticated');
      } else {
        setSessionStatus('error');
      }
    }
    loadProfile().catch(() => {
      if (!controller.signal.aborted) setSessionStatus('error');
    });
    return () => controller.abort();
  }, [token]);

  return (
    <AuthContext.Provider
      value={{ token, profile, access, signedIn: Boolean(profile), sessionStatus, signOut, signIn }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
