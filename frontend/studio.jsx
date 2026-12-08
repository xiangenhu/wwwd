import { useEffect, useRef, useState } from 'react';
import { useAuth } from './auth.jsx';
import { usePreferences } from './preferences.jsx';
import { api } from './api.js';
import { helpFor, pageKey } from './help.js';

const canonicalSDK = 'https://oauth.skoonline.org/sdk/studio.js';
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
    helpHost = useRef(null);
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
      ['deliberate', '问心'],
      ['cases', '案例馆'],
      ['concepts', '要义'],
      ['corpus', '良知库'],
      ['architecture', '架构'],
      ['cultivation', '修行'],
    ].map(([id, label]) => ({ id, label: t(label), href: '#' + id, active: id === page })),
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
    login: { open: signIn },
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
            message: '账户已连接。AI 能力配置尚未接通；不会自动授权或切换付费来源。',
          };
        },
      },
    });
    widget.current = sdk.mountStudioHeader(host.current, latestConfig.current);
    return () => {
      widget.current?.destroy();
      help.current?.destroy();
      account.current?.destroy();
      widget.current = null;
    };
  }, [sdk, signedIn, profile?.id]);
  useEffect(() => {
    widget.current?.update(config);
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
        {failed && (
          <p role="status">
            工作室控件暂不可用。<a href="/api/auth/login">登录</a>
          </p>
        )}
      </div>
      <div ref={accountHost} />
      <div ref={helpHost} />
    </>
  );
}
