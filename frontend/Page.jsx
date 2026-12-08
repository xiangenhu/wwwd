import { useState } from 'react';
import { AuthBar, LoginLink } from './auth.jsx';
import { BookSection, PreferenceToggle, usePreferences } from './preferences.jsx';
import { PillarDialog, usePillar } from './pillars.jsx';
import {
  CaseGrid,
  GenerateButton,
  OpenScenario,
  ScenarioCards,
  ScenarioDialog,
} from './scenarios.jsx';

function Navigation() {
  const { t } = usePreferences();

  return (
    <nav className="topbar">
      <div className="brand">
        <span className="seal">{t('阳明')}</span>
        <div className="brand-text">
          {t(' 阳明何为 ')}
          <small>{t('知行合一 · 活态门户')}</small>
        </div>
      </div>
      <ul className="nav-mid">
        <li>
          <a href="#deliberate">{t('问心')}</a>
        </li>
        <li>
          <a href="#cases">{t('案例馆')}</a>
        </li>
        <li>
          <a href="#concepts">{t('要义')}</a>
        </li>
        <li>
          <a href="#corpus">{t('良知库')}</a>
        </li>
        <li>
          <a href="#architecture">{t('架构')}</a>
        </li>
        <li>
          <a href="#cultivation">{t('修行')}</a>
        </li>
      </ul>
      <div className="nav-right">
        <PreferenceToggle name="style" />
        <PreferenceToggle name="script" />
        <PreferenceToggle name="orient" />
        <LoginLink />
      </div>
    </nav>
  );
}

function Hero() {
  const { t } = usePreferences();

  return (
    <header className="hero">
      <div className="hero-left">
        <div className="hero-eyebrow reveal in">
          <span className="line"></span>
          <span>{t('阳明心学之活态门户 · 心学')}</span>
        </div>
        <div className="hero-han reveal delay-1 in">{t('知行合一')}</div>
        <h1 className="reveal delay-2 in">
          {t('当你面临艰难抉择时，')}
          <br />
          <em>{t('阳明先生会如何思、如何言、如何行？')}</em>
        </h1>
        <p className="hero-tagline reveal delay-3 in">
          {t(' 提出心中之困。让你的')}
          <em>{t('良知')}</em>
          {t('，借四句教而显照。所得非劝告——乃是一面明镜，与一项即行之事。 ')}
        </p>
        <p className="hero-tagline-classical reveal delay-3 in">
          {t(' 据《传习录》四句教而行 · 致良知于事上磨练 · 不替你决断，唯令你看清本心 ')}
        </p>
        <div className="hero-stats reveal delay-3 in">
          <div className="hero-stat">
            <div className="num">{'14,287'}</div>
            <div className="lbl">{t('已问心之事')}</div>
          </div>
          <div className="hero-stat">
            <div className="num">{'9,142'}</div>
            <div className="lbl">{t('已立之志')}</div>
          </div>
          <div className="hero-stat">
            <div className="num">{'71%'}</div>
            <div className="lbl">{t('七日内见行')}</div>
          </div>
          <div className="hero-stat">
            <div className="num">{'63,829'}</div>
            <div className="lbl">{t('良知库语段')}</div>
          </div>
        </div>
        <div className="hero-actions reveal delay-4 in">
          <a href="#deliberate" className="btn-primary">
            {t('问心 ')}
            <span className="arrow">{'→'}</span>
          </a>
          <a href="#concepts" className="btn-ghost">
            {t('阅心学要义')}
          </a>
        </div>
      </div>
      <div className="hero-right reveal delay-2 in">
        <div className="vertical-scroll">
          <div className="vcol">{t('心即理也')}</div>
          <div className="vcol muted">{t('知行本一')}</div>
          <div className="vcol tiny">
            {t('无善无恶心之体  有善有恶意之动  知善知恶是良知  为善去恶是格物')}
          </div>
          <div className="scroll-seal seal seal-vertical">{t('阳明印')}</div>
        </div>
      </div>
      <div className="scroll-hint">{t('入门 · 下行')}</div>
    </header>
  );
}

