import { createContext, useContext, useEffect, useState } from 'react';
import { api, authHeaders } from './api.js';
import { usePreferences } from './preferences.jsx';

const AuthContext = createContext(null);
const TOKEN_KEY = 'wwwd_gateway_token';

export function captureToken() {
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const token =
    url.searchParams.get('wwwd_token') ||
    url.searchParams.get('token') ||
    hash.get('wwwd_token') ||
    hash.get('token');
  if (!token) return sessionStorage.getItem(TOKEN_KEY) || '';
  sessionStorage.setItem(TOKEN_KEY, token);
  url.searchParams.delete('wwwd_token');
  url.searchParams.delete('token');
  if (hash.has('wwwd_token') || hash.has('token')) url.hash = '';
  history.replaceState(null, '', url);
  return token;
}

function signIn() {
  sessionStorage.removeItem(TOKEN_KEY);
  window.location.assign('/api/auth/login');
}

function displayName(profile, token) {
  if (profile?.identity?.name || profile?.identity?.email) {
    return profile.identity.name || profile.identity.email;
  }
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.name || payload.email || '已登录';
  } catch {
    return '已登录';
  }
}

export function AuthProvider({ initialToken, children }) {
  const [token, setToken] = useState(initialToken);
  const [profile, setProfile] = useState(null);

  async function signOut() {
    const response = await api('/api/auth/logout', { method: 'POST' });
    if (!response.ok) return;
    sessionStorage.removeItem(TOKEN_KEY);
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
    <AuthContext.Provider value={{ token, profile, signedIn: Boolean(profile), signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthBar() {
  const { token, profile, signedIn, signOut } = useAuth();
  const { t } = usePreferences();
  return (
    <div id="authBar" className="auth-bar">
      <span className="auth-bar-label">{t(signedIn ? '已化名 · ' : '匿名问心 · ')}</span>
      {signedIn ? (
        <>
          <span className="auth-bar-name">{displayName(profile, token)}</span>
          <button id="signOutBtn" className="auth-bar-btn" onClick={signOut}>
            {t('退')}
          </button>
        </>
      ) : (
        <button id="gatewaySignInBtn" className="auth-bar-btn" onClick={signIn}>
          {t('化名登入')}
        </button>
      )}
    </div>
  );
}

export function LoginLink() {
  const { signedIn } = useAuth();
  const { t } = usePreferences();
  return (
    <a
      className="login-btn"
      href="#"
      onClick={(event) => {
        event.preventDefault();
        if (!signedIn) signIn();
      }}
    >
      {t('入门')}
    </a>
  );
}
