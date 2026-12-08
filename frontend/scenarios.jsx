import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  api,
  authHeaders,
  readCache,
  streamDeliberation,
  userCacheKey,
  writeCache,
} from './api.js';
import { useAuth } from './auth.jsx';
import { caseLibrary, CAT_KEY_BY_FULL, pillarData, scenarios } from './content.js';
import { Dialog } from './pillars.jsx';
import { usePreferences } from './preferences.jsx';

const ScenarioContext = createContext(null);
const examples = scenarios.map((scenario, index) => ({
  ...scenario,
  id: index,
  difficulty: ['浅', '中', '深', '深'][index % 4],
}));
const emptyStages = ['', '', '', ''];
const stageLabels = [
  ['未起分别之先 · 此境本然为何？', '视镜先净'],
  ['心中所动者，究为何意？', '名其所动，不掩其情'],
  ['良知所已知者，为何？', '是镜，非判'],
];

function useScenarios() {
  return useContext(ScenarioContext);
}

export function ScenarioProvider({ children }) {
  const { token, profile, signedIn } = useAuth();
  const { script, style, t } = usePreferences();
  const [health, setHealth] = useState(undefined);
  const [generated, setGenerated] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [selected, setSelected] = useState(0);
  const [draft, setDraft] = useState({ text: '', script: 'cn' });
  const visibleDraft = draft.script === 'cn' ? t(draft.text) : draft.text;
  const [mode, setMode] = useState('standard');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState({ status: 'idle', label: '问心待启', stages: emptyStages });
  const [invalid, setInvalid] = useState(false);
  const dialog = useRef(null);
  const output = useRef(null);
  const edited = useRef(false);
  const request = useRef(null);
  const generationRequest = useRef(null);
  const validationTimer = useRef(null);
  const latest = useRef({ token, script, style, mode, owner: profile?.id });
  useLayoutEffect(() => {
    latest.current = { token, script, style, mode, owner: profile?.id };
  }, [token, script, style, mode, profile?.id]);

  function open() {
    const modal = dialog.current;
    if (modal.open) return;
    modal.showModal();
    modal.querySelector('.scenario-modal-inner').scrollTop = 0;
  }

  function editDraft(text, inputScript = script) {
    edited.current = true;
    setDraft({ text, script: inputScript });
    setInvalid(false);
  }

  function choose(scenario) {
    setSelected(scenario.id);
    editDraft(scenario.full, 'cn');
    setPreview({
      scenario: scenario.full,
      label: scenario.difficulty
        ? `案例 · ${scenario.catFull} · 隐名 · 难度 ${scenario.difficulty}`
        : `案例 · ${scenario.catFull} · 隐名`,
    });
    open();
  }

  async function generate() {
    if (!signedIn || generating) return;
    const controller = new AbortController();
    generationRequest.current = controller;
    setGenerating(true);
    try {
      const response = await api('/api/scenario/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify({ count: 1, style }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('生成暂不可用，请稍后重试。');
      const data = await response.json(),
        item = data.scenarios?.[0];
      if (!item || typeof item.scenario !== 'string' || typeof item.title !== 'string')
        throw new Error('生成结果不完整。');
      if (controller.signal.aborted) return;
      const scenario = {
        ...item,
        catFull: examples.find((example) => example.cat === item.cat)?.catFull || '其他',
        id: 'generated-' + crypto.randomUUID(),
        full: item.scenario,
        excerpt: item.scenario.slice(0, 50) + '……',
        generated: true,
      };
      setGenerated((old) => [scenario, ...old]);
      setSelected(scenario.id);
      editDraft(scenario.full, 'cn');
    } catch (error) {
      if (!controller.signal.aborted)
        setResult({ status: 'error', label: error.message, stages: emptyStages });
    } finally {
      if (generationRequest.current === controller) {
        generationRequest.current = null;
        setGenerating(false);
      }
    }
  }

  function scrollToOutput() {
    if (dialog.current.open) output.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function showCached(cached, demo) {
    setPreview({
      scenario: cached.scenario,
      label: demo ? '案例 · 示例 · 隐名' : '案例 · 已缓存 · 隐名',
    });
    setResult({
      status: 'complete',
      label: demo ? '示例已生成' : '已读自缓存',
      stages: cached.stages,
    });
    if (!demo) scrollToOutput();
  }

  async function deliberate(scenario, settings, demoKey) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    const { style, mode } = settings;
    const started = Date.now();
    let stages = [...emptyStages];
    setResult({ status: 'streaming', label: '正在审心', stages });
    setPreview({ scenario, label: '案例 · 在审 · 隐名 · 实时 AI 问心' });
    scrollToOutput();

    try {
      const key = await userCacheKey(scenario, style, mode, settings.owner);
      if (signal.aborted) return;
      const cached = key && readCache(key);
      if (cached?.scenario === scenario) {
        showCached(cached, Boolean(demoKey));
        writeCache(demoKey, scenario, cached.stages);
        return;
      }

      await streamDeliberation({
        scenario,
        token: settings.token,
        mode,
        style,
        script: settings.script,
        signal,
        onChunk(index, text) {
          if (signal.aborted) return;
          stages = stages.map((stage, position) => (position === index ? stage + text : stage));
          setResult({ status: 'streaming', label: '正在审心', stages });
        },
      });
      if (signal.aborted) return;
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      setResult({ status: 'complete', label: `问心已成 · 历时 ${seconds} 秒`, stages });
      writeCache(key, scenario, stages, { style, mode });
      writeCache(demoKey, scenario, stages);
    } catch (error) {
      if (signal.aborted) return;
      setResult({
        status: 'error',
        label: '问心受阻 · ' + error.message,
        stages: stages.map(
          (stage) =>
            stage ||
            '（API 调用失败 · 请检查后端连接、API key 是否有效，或浏览器控制台之错误信息）',
        ),
      });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function submit() {
    if (!signedIn) {
      setResult({ status: 'error', label: '请先登录，再主动开始问心。', stages: emptyStages });
      return;
    }
    const scenario = visibleDraft.trim();
    if (scenario.length < 10) {
      clearTimeout(validationTimer.current);
      setInvalid(true);
      validationTimer.current = setTimeout(() => setInvalid(false), 1200);
      return;
    }
    // Passive readiness may time out during a cold start; an explicit action
    // reaches the authenticated endpoint and handles its current response.
    if (!request.current) void deliberate(scenario, latest.current);
  }

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    let active = true;

    async function initialize() {
      try {
        const response = await api('/api/health', { signal: controller.signal });
        if (!response.ok) throw new Error('Health check failed');
        const info = await response.json();
        if (active) setHealth(info);
      } catch {
        if (active) setHealth(null);
        return;
      } finally {
        clearTimeout(timeout);
      }
    }

    initialize().catch(() => {});
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
      request.current?.abort();
      generationRequest.current?.abort();
      clearTimeout(validationTimer.current);
    };
  }, []);

  useEffect(() => {
    request.current?.abort();
    generationRequest.current?.abort();
    setResult({ status: 'idle', label: '问心待启', stages: emptyStages });
    setPreview(null);
    setDraft({ text: '', script: 'cn' });
    setGenerated([]);
    setGenerating(false);
  }, [profile?.id]);

  return (
    <ScenarioContext.Provider
      value={{
        health,
        signedIn,
        generated,
        generating,
        selected,
        visibleDraft,
        mode,
        preview,
        result,
        invalid,
        dialog,
        output,
        open,
        choose,
        generate,
        editDraft,
        setMode,
        submit,
      }}
    >
      {children}
    </ScenarioContext.Provider>
  );
}