function Pillars() {
  const { t } = usePreferences();
  const { openPillar } = usePillar();
  return (
    <BookSection className="four-pillars" id="four">
      <div className="section-head">
        <div className="section-eyebrow">
          <span className="num">{t('壹')}</span>
          <span>{t('问心之纲领')}</span>
        </div>
        <h2 className="section-title">
          <span className="han">{t('四句教')}</span>
          {t('良知工夫之四阶')}
        </h2>
        <p className="section-sub">
          {t(
            ' 阳明先生晚年悟道之结晶——本门户每次"问心"之实工夫。 四阶非为修辞，乃是问心之实际链路：每一阶有其专责，亦有其防越界之闸。 ',
          )}
        </p>
      </div>
      <div className="pillars-grid">
        <button
          onClick={() => openPillar(1)}
          className="pillar reveal"
          type="button"
          data-pillar="1"
          aria-label={t('第一阶 · 心之体 · 启展释义')}
        >
          <div className="pillar-num">{t('第一阶')}</div>
          <div className="pillar-han">{t('心之体')}</div>
          <div className="pillar-saying">{t('无善无恶心之体')}</div>
          <p className="pillar-desc">
            {t(
              '褪去既有之框架。在念头、立场、惧与欲之先，此境本然之相为何？所惑非问题，乃是条件。',
            )}
          </p>
          <div className="pillar-fn">{t('澄心 · 视镜先净')}</div>
          <span className="pillar-expand" aria-hidden="true">
            {t('启展 ▸')}
          </span>
        </button>
        <button
          onClick={() => openPillar(2)}
          className="pillar reveal delay-1"
          type="button"
          data-pillar="2"
          aria-label={t('第二阶 · 意之动 · 启展释义')}
        >
          <div className="pillar-num">{t('第二阶')}</div>
          <div className="pillar-han">{t('意之动')}</div>
          <div className="pillar-saying">{t('有善有恶意之动')}</div>
          <p className="pillar-desc">
            {t('如实命名心中所动之欲。自卫、怨、求认可——皆当浮显出来，不掩，亦不自责。')}
          </p>
          <div className="pillar-fn">{t('察意 · 名其所动')}</div>
          <span className="pillar-expand" aria-hidden="true">
            {t('启展 ▸')}
          </span>
        </button>
        <button
          onClick={() => openPillar(3)}
          className="pillar reveal delay-2"
          type="button"
          data-pillar="3"
          aria-label={t('第三阶 · 良知 · 启展释义')}
        >
          <div className="pillar-num">{t('第三阶')}</div>
          <div className="pillar-han">{t('良知')}</div>
          <div className="pillar-saying">{t('知善知恶是良知')}</div>
          <p className="pillar-desc">
            {t('本门户不为人下判。它只是镜子——映照你良知所已知之事，使其在不被遮蔽时得以显现。')}
          </p>
          <div className="pillar-fn">{t('致良知 · 镜，非判')}</div>
          <span className="pillar-expand" aria-hidden="true">
            {t('启展 ▸')}
          </span>
        </button>
        <button
          onClick={() => openPillar(4)}
          className="pillar reveal delay-3"
          type="button"
          data-pillar="4"
          aria-label={t('第四阶 · 为善去恶 · 启展释义')}
        >
          <div className="pillar-num">{t('第四阶')}</div>
          <div className="pillar-han">{t('为善去恶')}</div>
          <div className="pillar-saying">{t('为善去恶是格物')}</div>
          <p className="pillar-desc">
            {t('知而不行，未为知也。当于今日，事上磨练——一项可即行之具体之事，非笼统之意向。')}
          </p>
          <div className="pillar-fn">{t('知行合一 · 见诸行')}</div>
          <span className="pillar-expand" aria-hidden="true">
            {t('启展 ▸')}
          </span>
        </button>
      </div>
    </BookSection>
  );
}

function Deliberation() {
  const { t } = usePreferences();

  return (
    <BookSection className="deliberation" id="deliberate">
      <div className="section-head">
        <div className="section-eyebrow">
          <span className="num">{t('贰')}</span>
          <span>{t('问心之实 · 现场演示')}</span>
        </div>
        <h2 className="section-title">
          <span className="han">{t('问心')}</span>
          {t('提出心中所困')}
        </h2>
        <p className="section-sub">
          {t(
            ' 下示一在审之案。可于八例之中择一观之，可自述其情，亦可由 AI 据日常之困重新生成新案。 四阶之链所返非劝告——乃是一面明镜，与一项即行之事。 ',
          )}
        </p>
      </div>

      <div className="scenario-picker">
        <div className="scenario-picker-head">
          <div className="scenario-picker-title">
            {t(' 择一范例 ')}
            <small>{t('八例涵盖家、伦、职、关、公、教、己、言之困')}</small>
          </div>
          <GenerateButton />
        </div>
        <ScenarioCards />
      </div>
      <OpenScenario />
    </BookSection>
  );
}

