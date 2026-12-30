"use client";

import { useMemo, useState } from "react";
import { evidence, related, review, topics, type Bookmark } from "../lib/recall";

type Props<T extends Bookmark> = { items: T[]; open: (item: T) => void };

function today() {
  const now = new Date();
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
}

export function Recall<T extends Bookmark>({ items, open, canAsk, apiFetch }: Props<T> & {
  canAsk: boolean; apiFetch: typeof fetch;
}) {
  const [mode, setMode] = useState("今日回顾");
  const [offset, setOffset] = useState(0);
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<{query: string; message: string; items: T[]}>();
  const [pending, setPending] = useState(false);
  const [topic, setTopic] = useState("");
  const groups = useMemo(() => topics(items).slice(0, 12), [items]);
  const active = groups.find(([name]) => name === topic) || groups[0];
  const hits = useMemo(() => evidence(items, question.trim()), [items, question]);
  const passages = hits.filter(hit => hit.field !== "标题");
  const daily = review(items, today() + offset);
  if (!items.length) return null;

  async function ask() {
    if (pending || !canAsk || !passages.length) return;
    setPending(true);
    setResult(undefined);
    let message = "暂时无法归纳，仍可查看下方收藏摘录。";
    try {
      const response = await apiFetch("/api/ask", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, ids: passages.map(hit => hit.item.id) }),
      });
      if (response.ok) message = (await response.json()).answer || "现有摘录不足以支持回答，请试试更具体的关键词。";
    } catch { /* Keep local excerpts available when offline. */ }
    finally { setResult({query: question, items, message}); setPending(false); }
  }

  return <section className="recall" aria-label="重访收藏">
    <div className="recall-tabs">
      {["今日回顾", "自动专题", "问收藏"].map(name =>
        <button key={name} aria-pressed={mode === name} onClick={() => setMode(name)}>{name}</button>)}
      {mode === "今日回顾" && items.length > 3 && <button onClick={() => setOffset(n => n + 1)}>换一批 ↻</button>}
    </div>
    {mode === "今日回顾" && <div className="recall-grid">{daily.map(item =>
      <button key={item.id} onClick={() => open(item)}>
        <small>{item.read ? "已读 · 再看一次" : "未读 · 待阅读"}　{item.subcategory}</small>{item.title}
      </button>)}</div>}
    {mode === "自动专题" && (active ? <>
      <p>根据标题关键词、摘要主题和小类自动归集，保留原有分类。</p>
      <div className="recall-topics">{groups.map(([name, group]) =>
        <button key={name} aria-pressed={name === active[0]} onClick={() => setTopic(name)}>{name} · {group.length}</button>)}</div>
      <div className="recall-list">{active[1].map(item => <button key={item.id} onClick={() => open(item)}>{item.title} ↗</button>)}</div>
    </> : <p>暂时没有发现共同主题。收藏几篇相关内容后再来看看。</p>)}
    {mode === "问收藏" && <>
      <input aria-label="向收藏提问" type="search" placeholder="例如，怎样安排周计划？" maxLength={240}
        value={question} onChange={event => setQuestion(event.target.value)} />
      <p>本地检索当前载入的 {items.length} 条收藏（最多 250 条）。{canAsk ? "点击归纳后才会将问题与下方摘录发送给 OpenAI。" : "当前仅展示本地摘录。"}</p>
      {canAsk && passages.length > 0 && <button className="recall-ask" disabled={pending} onClick={ask}>{pending ? "归纳中…" : "用 AI 归纳并标注出处"}</button>}
      <div aria-live="polite">{result && result.items === items && result.query === question && <p className="recall-answer">{result.message}</p>}
        {question.trim() && !hits.length && <p>没有匹配的收藏，请换个关键词。</p>}</div>
      <div className="recall-list">{(passages.length ? passages : hits).map(({item, field, quote}, i) =>
        <button key={item.id} onClick={() => open(item)}>[{i+1}] {item.title} ↗<small>{field} · {quote}</small></button>)}</div>
    </>}
  </section>;
}

export function Connections<T extends Bookmark>({items, current, open}: Props<T> & {current:T}) {
  const links = useMemo(() => related(items, current), [items, current]);
  if (!links.length) return null;
  return <aside className="recall recall-list"><strong>关联阅读</strong>
    {links.map(([item, terms]) => <button key={item.id} onClick={() => open(item)}>{item.title} ↗
      <small>关联依据 · {terms.slice(0, 2).join("、")}</small></button>)}
  </aside>;
}
