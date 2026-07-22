"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

type Item = {
  id: number;
  title: string;
  source: string;
  domain: string;
  category: string;
  subcategory: string;
  summary: string;
  readTime: number;
  url: string;
  accent: string;
  glyph: string;
  savedAt: string;
  read?: boolean;
};

const seedItems: Item[] = [
  { id: 1, title: "让大脑停止内耗的 5 个微习惯", source: "小红书", domain: "xiaohongshu.com", category: "心理", subcategory: "情绪管理", summary: "从减少选择、设定结束时间，到用身体行动打断反刍。", readTime: 4, url: "https://www.xiaohongshu.com", accent: "coral", glyph: "◒", savedAt: "今天 09:42" },
  { id: 2, title: "真正有效的周计划，不是把日程塞满", source: "Threads", domain: "threads.net", category: "工作", subcategory: "效率系统", summary: "用三个结果代替二十个任务，让精力跟着优先级走。", readTime: 6, url: "https://www.threads.net", accent: "ink", glyph: "✦", savedAt: "昨天 22:18" },
  { id: 3, title: "皮肤屏障受损时，先停掉这些成分", source: "Instagram", domain: "instagram.com", category: "美妆", subcategory: "护肤", summary: "辨别泛红、刺痛和爆痘背后的屏障信号，建立温和修护流程。", readTime: 5, url: "https://www.instagram.com", accent: "lavender", glyph: "✺", savedAt: "昨天 18:06" },
  { id: 4, title: "怎样把 AI 变成第二大脑，而不是答案机器", source: "公众号", domain: "weixin.qq.com", category: "学习", subcategory: "AI 工具", summary: "一套从输入、提炼、连接到输出的知识工作流。", readTime: 9, url: "https://weixin.qq.com", accent: "green", glyph: "⌁", savedAt: "7 月 20 日" },
  { id: 5, title: "晚饭后走 15 分钟，身体会发生什么？", source: "网页", domain: "healthline.com", category: "健康", subcategory: "运动", summary: "短时低强度步行对餐后血糖、睡眠与情绪的影响。", readTime: 7, url: "https://www.healthline.com", accent: "blue", glyph: "≈", savedAt: "7 月 19 日" },
  { id: 6, title: "读论文时如何快速找到研究缺口", source: "YouTube", domain: "youtube.com", category: "学术", subcategory: "研究方法", summary: "从摘要、限制章节和引用网络中建立可验证的问题意识。", readTime: 12, url: "https://www.youtube.com", accent: "yellow", glyph: "△", savedAt: "7 月 18 日" },
];

const categoryMap: Record<string, { sub: string; accent: string; glyph: string }> = {
  工作: { sub: "待整理", accent: "ink", glyph: "✦" }, 学习: { sub: "知识输入", accent: "green", glyph: "⌁" },
  生活: { sub: "生活灵感", accent: "yellow", glyph: "☼" }, 健康: { sub: "健康习惯", accent: "blue", glyph: "≈" },
  美妆: { sub: "护肤", accent: "lavender", glyph: "✺" }, 学术: { sub: "研究方法", accent: "green", glyph: "△" },
  心理: { sub: "情绪管理", accent: "coral", glyph: "◒" },
};

function classify(text: string) {
  const rules = [
    ["学术", /论文|研究|academic|paper|journal/i], ["健康", /健康|运动|睡眠|饮食|health|fitness/i],
    ["美妆", /美妆|护肤|皮肤|妆|beauty|skin/i], ["心理", /心理|情绪|焦虑|拖延|内耗/i],
    ["工作", /工作|效率|管理|商业|职场|productivity/i], ["学习", /学习|读书|课程|知识|learn/i],
  ] as const;
  return rules.find(([, rule]) => rule.test(text))?.[0] ?? "生活";
}

function getDomain(value: string) {
  try { return new URL(value).hostname.replace("www.", ""); } catch { return "网页内容"; }
}

function inferSource(domain: string) {
  if (domain.includes("xiaohongshu")) return "小红书";
  if (domain.includes("instagram")) return "Instagram";
  if (domain.includes("threads")) return "Threads";
  if (domain.includes("weixin") || domain.includes("wechat")) return "公众号";
  if (domain.includes("youtube") || domain.includes("youtu.be")) return "YouTube";
  return "网页";
}