function CaseLibrary() {
  const { t } = usePreferences();
  const [category, setCategory] = useState('all');
  return (
    <BookSection className="case-library" id="cases">
      <div className="section-head">
        <div className="section-eyebrow">
          <span className="num">{t('叁')}</span>
          <span>{t('共学共修 · 案例馆')}</span>
        </div>
        <h2 className="section-title">
          <span className="han">{t('案例馆')}</span>
          {t('同修之困，亦自家之事上磨练')}
        </h2>
        <p className="section-sub">
          {t(
            ' 本馆所收，皆为同修匿名后回赠之案。每案附四阶之链与所立之志，可按类、按难度、按所涉心学概念检索。 读他人之困，亦自家工夫之一种。 ',
          )}
        </p>
      </div>
      <div className="filter-bar">
        <span className="filter-label">{t('类')}</span>
        <button
          className={category === 'all' ? 'filter-chip active' : 'filter-chip'}
          aria-pressed={category === 'all'}
          onClick={() => setCategory('all')}
          data-cat-key="all"
          aria-label={t('筛选 · 全部')}
        >
          {t('全部')}
        </button>
        <button
          className={category === 'family' ? 'filter-chip active' : 'filter-chip'}
          aria-pressed={category === 'family'}
          onClick={() => setCategory('family')}
          data-cat-key="family"
          aria-label={t('筛选 · 家庭')}
        >
          {t('家庭')}
        </button>
        <button
          className={category === 'ethics' ? 'filter-chip active' : 'filter-chip'}
          aria-pressed={category === 'ethics'}
          onClick={() => setCategory('ethics')}
          data-cat-key="ethics"
          aria-label={t('筛选 · 伦理')}
        >
          {t('伦理')}
        </button>
        <button
          className={category === 'work' ? 'filter-chip active' : 'filter-chip'}
          aria-pressed={category === 'work'}
          onClick={() => setCategory('work')}
          data-cat-key="work"
          aria-label={t('筛选 · 职场')}
        >
          {t('职场')}
        </button>
        <button
          className={category === 'relations' ? 'filter-chip active' : 'filter-chip'}
          aria-pressed={category === 'relations'}
          onClick={() => setCategory('relations')}
          data-cat-key="relations"
          aria-label={t('筛选 · 关系')}
        >
          {t('关系')}
        </button>
        <button
          className={category === 'civic' ? 'filter-chip active' : 'filter-chip'}
          aria-pressed={category === 'civic'}
          onClick={() => setCategory('civic')}
          data-cat-key="civic"
          aria-label={t('筛选 · 公民')}
        >
          {t('公民')}
        </button>
        <button
          className={category === 'education' ? 'filter-chip active' : 'filter-chip'}
          aria-pressed={category === 'education'}
          onClick={() => setCategory('education')}
          data-cat-key="education"
          aria-label={t('筛选 · 教育')}
        >
          {t('教育')}
        </button>
        <button
          className={category === 'self' ? 'filter-chip active' : 'filter-chip'}
          aria-pressed={category === 'self'}
          onClick={() => setCategory('self')}
          data-cat-key="self"
          aria-label={t('筛选 · 己身')}
        >
          {t('己身')}
        </button>
        <span className="filter-spacer"></span>
        <span className="filter-meta">
          {t('已收案 ')}
          <em>{'847'}</em>
          {t(' · 本月新增 ')}
          <em>{'92'}</em>
        </span>
      </div>
      <CaseGrid category={category} />
    </BookSection>
  );
}

function Concepts() {
  const { t } = usePreferences();

  return (
    <BookSection className="knowledge" id="concepts">
      <div className="section-head">
        <div className="section-eyebrow">
          <span className="num">{t('肆')}</span>
          <span>{t('根基 · 心学要义')}</span>
        </div>
        <h2 className="section-title">
          <span className="han">{t('心学')}</span>
          {t('纲目六义')}
        </h2>
        <p className="section-sub">
          {t('各义可启展，可见《传习录》深处经文。本门户之每次问心，皆隐然以此六义为坐标。')}
        </p>
      </div>
      <div className="concept-grid">
        <div className="concept-card featured reveal" id="concept-zhixing">
          <span className="concept-han">{t('知行合一')}</span>
          <h3>{t('知与行，本是一事')}</h3>
          <p>{t('知而不行，于阳明先生意中，未为知也。行是知之成；知而不行，仍为念虑之未实。')}</p>
        </div>
        <div className="concept-card reveal delay-1" id="concept-xinjili">
          <span className="concept-han">{t('心即理')}</span>
          <h3>{t('心，即天理之所在')}</h3>
          <p>{t('道理（理）非外在于心、待求于书或仪。理本自心而具，所需者非外取，乃自明。')}</p>
        </div>
        <div className="concept-card reveal delay-2" id="concept-zhiliangzhi">
          <span className="concept-han">{t('致良知')}</span>
          <h3>{t('推扩本然之知')}</h3>
          <p>{t('良知者，人人本具之道德之知。修行非求其有，乃推扩其用，使行无不察。')}</p>
        </div>
        <div className="concept-card reveal delay-1" id="concept-shishang">
          <span className="concept-han">{t('事上磨练')}</span>
          <h3>{t('工夫在日用之中')}</h3>
          <p>{t('圣人之学非避世。其工夫正在会议之间、家常之桌、艰难之书。锻炼之炉，即此日用。')}</p>
        </div>
        <div className="concept-card reveal delay-2" id="concept-lizhi">
          <span className="concept-han">{t('立志')}</span>
          <h3>{t('志不立，学必散')}</h3>
          <p>{t('阳明先生屡责其门人：当反复立志，使志能贯于踟躇之际。志者，学之本也。')}</p>
        </div>
        <div className="concept-card reveal delay-3" id="concept-xingcha">
          <span className="concept-han">{t('省察')}</span>
          <h3>{t('日日省察，温然不息')}</h3>
          <p>{t('省察其心，如理灯然。日日，温然，不息——非以自责，乃以正其念虑于良知。')}</p>
        </div>
      </div>
    </BookSection>
  );
}