export function ScenarioCards() {
  const { generated, selected, choose } = useScenarios();
  const { t } = usePreferences();
  return (
    <div className="scenario-cards" id="scenarioCards">
      {[...generated, ...examples].map((scenario) => (
        <button
          type="button"
          key={scenario.id}
          className={'scenario-card' + (scenario.id === selected ? ' active' : '')}
          aria-label={t(`案例 · ${scenario.catFull} · ${scenario.title}`)}
          onClick={() => choose(scenario)}
        >
          <span className="sc-cat">{t(scenario.cat)}</span>
          <div className="sc-title">
            {t(scenario.title)}{' '}
            {scenario.generated && <small className="scenario-new">{t('· 新')}</small>}
          </div>
          <div className="sc-excerpt">{t(scenario.excerpt)}</div>
        </button>
      ))}
    </div>
  );
}

export function CaseGrid({ category }) {
  const { t } = usePreferences();
  return (
    <div className="case-grid" id="caseGrid">
      {caseLibrary
        .filter((entry) => category === 'all' || CAT_KEY_BY_FULL[entry.catFull] === category)
        .map((entry) => (
          <div
            className="case-tile"
            key={entry.title}
            data-cat-key={CAT_KEY_BY_FULL[entry.catFull] || 'other'}
            data-cat={entry.catFull}
          >
            <div className="case-tile-head">
              <span className="case-tile-cat">{t(entry.cat)}</span>
              <span className="case-tile-meta">{t(entry.time)}</span>
            </div>
            <h4>{t(entry.title)}</h4>
            <p>{t(entry.excerpt)}</p>
            <div className="case-tile-foot">
              <span className="case-tile-diag">{t(entry.diag)}</span>
              <span className="case-tile-difficulty">
                {Array.from({ length: 5 }, (_, index) => (
                  <span key={index} className={index < entry.diff ? 'dot' : 'dot dim'} />
                ))}
              </span>
            </div>
          </div>
        ))}
    </div>
  );
}

function TypingDots() {
  return (
    <>
      {' '}
      <span className="typing-dot" /> <span className="typing-dot" />{' '}
      <span className="typing-dot" />
    </>
  );
}

export function GenerateButton() {
  const { generate, generating, signedIn } = useScenarios();
  const { t } = usePreferences();
  return (
    <button
      className="ai-generate-btn"
      id="aiGenBtn"
      type="button"
      onClick={generate}
      disabled={generating || !signedIn}
      title={!signedIn ? t('请先登录') : undefined}
    >
      <span className="pulse" /> {t(generating ? '生成中' : 'AI 生成新案')}
      {generating && <TypingDots />}
    </button>
  );
}