export default function Home() {
  const [items, setItems] = useState<Item[]>(seedItems);
  const [tab, setTab] = useState<"inbox" | "library">("inbox");
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [selected, setSelected] = useState<Item | null>(null);
  const [messages, setMessages] = useState<{ mine?: boolean; text: string }[]>([
    { text: "早上好。把今天遇到的好内容发给我，我会替你读、分类和收好。" },
  ]);
  const [ready, setReady] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = localStorage.getItem("shiji-items");
    if (stored) { try { setItems(JSON.parse(stored)); } catch {} }
    setReady(true);
  }, []);
  useEffect(() => { if (ready) localStorage.setItem("shiji-items", JSON.stringify(items)); }, [items, ready]);
  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [messages]);

  const categories = useMemo(() => ["全部", ...Array.from(new Set(items.map(i => i.category)))], [items]);
  const filtered = useMemo(() => items.filter(item => {
    const text = `${item.title}${item.summary}${item.category}${item.subcategory}`.toLowerCase();
    return (category === "全部" || item.category === category) && text.includes(query.toLowerCase());
  }), [items, query, category]);

  function send(e: FormEvent) {
    e.preventDefault();
    const value = input.trim();
    if (!value) return;
    setMessages(m => [...m, { mine: true, text: value }]);
    setInput("");

    const urlMatch = value.match(/https?:\/\/\S+/);
    const moveMatch = value.match(/(?:分到|归到|放到)\s*[「“]?([^→>」”下\s]+)[」”]?\s*(?:下|→|>)?\s*(?:的)?\s*[「“]?([^」”\s]+)?/);
    if (urlMatch) {
      const domain = getDomain(urlMatch[0]);
      const cat = classify(value + domain);
      const spec = categoryMap[cat];
      const titleHint = value.replace(urlMatch[0], "").replace(/收藏|帮我|这个|一下/g, "").trim();
      const item: Item = {
        id: Date.now(), title: titleHint || `来自 ${domain} 的新收藏`, source: inferSource(domain), domain,
        category: cat, subcategory: spec.sub, summary: "内容已进入解析队列。你可以继续告诉我为什么收藏它，或指定新的分类。",
        readTime: 5, url: urlMatch[0], accent: spec.accent, glyph: spec.glyph, savedAt: "刚刚",
      };
      setItems(old => [item, ...old]);
      window.setTimeout(() => setMessages(m => [...m, { text: `收好了 ✓\n${cat} → ${spec.sub}\n我已保存链接并建立可搜索摘要。要换分类，直接告诉我就好。` }]), 450);
    } else if (moveMatch && items.length) {
      const big = moveMatch[1] || "生活";
      const small = moveMatch[2] || "自定义";
      setItems(old => old.map((it, index) => index === 0 ? { ...it, category: big, subcategory: small } : it));
      window.setTimeout(() => setMessages(m => [...m, { text: `已调整 ✓\n最近一条收藏现在属于「${big} → ${small}」。` }]), 350);
    } else {
      setQuery(value.replace(/给我看看|找一下|我想看|的内容|最近/g, "").trim());
      setTab("library");
      window.setTimeout(() => setMessages(m => [...m, { text: "我在内容库里为你筛选好了。" }]), 300);
    }
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">拾</span><span>拾集<small>你的私人知识收件箱</small></span></div>
        <nav>
          <button className={tab === "inbox" ? "active" : ""} onClick={() => setTab("inbox")}><span>⌁</span> 收件箱 <b>{items.filter(i => !i.read).length}</b></button>
          <button className={tab === "library" ? "active" : ""} onClick={() => setTab("library")}><span>▦</span> 内容库</button>
        </nav>
        <div className="side-section"><p>分类</p>{categories.slice(1).map(cat => <button key={cat} onClick={() => { setCategory(cat); setTab("library"); }}><i className={`dot ${categoryMap[cat]?.accent || "coral"}`} />{cat}<em>{items.filter(i => i.category === cat).length}</em></button>)}</div>
        <div className="weekly"><span>本周回顾</span><strong>12</strong><p>条灵感被你收进来了</p><div><i /></div></div>
        <div className="profile"><span>Y</span><p>我的拾集<small>仅自己可见</small></p><button>•••</button></div>
      </aside>

      <section className="workspace">
        <header className="topbar"><button className="mobile-brand" onClick={() => setTab("inbox")}>拾</button><div><p>{tab === "inbox" ? "收件箱" : "内容库"}</p><span>{tab === "inbox" ? "有什么值得留下的？" : `${filtered.length} 条收藏，慢慢看`}</span></div><button className="round" onClick={() => setTab("library")} aria-label="搜索">⌕</button></header>

        {tab === "inbox" ? (
          <div className="chat-view">
            <div className="date-label">今天</div>
            <div className="messages">
              {messages.map((message, index) => <div key={index} className={`message-row ${message.mine ? "mine" : "bot"}`}>{!message.mine && <span className="bot-avatar">拾</span>}<div className="bubble">{message.text.split("\n").map((line, i) => <span key={i}>{line}</span>)}</div></div>)}
              <div className="smart-card"><div className="smart-head"><span>✦</span><p>今日拾集<small>已经替你整理好了</small></p><b>{items.length}</b></div><div className="mini-grid">{items.slice(0, 3).map(item => <button key={item.id} onClick={() => setSelected(item)}><i className={item.accent}>{item.glyph}</i><span>{item.title}<small>{item.category} · {item.readTime} 分钟</small></span></button>)}</div><button className="see-all" onClick={() => setTab("library")}>查看全部收藏 <span>→</span></button></div>
              <div ref={endRef} />
            </div>
            <form className="composer" onSubmit={send}><button type="button" aria-label="添加">＋</button><input value={input} onChange={e => setInput(e.target.value)} placeholder="粘贴链接，或告诉我你想找什么…" /><button className="send" aria-label="发送">↑</button><p>试试：“把它分到工作下的灵感库”</p></form>
          </div>
        ) : (
          <div className="library-view">
            <div className="library-intro"><div><span className="eyebrow">YOUR COLLECTION</span><h1>值得留下的，<br />都在这里。</h1></div><p>不必记住标题。搜一个模糊的念头，<br />我会帮你把它找回来。</p></div>
            <div className="filters"><label>⌕<input value={query} onChange={e => setQuery(e.target.value)} placeholder="搜索标题、想法或分类…" /></label><div>{categories.map(cat => <button key={cat} onClick={() => setCategory(cat)} className={category === cat ? "active" : ""}>{cat}</button>)}</div></div>
            <div className="card-grid">{filtered.map(item => <article key={item.id} className="content-card" onClick={() => setSelected(item)}><div className={`visual ${item.accent}`}><span className="source-chip">{item.source}</span><b>{item.glyph}</b><small>{item.domain}</small></div><div className="card-copy"><div className="tags"><span>{item.category}</span><span>{item.subcategory}</span></div><h2>{item.title}</h2><p>{item.summary}</p><footer><span>{item.savedAt}</span><span>{item.readTime} 分钟阅读</span></footer></div></article>)}</div>
            {!filtered.length && <div className="empty"><span>⌁</span><h2>还没有找到相近的收藏</h2><p>换一个更模糊的关键词试试看。</p></div>}
          </div>
        )}
      </section>

      <nav className="bottom-nav"><button className={tab === "inbox" ? "active" : ""} onClick={() => setTab("inbox")}><span>⌁</span>收件箱</button><button className="quick-add" onClick={() => setTab("inbox")}>＋</button><button className={tab === "library" ? "active" : ""} onClick={() => setTab("library")}><span>▦</span>内容库</button></nav>

      {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><article className="reader" onClick={e => e.stopPropagation()}><button className="close" onClick={() => setSelected(null)}>×</button><div className={`reader-hero ${selected.accent}`}><span>{selected.source}</span><b>{selected.glyph}</b></div><div className="reader-body"><div className="tags"><span>{selected.category}</span><span>{selected.subcategory}</span></div><h1>{selected.title}</h1><p className="lead">{selected.summary}</p><hr /><h3>拾集摘要</h3><p>这条内容已经保存到你的私人资料库。系统会保留来源、分类和你的阅读状态，让你以后只凭一个模糊念头也能重新找到它。</p><blockquote>真正有价值的收藏，不是存下来的那一刻，而是它再次出现在需要它的时候。</blockquote><div className="reader-actions"><button onClick={() => setItems(old => old.map(i => i.id === selected.id ? { ...i, read: true } : i))}>✓ 标为已读</button><a href={selected.url} target="_blank" rel="noreferrer">查看原文 ↗</a></div></div></article></div>}
    </main>
  );
}