function Corpus() {
  const { t } = usePreferences();

  return (
    <BookSection className="corpus" id="corpus">
      <div className="section-head">
        <div className="section-eyebrow">
          <span className="num">{t('伍')}</span>
          <span>{t('知识之基 · 良知库')}</span>
        </div>
        <h2 className="section-title">
          <span className="han">{t('良知库')}</span>
          {t('本门户所赖之经典语料')}
        </h2>
        <p className="section-sub">
          {t(
            ' 所有引文皆有据可考，从不擅意改其文。语料每周更新，注释来源明示。 AI 输出若引典籍，必标明卷次与页码——可点击直见原文。 ',
          )}
        </p>
      </div>
      <div className="corpus-grid">
        <div className="corpus-list">
          <div className="corpus-list-head">
            <h3>{t('已入语料')}</h3>
            <span className="updated">{t('末次更新 · 2026 年 5 月 7 日')}</span>
          </div>
          <div className="corpus-row">
            <div className="corpus-icon">{t('传')}</div>
            <div className="corpus-info">
              <h5>{t('《传习录》上卷')}</h5>
              <small>{t('徐爱、陆澄、薛侃录')}</small>
            </div>
            <div className="corpus-stat">
              <div className="v">{'1,847'}</div>
              <div className="l">{t('语段')}</div>
            </div>
          </div>
          <div className="corpus-row">
            <div className="corpus-icon">{t('传')}</div>
            <div className="corpus-info">
              <h5>{t('《传习录》中卷')}</h5>
              <small>{t('答顾东桥、答聂文蔚等书')}</small>
            </div>
            <div className="corpus-stat">
              <div className="v">{'1,234'}</div>
              <div className="l">{t('语段')}</div>
            </div>
          </div>
          <div className="corpus-row">
            <div className="corpus-icon">{t('传')}</div>
            <div className="corpus-info">
              <h5>{t('《传习录》下卷')}</h5>
              <small>{t('陈九川、黄直、黄修易等录')}</small>
            </div>
            <div className="corpus-stat">
              <div className="v">{'2,392'}</div>
              <div className="l">{t('语段')}</div>
            </div>
          </div>
          <div className="corpus-row">
            <div className="corpus-icon">{t('大')}</div>
            <div className="corpus-info">
              <h5>{t('《大学问》')}</h5>
              <small>{t('万物一体之仁的纲领之作')}</small>
            </div>
            <div className="corpus-stat">
              <div className="v">{'247'}</div>
              <div className="l">{t('语段')}</div>
            </div>
          </div>
          <div className="corpus-row">
            <div className="corpus-icon">{t('全')}</div>
            <div className="corpus-info">
              <h5>{t('《王阳明全集》选篇')}</h5>
              <small>{t('书信、奏疏、诗文、年谱')}</small>
            </div>
            <div className="corpus-stat">
              <div className="v">{'23,489'}</div>
              <div className="l">{t('语段')}</div>
            </div>
          </div>
          <div className="corpus-row">
            <div className="corpus-icon">{t('注')}</div>
            <div className="corpus-info">
              <h5>{t('历代注释')}</h5>
              <small>{t('刘宗周、黄宗羲、牟宗三、陈来等')}</small>
            </div>
            <div className="corpus-stat">
              <div className="v">{'12,847'}</div>
              <div className="l">{t('条目')}</div>
            </div>
          </div>
          <div className="corpus-row">
            <div className="corpus-icon">{t('研')}</div>
            <div className="corpus-info">
              <h5>{t('当代研究')}</h5>
              <small>{t('1949 年以来期刊论文摘要')}</small>
            </div>
            <div className="corpus-stat">
              <div className="v">{'21,773'}</div>
              <div className="l">{t('条目')}</div>
            </div>
          </div>
        </div>
        <div className="corpus-aside">
          <h3>{t('引必有据')}</h3>
          <p>
            {t(
              ' 本门户所引典籍之文，皆经原文核校，从不擅改一字。 若有疑义，皆以最早之刻本为准；流传讹传之版，标识明示。 ',
            )}
          </p>
          <div className="corpus-feature">
            <h5>{t('不杜撰')}</h5>
            <p>{t('AI 不得编造原文。引文若不在库内，必明示"无据可考"。')}</p>
          </div>
          <div className="corpus-feature">
            <h5>{t('不混淆')}</h5>
            <p>{t('朱子、程颐、阳明三家学派之言，标识明示，不得混引。')}</p>
          </div>
          <div className="corpus-feature">
            <h5>{t('可溯源')}</h5>
            <p>{t('每段引文，必标明卷次、篇目、页码——并附扫描原本可查。')}</p>
          </div>
          <div className="corpus-feature">
            <h5>{t('可争议')}</h5>
            <p>{t('历代注释互有冲突处，并陈而不强合，留学者自断之地。')}</p>
          </div>
        </div>
      </div>
    </BookSection>
  );
}