export function OpenScenario() {
  const { open } = useScenarios();
  const { t } = usePreferences();
  return (
    <div className="open-modal-row">
      <button className="btn-primary" id="openModalBtn" type="button" onClick={open}>
        {t('始问心')} <span className="arrow">→</span>
      </button>
      <span className="open-modal-hint">{t('点案上之卡，或径开此问心之门')}</span>
    </div>
  );
}

function BackendBadge({ health }) {
  const { t } = usePreferences();
  if (health === undefined) return null;
  return (
    <div className="backend-badge-wrap">
      <div className={`backend-badge ${health ? 'connected' : 'offline'}`} id="backendBadge">
        <span className="backend-dot" />
        <span>
          {t(
            health
              ? health.model
                ? `已配置 · ${health.model} · 主动开始后生成`
                : '服务已连接 · 主动开始后生成'
              : '演示模式 · 后端未连',
          )}
        </span>
      </div>
    </div>
  );
}

function DeliberationOutput() {
  const { output, health, preview, result } = useScenarios();
  const { t } = usePreferences();
  const hasResults = result.status !== 'idle';
  const scenario = preview?.scenario || '';

  return (
    <div
      className="deliberation-output"
      ref={output}
      role="region"
      aria-live="polite"
      aria-label={t('问心结果 · 四阶')}
    >
      <div className="deliberation-header">
        <div className={`title ${result.status}`}>
          <span className="pulse-dot" /> {t(result.label)}
          {result.status === 'streaming' && <TypingDots />}
        </div>
        <BackendBadge health={health} />
        <div className="han">{t('致良知 · v1.2')}</div>
      </div>
      <div className="scenario-card-display">
        {preview && (
          <>
            {t(scenario.length > 100 ? scenario.slice(0, 100) + '……' : scenario)}
            <div className="meta">{t(preview.label)}</div>
          </>
        )}
      </div>
      {stageLabels.map(([heading, subtitle], index) => {
        const pillar = pillarData[index + 1];
        return (
          <div className="stage" key={pillar.num}>
            <div className="stage-marker">
              <div className="han">{t(pillar.han)}</div>
              <div className="num">{t(pillar.num)}</div>
            </div>
            <div className="stage-content">
              <h4>{t(heading)}</h4>
              <div className="stage-saying">{t(pillar.saying + ' · ' + subtitle)}</div>
              {hasResults && <div className="stream-target">{t(result.stages[index])}</div>}
            </div>
          </div>
        );
      })}
      <div className="action-card">
        <div className="label">{t('第四阶 · 知行合一 · 见诸行')}</div>
        <h3>
          <span className="han-action">{t('行')}</span>
          {t('七日内可行之一事')}
        </h3>
        {hasResults ? (
          <div className="stream-target">{t(result.stages[3])}</div>
        ) : (
          <div className="commit-row">
            <span className="commit-text">{t('知而不行，未为知也。')}</span>
            <button className="commit-btn" type="button">
              {t('立志')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ScenarioDialog() {
  const { dialog, visibleDraft, editDraft, invalid, mode, setMode, submit, result } =
    useScenarios();
  const { t } = usePreferences();

  return (
    <Dialog id="scenarioModal" className="scenario-modal" aria-label={t('问心')} dialog={dialog}>
      <div className="scenario-modal-inner">
        <div className="interface-shell">
          <div className="scenario-input">
            <label htmlFor="scenarioBox" className="scenario-label">
              {t('心中所困之事')}
            </label>
            <div className="scenario-label-sub">
              {t('请尽诚实之意，连同你不愿承认之感受一并书之')}
            </div>
            <textarea
              className="scenario-textarea"
              id="scenarioBox"
              placeholder={t('正在生成示例情境，请稍候……或自书所困之事于此。')}
              value={visibleDraft}
              style={invalid ? { borderColor: 'var(--vermillion)' } : undefined}
              aria-invalid={invalid || undefined}
              onChange={(event) => editDraft(event.target.value)}
            />
            <div className="meta-row">
              <span className="word-count">
                <em id="wordCount">{visibleDraft.length}</em> / {t('800 字')}
              </span>
              <span className="privacy-pledge">
                {t('登录后生成 · 内容经服务器发送给已配置的 AI 服务 · 请勿输入敏感资料')}
              </span>
            </div>
            <div className="submit-row">
              <button
                className="btn-primary"
                id="deliberateBtn"
                type="button"
                onClick={submit}
                disabled={result.status === 'streaming'}
              >
                {t('始问心')} <span className="arrow">→</span>
              </button>
              <select
                className="model-select"
                id="modeSelect"
                aria-label={t('问心模式')}
                value={mode}
                onChange={(event) => setMode(event.target.value)}
              >
                <option value="standard">{t('四阶之链 · 标准模式')}</option>
                <option value="deep">{t('深析模式 · 牟宗三注本')}</option>
                <option value="novice">{t('初学模式 · 白话浅释')}</option>
              </select>
            </div>
          </div>
          <DeliberationOutput />
        </div>
      </div>
    </Dialog>
  );
}
