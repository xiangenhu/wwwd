// App-owned guidance. The shared engine owns presentation and keyboard behavior.
const pages = {
  home: [
    '认识阳明何为',
    '从八个案例中选一例，或打开问心对话描述自己的处境。你保留判断与行动的责任。',
    ['阅读四句教', '选择案例', '审视回应，再决定行动'],
  ],
  deliberate: [
    '问心',
    '描述具体处境，选择语体与问心方式，再主动开始。阅读每一阶，并检查引文来源。',
    ['输入十至两千字', '主动开始生成', '核查引文并提出自己的行动'],
  ],
  cases: [
    '案例馆',
    '案例用于比较不同处境。展示案例与统计不代表你的个人学习记录。',
    ['选择类别', '比较案例的动机与行动', '回到问心，反思自己的处境'],
  ],
  corpus: [
    '良知库',
    '引文必须以实际检索来源为准。门户介绍中的规模不是实时数据库核验结果。',
    ['检查出处', '对照原文', '无据可考时保留判断'],
  ],
  cultivation: [
    '修行',
    '将反思转化为自己选择的具体行动。页面中的示例台帐不是个人成绩。',
    ['明确行动', '约定回访', '记录行动后的发现'],
  ],
};

export function pageKey(hash) {
  const key = String(hash || '')
    .replace(/^#/, '')
    .split(/[?&]/)[0];
  return Object.hasOwn(pages, key) ? key : 'home';
}

export function helpFor(context, translate = (s) => s) {
  const [title, body, steps] = Object.hasOwn(pages, context.pageId)
    ? pages[context.pageId]
    : pages.home;
  return { title: translate(title), body: translate(body), steps: steps.map(translate) };
}