function Architecture() {
  const { t } = usePreferences();

  return (
    <BookSection className="architecture" id="architecture">
      <div className="section-head">
        <div className="section-eyebrow">
          <span className="num">{t('陆')}</span>
          <span>{t('系统架构')}</span>
        </div>
        <h2 className="section-title">
          <span className="han">{t('系统')}</span>
          {t('此门户如何思')}
        </h2>
        <p className="section-sub">
          {t('一条对应四句教之多阶提示链，依《传习录》语料为基，修身记于 xAPI。')}
        </p>
      </div>
      <div className="arch-diagram">
        <div className="arch-row">
          <div className="arch-label">
            {t('界面 ')}
            <small>{t('用户之窗')}</small>
          </div>
          <div className="arch-desc">
            {t('React 之门户，简繁体一键转换。情境提交、四阶呈现、立志台帐、日日省察日志。')}
          </div>
          <div className="arch-tech">{'React · Express'}</div>
        </div>
        <div className="arch-row">
          <div className="arch-label">
            {t('编排 ')}
            <small>{t('四阶之链')}</small>
          </div>
          <div className="arch-desc">
            <strong>{t('四阶提示链')}</strong>
            {t(
              '，对应 心之体 → 意之动 → 良知 → 知行。每阶各有提示语、检索范围，与防止后阶逆漏前阶之闸。',
            )}
          </div>
          <div className="arch-tech">{'LangChain · FastAPI'}</div>
        </div>
        <div className="arch-row">
          <div className="arch-label">
            {t('良知库 ')}
            <small>{t('语料检索')}</small>
          </div>
          <div className="arch-desc">
            {t(
              '嵌入语料：《传习录》上中下、《大学问》、王阳明全集选篇、刘宗周、黄宗羲、牟宗三、陈来之注。每案检索，引文有据，',
            )}
            <strong>{t('不擅意改其文')}</strong>
            {'。'}
          </div>
          <div className="arch-tech">{'pgvector · BGE-M3'}</div>
        </div>
        <div className="arch-row">
          <div className="arch-label">
            {t('心学护栏 ')}
            <small>{t('宪法之层')}</small>
          </div>
          <div className="arch-desc">
            {t('宪法层：')}
            <strong>{t('拒为人下判')}</strong>
            {t('；行前必显矛盾之意；引《传习录》原文有据；')}
            <strong>{t('从不冒充先生本人')}</strong>
            {'。'}
          </div>
          <div className="arch-tech">{t('自定评分 · LLM 互裁')}</div>
        </div>
        <div className="arch-row">
          <div className="arch-label">
            {t('修身台帐 ')}
            <small>{t('修行之轨')}</small>
          </div>
          <div className="arch-desc">
            {t(
              '每一立志、每一省察、每一回访，皆为 xAPI 语句。修身之轨为用户私见；总体匿名之态势，浮显于同修。',
            )}
          </div>
          <div className="arch-tech">{'xAPI · GCS + Firestore LRS'}</div>
        </div>
        <div className="arch-row">
          <div className="arch-label">
            {t('省察 ')}
            <small>{t('回访之环')}</small>
          </div>
          <div className="arch-desc">
            {t('七日、三十日、九十日三度回访每一立志。')}
            <strong>{t('行随知乎？阻力何在？')}</strong>
            {t(' 此门不评——只问。')}
          </div>
          <div className="arch-tech">{t('定时任务 · 缓提醒')}</div>
        </div>
      </div>
      <div className="haa-callout">
        <h4>{t('阳明门户之 HAA 原则')}</h4>
        <div className="han-quote">{t('人为本 · 机为辅')}</div>
        <p>
          {t(' 据 ')}
          <em>{t('以人为本之能动延展')}</em>
          {t('（Human Agency Augmentation）之理： 本机不出道德之断、不代行修者之心思。只为')}
          <em>{t('澄之、镜之、检之、问之')}</em>
          {t(
            '—— 而留"致良知"之事于人，盖此事唯人能行。 门户之成败，非视其所言之深，乃视其用者所行之深。 ',
          )}
        </p>
      </div>
    </BookSection>
  );
}

