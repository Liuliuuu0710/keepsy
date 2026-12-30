// Derived views: editing or removing a bookmark updates its relationships immediately.
export type Bookmark = {
  id: number; title: string; subcategory: string; summary: string;
  content?: string | null; read?: boolean; createdAt?: string;
};

const stop = new Set("the and with that this what from how for are you can about my why where www http https com 的是 如何 什么 一个 哪些 怎么 为什么 我的 收藏 关于 怎样 为什么 不是 建立 产生 还是 哪些 还有 已经 一个 这些 以及 可以 文章 内容 总结 核心 观点 一句 句话 行动 清单 进行 以及 使用 通过 来源 视频 网页 暂时 保存 阅读 方法 了什 有什 哪个 能否 需要 里有 之间 整理 问题".split(" "));
function terms(text: string) {
  const out = new Set<string>();
  for (const word of text.normalize("NFKC").toLowerCase().match(/[\p{Script=Han}]+|[a-z][a-z0-9+#.-]*/gu) || []) {
    if (/^[a-z]/.test(word)) {
      if (word.length > 1) out.add(word.replace(/[.-]+$/, ""));
    } else {
      for (let i = 0; i < word.length - 1; i++) out.add(word.slice(i, i + 2));
    }
  }
  return [...out].filter(t => t.length > 1 && !stop.has(t));
}

// Phrase families allow cross-category links without a remote embedding service.
const families: [string, RegExp][] = [
  ["情绪调节", /反刍|焦虑|情绪|内耗|正念/],
  ["时间管理", /时间管理|周计划|优先级|日程|番茄钟|日计划/],
  ["知识管理", /知识库|知识管理|第二大脑|笔记系统|知识工作流/],
  ["生成式 AI", /生成式|大模型|提示词|\b(llm|gpt|rag|aigc|chatgpt)\b/i],
  ["智能体", /智能体|多代理|\bagents?\b|\bmcp\b/i],
  ["影像创作", /分镜|运镜|摄影|剪辑|影视|镜头语言/],
  ["研究方法", /论文|文献|学术研究|实验设计/],
];
const weak = new Set(["身体", "大脑", "系统", "真正", "有效", "快速", "当前", "能够", "个人", "分享", "工作", "作者", "自己"]);

export function topics<T extends Bookmark>(items: T[]) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const text = item.title + " " + item.summary.slice(0, 180);
    const keys = new Set(terms(item.title).filter(t => !weak.has(t)));
    for (const [label, pattern] of families) if (pattern.test(text)) keys.add(label);
    if (item.subcategory && item.subcategory !== "待整理") keys.add(item.subcategory.toLowerCase());
    for (const key of keys) {
      const group = groups.get(key) || [];
      group.push(item);
      groups.set(key, group);
    }
  }
  const seen = new Set<string>();
  return [...groups].filter(([, group]) => group.length >= 2 && group.length <= Math.max(3, items.length * .65))
    .sort(([a, x], [b, y]) => y.length - x.length || b.length - a.length)
    .filter(([, group]) => {
      const signature = group.map(item => item.id).join(",");
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
}

export function related<T extends Bookmark>(items: T[], current: T) {
  const matches = new Map<T, string[]>();
  for (const [term, group] of topics(items)) {
    if (!group.some(item => item.id === current.id)) continue;
    for (const item of group) {
      if (item.id !== current.id) matches.set(item, [...(matches.get(item) || []), term]);
    }
  }
  return [...matches].sort((a, b) => b[1].length - a[1].length).slice(0, 3);
}

export function review<T extends Bookmark>(items: T[], day: number) {
  // Rotate unread and read queues separately to keep a place for re-reading.
  const ordered = [...items].reverse();
  const rotate = (list: T[]) => {
    const start = day % (list.length || 1);
    return list.slice(start).concat(list.slice(0, start));
  };
  const unread = rotate(ordered.filter(i => !i.read));
  const read = rotate(ordered.filter(i => i.read));
  return [...unread.slice(0, 2), ...read, ...unread.slice(2)].slice(0, 3);
}

export function evidence<T extends Bookmark>(items: T[], question: string) {
  const keys = terms(question.slice(0, 240)).slice(0, 40);
  if (!keys.length) return [];
  const score = (s: string) => {
    const normalized = s.normalize("NFKC").toLowerCase();
    const words = normalized.match(/[a-z][a-z0-9+#.-]*/g) || [];
    return keys.filter(k => /^[a-z]/.test(k) ? words.some(w => w.replace(/[.-]+$/, "") === k) : normalized.includes(k)).length;
  };
  return items.map(item => {
    const titleScore = score(item.title);
    let best = 0, quote = "", field = "";
    for (const [label, text] of [["正文", item.content], ["摘要", item.summary], ["标题", item.title]] as const) {
      if (!text) continue;
      const body = text.slice(0, 32000);
      for (let start = 0; start < body.length; start += 320) {
        const part = body.slice(start, start + 400).trim();
        const n = score(part);
        if (n > best) { best = n; quote = part; field = label; }
      }
      if (best && label !== "标题") break;
      if (titleScore && label === "摘要" && body.trim()) {
        quote = body.slice(0, 400);
        field = label;
        break;
      }
    }
    return { item, quote, field, score: best + titleScore };
  }).filter(hit => hit.quote).sort((a, b) => b.score - a.score).slice(0, 5);
}

export function validAnswer(text: string, count: number) {
  const refs = Array.from(text.matchAll(/\[(\d+)\]/g), m => Number(m[1]));
  return refs.length > 0 && refs.every(n => n >= 1 && n <= count);
}
