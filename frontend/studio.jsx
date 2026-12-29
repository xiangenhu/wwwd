import { useEffect, useRef, useState } from 'react';
import { useAuth } from './auth.jsx';
import { usePreferences } from './preferences.jsx';
import { api } from './api.js';
import { helpFor, pageKey } from './help.js';
import { bindWWWDLogin } from './studio-login-binding.mjs';

const canonicalSDK = 'https://oauth.skoonline.org/sdk/studio.js';
async function profileAIRequest(path, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await api('/api/studio/genai/' + path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const value = await response.json();
  if (!response.ok) throw Error(value.error || '个人 AI 设置暂时不可用。');
  return value;
}
let pendingSDK;
function useStudio() {
  const [sdk, setSDK] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    pendingSDK ||= import(canonicalSDK).catch((error) => {
      pendingSDK = null;
      throw error;
    });
    pendingSDK
      .then((module) => {
        if (active) setSDK(module);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  return { sdk, failed };
}

export function StudioFooter() {
  const host = useRef(null);
  const { script } = usePreferences();
  const { sdk, failed } = useStudio();
  useEffect(() => {
    if (!sdk) return;
    const footer = sdk.mountStudioFooter(host.current, {
      appUrl: window.location.origin,
      language: script === 'tw' ? 'zh-Hant' : 'zh-Hans',
    });
    return () => footer.destroy();
  }, [sdk, script]);
  return (
    <div ref={host} data-studio-footer-host="">
      {failed && (
        <p role="status">
          工作室连接暂不可用 ·{' '}
          <a href="https://web.xiangenhu.info/" target="_blank" rel="noopener noreferrer">
            胡教授工作室
          </a>
        </p>
      )}
    </div>
  );
}

export function StudioHeader() {
  const host = useRef(null),
    accountHost = useRef(null),
    helpHost = useRef(null),
    loginHost = useRef(null),
    login = useRef(null);
  const widget = useRef(null),
    help = useRef(null),
    account = useRef(null);
  const { signedIn, profile, access, sessionStatus, signOut, signIn } = useAuth();
  const { script, select, theme, t } = usePreferences();
  const { sdk, failed } = useStudio();
  const [page, setPage] = useState(() => pageKey(window.location.hash));
  const current = useRef(null);
  current.current = { page, script, t, signedIn, access };

  useEffect(() => {
    const change = () => setPage(pageKey(window.location.hash));
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);

  const config = {
    appId: 'wwwd',
    appUrl: window.location.origin,
    pageKey: page,
    identity: { name: t('阳明何为'), subtitle: t('知行合一 · 活态门户'), home: '/' },
    navigation: [
      ...[
        ['deliberate', '问心'],
        ['cases', '案例馆'],
        ['concepts', '要义'],
        ['corpus', '良知库'],
        ['architecture', '架构'],
        ['cultivation', '修行'],
        ['public-demo', 'Public AI demo'],
      ].map(([id, label]) => ({
        id,
        label: t(label),
        href: id === 'public-demo' ? '/guest-demo.html' : '#' + id,
        active: id === page,
      })),
      publicStoryLink(script === 'tw' ? 'zh-Hant' : 'zh-Hans'),
    ],
    language: {
      value: script === 'tw' ? 'zh-Hant' : 'zh-Hans',
      options: [
        { value: 'zh-Hans', label: '简体中文' },
        { value: 'zh-Hant', label: '繁體中文' },
      ],
      change: (value) => select('script', value === 'zh-Hant' ? 'tw' : 'cn'),
    },
    theme: {
      value: theme,
      options: [
        { value: 'light', label: t('浅色') },
        { value: 'dark', label: t('深色') },
        { value: 'system', label: t('跟随系统') },
      ],
      change: (value) => select('theme', value),
    },
    languageCode: script === 'tw' ? 'zh-Hant' : 'zh-Hans',
    auth: { authenticated: signedIn, identity: profile?.identity, role: access.role },
    help: { open: () => help.current?.open() },
    feedback: { available: false, reason: t('反馈服务尚未接通；不会发送未经确认的报告。') },
    profile: { open: () => account.current?.open() },
    login: { open: () => login.current.open() },
    logoutApp: {
      open: async () => {
        try {
          await signOut();
          sdk?.markStudioApplicationSignOut({ appId: 'wwwd', confirmed: true });
        } catch (error) {
          if (error.localSignedOut)
            sdk?.markStudioApplicationSignOut({ appId: 'wwwd', confirmed: true });
          throw error;
        }
      },
    },
    logoutStudio: {
      open: async () => {
        try {
          await signOut('studio');
          sdk?.markStudioApplicationSignOut({ appId: 'wwwd', confirmed: true });
        } catch (error) {
          if (error.localSignedOut)
            sdk?.markStudioApplicationSignOut({ appId: 'wwwd', confirmed: true });
          throw error;
        }
      },
    },
  };
  const latestConfig = useRef(config);
  latestConfig.current = config;

  useEffect(() => {
    if (!sdk) return;
    const context = () => ({
      pageId: current.current.page,
      role: current.current.access.role,
      language: current.current.script === 'tw' ? 'zh-Hant' : 'zh-Hans',
      revision: '1',
    });
    help.current = sdk.mountContextualHelp(helpHost.current, {
      launcher: false,
      getContext: context,
      fallback: (ctx) => helpFor(ctx, current.current.t),
    });
    account.current = sdk.mountAccountLauncher(accountHost.current, {
      launcher: false,
      showOverallSetup: false,
      account: {
        load: async () => {
          const response = await api('/api/profile');
          if (!response.ok) throw new Error('请先登录。');
          const { profile } = await response.json();
          return {
            connected: true,
            details: [profile.identity.name || profile.identity.email, current.current.access.role],
            message: '账户已连接。个人 AI 模型须单独明确授权。',
          };
        },
      },
      genai: {
        capabilities: ['text'],
        load: () => profileAIRequest('settings'),
        refreshConnections: () => profileAIRequest('settings'),
        saveCapacities: (configuration) => profileAIRequest('capacities', configuration, 'PUT'),
        select: (connection, capability) =>
          profileAIRequest('selection', { connection, capability }, 'PUT'),
        connect: async (setup = {}) => {
          const result = await profileAIRequest('connect', {});
          if (result.action !== 'https://oauth.skoonline.org/genai/services/sso/consume')
            throw Error('AI 授权地址无效。');
          return sdk.openGenAISetup({
            handoff: result,
            container: setup.container,
            signal: setup.signal,
            onReady: setup.onReady,
            gatewayOrigin: 'https://oauth.skoonline.org',
            t,
          });
        },
        disconnect: () => profileAIRequest('connection', {}, 'DELETE'),
      },
      smtp: {
        load: async () => {
          const response = await api('/api/studio/smtp/status');
          if (!response.ok) throw Error('请先登录。');
          return response.json();
        },
      },
    });
    if (new URLSearchParams(window.location.search).has('profileAI')) account.current.open();
    login.current = bindWWWDLogin(
      loginHost.current,
      {
        language: current.current.script === 'tw' ? 'zh-Hant' : 'zh-Hans',
        t: (text) => current.current.t(text),
        signIn,
      },
      () => Promise.resolve(sdk),
    );
    widget.current = sdk.mountStudioHeader(host.current, latestConfig.current);
    return () => {
      widget.current?.destroy();
      login.current?.destroy();
      login.current = null;
      help.current?.destroy();
      account.current?.destroy();
      widget.current = null;
    };
  }, [sdk, signedIn, profile?.id]);
  useEffect(() => {
    widget.current?.update(config);
    login.current?.update({ language: script === 'tw' ? 'zh-Hant' : 'zh-Hans' });
    help.current?.update({
      getContext: () => ({
        pageId: page,
        role: current.current.access.role,
        language: script === 'tw' ? 'zh-Hant' : 'zh-Hans',
        revision: '1',
      }),
      fallback: (ctx) => helpFor(ctx, t),
    });
  }, [signedIn, profile, script, page, theme, sdk]);

  useEffect(() => {
    if (!sdk) return;
    if (sessionStatus === 'authenticated')
      sdk.completeStudioSession({ appId: 'wwwd', sessionStatus });
    else if (sessionStatus === 'anonymous')
      sdk.recognizeStudioSession({
        appId: 'wwwd',
        sessionStatus,
        eligible: true,
        startUrl: '/api/auth/login',
      });
  }, [sdk, sessionStatus]);

  return (
    <>
      <div ref={host} data-studio-header-host="" data-studio-header-reserve="">
        {failed && <p role="status">工作室控件暂不可用，请重新加载后重试。</p>}
      </div>
      <div ref={accountHost} />
      <div ref={helpHost} />
      <div ref={loginHost} />
    </>
  );
}

// The public story is a static document, outside the application router.
function publicStoryLink(locale) {
  const lang = String(locale || 'en').toLowerCase();
  if (/^zh[-_](?:tw|hk|hant)/.test(lang)) {
    return { id: 'usecases', label: '應用案例', href: '/usecases#zh-Hant' };
  }
  if (/^zh(?:$|[-_])/.test(lang)) {
    return { id: 'usecases', label: '应用案例', href: '/usecases#zh' };
  }
  return { id: 'usecases', label: 'Use cases', href: '/usecases' };
}