function Cultivation() {
  const { t } = usePreferences();

  return (
    <BookSection className="cultivation" id="cultivation">
      <div className="section-head">
        <div className="section-eyebrow">
          <span className="num">{t('柒')}</span>
          <span>{t('修身工夫 · 个人之轨')}</span>
        </div>
        <h2 className="section-title">
          <span className="han">{t('修行')}</span>
          {t('台帐与历程')}
        </h2>
        <p className="section-sub">
          {t(
            ' 工夫不在一朝一夕。本门户为每位修者保留私密之修身台帐与三百六十五日之历程， 使每一念虑、每一立志、每一省察皆有所归。 ',
          )}
        </p>
      </div>
      <div className="cultivation-grid">
        <div className="cultivation-panel">
          <div className="panel-label">{t('个人台帐 · 私密')}</div>
          <h4>{t('修身台帐')}</h4>
          <div className="panel-sub">{t('你的修行之轨 · 仅你可见')}</div>
          <div className="metric">
            <div className="metric-row">
              <span className="metric-label">
                {t('立志 ')}
                <small>{t('已立之志')}</small>
              </span>
              <span className="metric-val">{'14'}</span>
            </div>
            <div className="bar">
              <div className="bar-fill" style={{ width: '78%' }}></div>
            </div>
          </div>
          <div className="metric">
            <div className="metric-row">
              <span className="metric-label">
                {t('知行 ')}
                <small>{t('七日内已行')}</small>
              </span>
              <span className="metric-val">{'11 / 14'}</span>
            </div>
            <div className="bar">
              <div className="bar-fill" style={{ width: '79%' }}></div>
            </div>
          </div>
          <div className="metric">
            <div className="metric-row">
              <span className="metric-label">
                {t('省察 ')}
                <small>{t('三十日已访者')}</small>
              </span>
              <span className="metric-val">{'9 / 14'}</span>
            </div>
            <div className="bar">
              <div className="bar-fill" style={{ width: '64%' }}></div>
            </div>
          </div>
          <div className="metric">
            <div className="metric-row">
              <span className="metric-label">
                {t('事上磨练 ')}
                <small>{t('已识之循环')}</small>
              </span>
              <span className="metric-val">{'3'}</span>
            </div>
            <div className="bar">
              <div className="bar-fill" style={{ width: '42%' }}></div>
            </div>
          </div>
          <div className="metric">
            <div className="metric-row">
              <span className="metric-label">
                {t('连续问心 ')}
                <small>{t('不间断之日')}</small>
              </span>
              <span className="metric-val">{t('42 日')}</span>
            </div>
            <div className="bar">
              <div className="bar-fill" style={{ width: '88%' }}></div>
            </div>
          </div>
          <div className="reflection-note">
            <span className="han-prefix">{t('省')}</span>
            {t(
              ' 在你近六次立志之中，"预先之愧疚"已四度浮现为动意。 门户建议：此本身或可立为单独之志，专以察之。 ',
            )}
          </div>
        </div>
        <div className="journey-timeline">
          <div className="journey-head">
            <h3>{t('修行历程')}</h3>
            <p>{t('修身工夫，自第一日始，直至成习——本门户陪你一年。每一里程，皆有所候。')}</p>
          </div>
          <div className="journey-steps">
            <div className="journey-step">
              <div className="journey-day">
                {t('第 1 日 ')}
                <small>{t('始')}</small>
              </div>
              <h5>{t('初问心')}</h5>
              <p>{t('提出第一困、立第一志。门户不为你决断，只为你看清。')}</p>
            </div>
            <div className="journey-step now">
              <div className="journey-day">
                {t('第 7 日 ')}
                <small>{t('当下')}</small>
              </div>
              <h5>{t('七日回访')}</h5>
              <p>{t('志已行乎？若未行，何阻？若已行，所获何感？阳明先生云：「事上磨练」。')}</p>
            </div>
            <div className="journey-step">
              <div className="journey-day">{t('第 30 日')}</div>
              <h5>{t('第一次深省')}</h5>
              <p>{t('三十日间立之诸志，回看之，何者得行，何者未行，所未行者何故。')}</p>
            </div>
            <div className="journey-step">
              <div className="journey-day">{t('第 90 日')}</div>
              <h5>{t('循环初显')}</h5>
              <p>{t('三月之中，反复出现之念虑、反复回避之事，渐成可识之纹。门户为你绘其形。')}</p>
            </div>
            <div className="journey-step">
              <div className="journey-day">
                {t('第 365 日 ')}
                <small>{t('整年')}</small>
              </div>
              <h5>{t('工夫成习')}</h5>
              <p>
                {t(
                  '问心已成日用之事，非偶为之。此时再回看第一日之困，往往一笑——非困已尽，乃心已变。',
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </BookSection>
  );
}

function Research() {
  const { t } = usePreferences();

  return (
    <BookSection className="research" id="research">
      <div className="section-head">
        <div className="section-eyebrow">
          <span className="num">{t('捌')}</span>
          <span>{t('学理基础与伦理承诺')}</span>
        </div>
        <h2 className="section-title">
          <span className="han">{t('立基')}</span>
          {t('研究与伦理')}
        </h2>
        <p className="section-sub">
          {t(
            ' 本门户非为娱乐之具，非为代人决断之机。其立基有三：经典心学、当代道德心理与教育评价、HAA 框架。 其伦理之许，亦书于此，以备公示。 ',
          )}
        </p>
      </div>
      <div className="research-grid">
        <div className="research-card">
          <div className="research-card-num">{t('壹')}</div>
          <h4>
            <span className="han">{t('经')}</span>
            {t('经典心学之根')}
          </h4>
          <p>
            {t(
              '本门户之四阶之链，直接据《传习录》四句教而立。诸概念——心即理、致良知、知行合一、事上磨练——皆有原文出处。',
            )}
          </p>
          <ul>
            <li>{t('《传习录》三卷 · 王阳明撰')}</li>
            <li>{t('《大学问》 · 阳明晚年纲领之作')}</li>
            <li>{t('《王阳明全集》 · 四十一卷')}</li>
            <li>{t('历代注释 · 自刘宗周至当代')}</li>
          </ul>
        </div>
        <div className="research-card">
          <div className="research-card-num">{t('贰')}</div>
          <h4>
            <span className="han">{t('心')}</span>
            {t('当代道德心理学')}
          </h4>
          <p>
            {t(
              '问心之四阶，与当代心理学中之"道德推理工夫"（moral deliberation）研究有契。本门户参较以下学理路径：',
            )}
          </p>
          <ul>
            <li>{t('道德直觉与反思之双过程理论')}</li>
            <li>{t('意向性察觉（intentional awareness）研究')}</li>
            <li>{t('承诺与行为变更（commitment & behavior change）')}</li>
            <li>{t('反思日记（reflective journaling）之循证研究')}</li>
          </ul>
        </div>
        <div className="research-card">
          <div className="research-card-num">{t('叁')}</div>
          <h4>
            <span className="han">{t('据')}</span>
            {t('评价与数据标准')}
          </h4>
          <p>
            {t(
              '修身之轨非教条之单向输入。每一立志、每一行、每一省察，皆为可计可察之教育数据，循国际标准。',
            )}
          </p>
          <ul>
            <li>{t('xAPI（Experience API · ADL 标准）')}</li>
            <li>{t('语义结构化之 LRS（Learning Record Store）')}</li>
            <li>{t('匿名化与最小数据原则')}</li>
            <li>{t('开放学术合作 · 数据可申请研究使用')}</li>
          </ul>
        </div>
        <div className="research-card">
          <div className="research-card-num">{t('肆')}</div>
          <h4>
            <span className="han">{t('辅')}</span>
            {t('HAA 框架 · 人为本')}
          </h4>
          <p>
            {t('本门户为 HAA（Human Agency Augmentation）原则之具体落地。AI 之责，是')}
            <em style={{ color: 'var(--vermillion)' }}>{t('澄、镜、检、问')}</em>
            {t('，非')}
            <em style={{ color: 'var(--vermillion)' }}>{t('代、判、决、行')}</em>
            {'。'}
          </p>
          <ul>
            <li>{t('不为人作道德之判')}</li>
            <li>{t('不代人立志、不代人行')}</li>
            <li>{t('必显矛盾之意，不便利用户之自欺')}</li>
            <li>{t('成败之衡，在用户所行之深，非 AI 所言之巧')}</li>
          </ul>
        </div>
      </div>

      <div className="ethics-pledge">
        <div className="label">{t('伦理承诺 · 五誓')}</div>
        <h3>
          <span className="han">{t('誓')}</span>
          {t('本门户之于用户者')}
        </h3>
        <div className="pledge-grid">
          <div className="pledge-item">
            <h5>
              {t('不评 ')}
              <small>{t('不为人下判')}</small>
            </h5>
            <p>{t('无论提出之困何等微细或重大，门户唯映你良知所已知，绝不替你裁断。')}</p>
          </div>
          <div className="pledge-item">
            <h5>
              {t('不传 ')}
              <small>{t('所书之事，永不外传')}</small>
            </h5>
            <p>{t('所有问心内容，端到端加密。除非用户主动选择匿名共享于同修，否则永远私密。')}</p>
          </div>
          <div className="pledge-item">
            <h5>
              {t('不导 ')}
              <small>{t('渐令自立，非诱常来')}</small>
            </h5>
            <p>
              {t(
                '本门户之衡，非视来访之频，乃视用户自能问心之力。每次问心之末，门户必问：「此事既明，可暂别否？真新困至，再来。」',
              )}
            </p>
          </div>
          <div className="pledge-item">
            <h5>
              {t('不冒 ')}
              <small>{t('不冒充阳明先生')}</small>
            </h5>
            <p>
              {t('本门户非阳明本人，亦非任何代言人。所引必有据；所言必标"门户之言"或"先生原文"。')}
            </p>
          </div>
          <div className="pledge-item" style={{ gridColumn: '1 / -1', maxWidth: '600px' }}>
            <h5>
              {t('不滞 ')}
              <small>{t('不困于一家之言')}</small>
            </h5>
            <p>
              {t(
                '阳明心学非唯一之道。门户于关键处，必提示"此为心学之见，他派或有不同"，并指出朱子学、佛家、儒家其他流派之异说，留用户参较之地。',
              )}
            </p>
          </div>
        </div>
      </div>
    </BookSection>
  );
}

function Footer() {
  const { t } = usePreferences();

  return (
    <footer>
      <div className="footer-grid">
        <div>
          <div className="footer-brand">{t('阳明何为')}</div>
          <p className="footer-tagline">
            {t(' 知行合一之活态门户——AI 澄心之用，致良知之事，归然于人。')}
            <br />
            {t(' 本门户立心于：替你看清，不替你决断。 ')}
          </p>
          <span className="seal">{t('致良知')}</span>
        </div>
        <div className="footer-col">
          <h5>{t('修行')}</h5>
          <ul>
            <li>
              <a href="#deliberate">{t('问心')}</a>
            </li>
            <li>
              <a href="#cases">{t('案例馆')}</a>
            </li>
            <li>
              <a href="#cultivation">{t('修身台帐')}</a>
            </li>
            <li>
              <a href="#cultivation">{t('省察日志')}</a>
            </li>
          </ul>
        </div>
        <div className="footer-col">
          <h5>{t('典籍')}</h5>
          <ul>
            <li>
              <a href="#corpus">{t('《传习录》上')}</a>
            </li>
            <li>
              <a href="#corpus">{t('《传习录》中')}</a>
            </li>
            <li>
              <a href="#corpus">{t('《传习录》下')}</a>
            </li>
            <li>
              <a href="#corpus">{t('《大学问》')}</a>
            </li>
            <li>
              <a href="#corpus">{t('良知库全目')}</a>
            </li>
          </ul>
        </div>
        <div className="footer-col">
          <h5>{t('关于')}</h5>
          <ul>
            <li>
              <a href="#architecture">{t('系统架构')}</a>
            </li>
            <li>
              <a href="#research">{t('HAA 框架')}</a>
            </li>
            <li>
              <a href="#research">{t('研究札记')}</a>
            </li>
            <li>
              <a href="#research">{t('伦理承诺')}</a>
            </li>
          </ul>
        </div>
        <div className="footer-col">
          <h5>{t('开放')}</h5>
          <ul>
            <li>
              <a href="#">{t('开放源码 · GitHub')}</a>
            </li>
            <li>
              <a href="#">{t('学术合作申请')}</a>
            </li>
            <li>
              <a href="#">{t('语料贡献')}</a>
            </li>
            <li>
              <a href="#">{t('联系我们')}</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="footer-bottom">
        <span>{t('© 2026 · 阳明门户 · 立心于知行合一')}</span>
        <span>{t('人为本 · 机为辅 · HAA 原则')}</span>
      </div>
    </footer>
  );
}

export default function Page() {
  const { t } = usePreferences();

  return (
    <>
      <AuthBar />
      <Navigation />
      <Hero />
      <nav className="intro-links" aria-label={t('了解阳明何为')}>
        <a href="/factsheet.html">{t('产品事实页')}</a>
        <a href="/teasers/about.html">{t('两分钟导览')}</a>
      </nav>
      <Pillars />
      <Deliberation />
      <CaseLibrary />
      <Concepts />
      <Corpus />
      <Architecture />
      <Cultivation />
      <Research />
      <Footer />
      <ScenarioDialog />
      <PillarDialog />
    </>
  );
}
