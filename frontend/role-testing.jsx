import { useState } from 'react';
import { useAuth } from './auth.jsx';
import { api } from './api.js';
import { clearPrivateCache } from './session.js';

export function RoleTesting() {
  const { access } = useAuth();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  if (!access.administrator && !access.testing) return null;
  const change = async (role) => {
    setPending(true);
    setError('');
    try {
      if (role) {
        const tabId = crypto.randomUUID();
        const response = await api('/api/testing/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role, tabId }),
        });
        if (!response.ok) throw new Error('无法开始测试。请确认工作室登录仍然有效。');
        const result = await response.json();
        sessionStorage.setItem('wwwd_test_session', JSON.stringify({ token: result.token, tabId }));
      } else {
        const response = await api('/api/testing/end', { method: 'POST' });
        if (!response.ok && ![403, 410].includes(response.status))
          throw new Error('无法确认测试结束，请重试。');
        sessionStorage.removeItem('wwwd_test_session');
      }
      clearPrivateCache(sessionStorage);
      window.location.reload();
    } catch (error) {
      setError(error.message);
      setPending(false);
    }
  };
  return (
    <aside className="role-testing" aria-label="角色测试">
      {access.testing ? (
        <>
          <strong>合成测试 · {access.role}</strong>
          <p>真实管理员身份保留。数据仅为临时测试记录；AI 为固定输出，邮件和外部记录已禁用。</p>
          <p>
            到期：{new Date(access.testing.expiresAt).toLocaleTimeString()}
            。服务重启或切换实例后测试会安全结束。
          </p>
          <button disabled={pending} onClick={() => change(null)}>
            返回我的账户
          </button>
        </>
      ) : (
        <>
          <strong>管理员 · 角色测试</strong>
          <p>测试使用独立的合成身份，最长 15 分钟。</p>
          <button disabled={pending} onClick={() => change('learner')}>
            测试学习者
          </button>{' '}
          <button disabled={pending} onClick={() => change('administrator')}>
            测试管理员
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </aside>
  );
}
