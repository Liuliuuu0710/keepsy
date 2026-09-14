"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "../lib/supabase-browser";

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
  content?: string;
  imageUrl?: string | null;
  aiProcessed?: boolean;
};

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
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
const defaultCategories = ["工作", "学习", "生活", "健康", "美妆", "学术", "心理"];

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

function decodeEntities(value = "") {
  let decoded = value;
  for (let pass = 0; pass < 3; pass++) {
    const next = decoded
      .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);?/g, (_, number: string) => String.fromCodePoint(parseInt(number, 10)))
      .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
      .replace(/&apos;|&#39;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">");
    if (next === decoded) break;
    decoded = next;
  }
  return decoded.replace(/\s+/g, " ").trim();
}

function readableItem<T extends Item>(item: T): T {
  const decodedContent = decodeEntities(item.content || "");
  const codeMarkers = [
    "var __INLINE_SCRIPT__", "localStorage.getItem(", "document.getElementById(",
    "regeneratorRuntime", "WeixinJSBridge", "function _typeof", "Object.defineProperty(",
  ];
  const codeStart = codeMarkers.map(marker => decodedContent.indexOf(marker)).filter(index => index >= 0).sort((a, b) => a - b)[0];
  const content = codeStart == null ? decodedContent : decodedContent.slice(0, codeStart).trim();
  return { ...item, title: decodeEntities(item.title), summary: decodeEntities(item.summary), content };
}

function isVideoItem(item: Item) {
  return /youtube|youtu\.be|vimeo|bilibili|instagram|threads|xiaohongshu/i.test(`${item.domain} ${item.url}`) || /\.(mp4|m4v|mov|webm|mpeg|mp3|m4a|wav)(?:\?|$)/i.test(item.url);
}

function StructuredSummary({ text }: { text: string }) {
  const lines = text.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const structured = lines.some(line => /^(一句话结论[:：]|核心观点$|分层大纲$|行动清单$|\d+\.\s)/.test(line));
  if (!structured) return <p className="lead">{text}</p>;
  return <section className="knowledge-outline" aria-label="AI 知识大纲">
    {lines.map((line, index) => {
      if (line.startsWith("一句话结论")) return <p className="outline-conclusion" key={index}><span>一句话结论</span>{line.replace(/^一句话结论[:：]\s*/, "")}</p>;
      if (/^(核心观点|分层大纲|行动清单)$/.test(line)) return <h2 key={index}>{line}</h2>;
      if (/^\d+\.\s/.test(line)) return <h3 key={index}>{line.replace(/^\d+\.\s*/, "")}</h3>;
      if (/^\d+\.\d+\s/.test(line)) return <p className="outline-sub" key={index}>{line.replace(/^\d+\.\d+\s*/, "")}</p>;
      if (/^[-•]\s*/.test(line)) return <p className="outline-point" key={index}>{line.replace(/^[-•]\s*/, "")}</p>;
      return <p className="outline-sub" key={index}>{line}</p>;
    })}
  </section>;
}

export default function Home() {
  const [items, setItems] = useState<Item[]>(seedItems);
  const [tab, setTab] = useState<"inbox" | "library">("inbox");
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [availableCategories, setAvailableCategories] = useState<string[]>(defaultCategories);
  const [selected, setSelected] = useState<Item | null>(null);
  const [messages, setMessages] = useState<{ mine?: boolean; text: string }[]>([
    { text: "早上好。把今天遇到的好内容发给我，我会替你读、分类和收好。" },
  ]);
  const [ready, setReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [viewer, setViewer] = useState<{ displayName: string; email: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshingId, setRefreshingId] = useState<number | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<string | null>(null);
  const [setup, setSetup] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importSource, setImportSource] = useState("iMessage");
  const [importProgress, setImportProgress] = useState<{ done: number; total: number; saved: number } | null>(null);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
    const { data } = await getSupabaseBrowserClient().auth.getSession();
    const headers = new Headers(init.headers);
    if (data.session?.access_token) headers.set("Authorization", `Bearer ${data.session.access_token}`);
    return fetch(input, { ...init, headers });
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "library") setTab("library");
    const previewItem = Number(params.get("item"));
    if (previewItem) setSelected(seedItems.find(item => item.id === previewItem) || null);
    if (params.get("portfolio") === "1") {
      setAuthenticated(false);
      setViewer(null);
      setMessages([{ text: "这是 Keepsy 的可交互产品原型。你可以浏览示范收藏、切换分类并打开内容详情。" }]);
      setReady(true);
      return;
    }
    apiFetch("/api/status").then(r => r.json()).then(async status => {
      setAuthenticated(Boolean(status.authenticated));
      setViewer(status.user || null);
      if (!status.authenticated) {
        setMessages([{ text: "欢迎体验 Keepsy。这里展示的是示范内容；登录后即可建立完全独立的私人收藏库。" }]);
        return;
      }
      const [itemsResponse, categoriesResponse] = await Promise.all([apiFetch("/api/items"), apiFetch("/api/categories")]);
      if (!itemsResponse.ok || !categoriesResponse.ok) throw new Error("私人资料库暂时无法读取");
      const data = await itemsResponse.json();
      const categoryData = await categoriesResponse.json();
      const cloudItems = (data.items as (Item & { createdAt?: string })[]).map(item => {
        const spec = categoryMap[item.category] || categoryMap.生活;
        return readableItem({ ...item, accent: spec.accent, glyph: spec.glyph, savedAt: item.createdAt ? new Date(item.createdAt).toLocaleDateString("zh-TW", { month: "short", day: "numeric" }) : "云端" });
      });
      setItems(cloudItems);
      setAvailableCategories(categoryData.categories);
    }).catch(() => setMessages(m => [...m, { text: "云端暂时没有回应，我仍保留了示范内容。" }])).finally(() => setReady(true));
  }, []);
  useEffect(() => {
    const receiveBrowserImport = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== "SHIJI_BROWSER_IMPORT") return;
      const payload = event.data.payload as { text?: string; source?: string };
      if (!payload?.text) return;
      setImportText(payload.text);
      setImportSource(payload.source || "其他来源");
      setImportProgress(null);
      setImportOpen(true);
      window.history.replaceState(null, "", window.location.pathname);
    };
    window.addEventListener("message", receiveBrowserImport);
    return () => window.removeEventListener("message", receiveBrowserImport);
  }, []);
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
    setInstalled(Boolean(standalone));
    const capturePrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const markInstalled = () => { setInstalled(true); setInstallPrompt(null); };
    window.addEventListener("beforeinstallprompt", capturePrompt);
    window.addEventListener("appinstalled", markInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", capturePrompt);
      window.removeEventListener("appinstalled", markInstalled);
    };
  }, []);
  useEffect(() => {
    // Never return the browser's scroll result as a React effect cleanup.
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const categories = useMemo(() => ["全部", ...Array.from(new Set([...availableCategories, ...items.map(i => i.category)]))], [availableCategories, items]);
  const filtered = useMemo(() => items.filter(item => {
    const text = `${item.title}${item.summary}${item.category}${item.subcategory}`.toLowerCase();
    return (category === "全部" || item.category === category) && text.includes(query.toLowerCase());
  }), [items, query, category]);
  const groupedItems = useMemo(() => {
    const groups = new Map<string, Item[]>();
    filtered.forEach(item => {
      const key = item.subcategory || "待整理";
      groups.set(key, [...(groups.get(key) || []), item]);
    });
    return Array.from(groups, ([name, groupItems]) => ({
      name,
      items: groupItems,
      readCount: groupItems.filter(item => item.read).length,
      unreadCount: groupItems.filter(item => !item.read).length,
      percentage: Math.round((groupItems.filter(item => item.read).length / groupItems.length) * 100),
    }));
  }, [filtered]);

  function signIn() {
    window.location.href = "/auth";
  }

  function requireSignIn() {
    if (authenticated) return true;
    signIn();
    return false;
  }

  async function installApp() {
    if (installed) return;
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      setInstallPrompt(null);
      return;
    }
    window.alert("iPhone：点击 Safari 底部分享按钮，再选择“添加到主屏幕”。\nAndroid：打开浏览器菜单，选择“安装应用”或“添加到主屏幕”。");
  }

  async function renameSubcategory(item: Item) {
    if (!requireSignIn()) return;
    const next = window.prompt(`修改「${item.category}」下的小类名称`, item.subcategory)?.trim();
    if (!next || next === item.subcategory) return;
    if (next.length > 40) {
      window.alert("小类名称最多 40 个字。");
      return;
    }
    const response = await apiFetch("/api/items", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, subcategory: next }),
    });
    const data = await response.json();
    if (!response.ok) {
      window.alert(data.error || "修改失败，请稍后再试。");
      return;
    }
    setItems(old => old.map(saved => saved.id === item.id ? { ...saved, subcategory: next } : saved));
    setSelected(current => current?.id === item.id ? { ...current, subcategory: next } : current);
  }

  async function addCategory() {
    if (!requireSignIn()) return;
    const name = window.prompt("新增一个大类名称")?.trim();
    if (!name) return;
    if (name.length > 30) return window.alert("大类名称最多 30 个字。");
    const response = await apiFetch("/api/categories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    const data = await response.json();
    if (!response.ok) return window.alert(data.error || "新增失败，请稍后再试。");
    setAvailableCategories(old => Array.from(new Set([...old, name])));
    setCategory(name);
  }

  async function deleteCategory(name: string) {
    if (!requireSignIn()) return;
    const itemCount = items.filter(item => item.category === name).length;
    const warning = itemCount
      ? `「${name}」中有 ${itemCount} 条收藏。删除后，这些收藏会自动移到其他大类，不会被删除。`
      : `确定删除大类「${name}」吗？`;
    if (!window.confirm(warning)) return;
    setDeletingCategory(name);
    try {
      const response = await apiFetch("/api/categories", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await response.json();
      if (!response.ok || !data.deleted) throw new Error(data.error || "删除失败");
      setAvailableCategories(old => old.filter(item => item !== name));
      setItems(old => old.map(item => item.category === name ? { ...item, category: data.fallback } : item));
      setSelected(current => current?.category === name ? { ...current, category: data.fallback } : current);
      setCategory(current => current === name ? "全部" : current);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "删除失败，请稍后再试。");
    } finally {
      setDeletingCategory(null);
    }
  }

  async function renameCategory(item: Item) {
    if (!requireSignIn()) return;
    const next = window.prompt(`修改大类\n现有类别：${availableCategories.join("、")}\n也可以直接输入新类别`, item.category)?.trim();
    if (!next || next === item.category) return;
    const response = await apiFetch("/api/items", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, category: next }) });
    const data = await response.json();
    if (!response.ok) return window.alert(data.error || "修改失败，请稍后再试。");
    setAvailableCategories(old => Array.from(new Set([...old, next])));
    setItems(old => old.map(saved => saved.id === item.id ? { ...saved, category: next } : saved));
    setSelected(current => current?.id === item.id ? { ...current, category: next } : current);
  }

  async function renameTitle(item: Item) {
    if (!requireSignIn()) return;
    const next = window.prompt("修改标题", item.title)?.trim();
    if (!next || next === item.title) return;
    const response = await apiFetch("/api/items", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, title: next }) });
    const data = await response.json();
    if (!response.ok) return window.alert(data.error || "修改失败，请稍后再试。");
    setItems(old => old.map(saved => saved.id === item.id ? { ...saved, title: next } : saved));
    setSelected(current => current?.id === item.id ? { ...current, title: next } : current);
  }

  async function refreshItem(item: Item) {
    if (!requireSignIn()) return;
    setRefreshingId(item.id);
    try {
      const response = await apiFetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: item.url, refresh: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "重新整理失败");
      const spec = categoryMap[data.item.category] || categoryMap.生活;
      const refreshed = readableItem({ ...data.item, accent: spec.accent, glyph: spec.glyph, savedAt: item.savedAt } as Item);
      setItems(old => old.map(saved => saved.id === item.id ? refreshed : saved));
      setSelected(refreshed);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "重新整理失败，请稍后再试。");
    } finally {
      setRefreshingId(null);
    }
  }

  async function toggleRead(item: Item) {
    if (!requireSignIn()) return;
    const nextRead = !item.read;
    setUpdatingId(item.id);
    try {
      const response = await apiFetch("/api/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, read: nextRead }),
      });
      const data = await response.json();
      if (!response.ok || !data.item) throw new Error(data.error || "更新失败");
      setItems(old => old.map(saved => saved.id === item.id ? { ...saved, read: Boolean(data.item.read) } : saved));
      setSelected(current => current?.id === item.id ? { ...current, read: Boolean(data.item.read) } : current);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "更新失败，请稍后再试。");
    } finally {
      setUpdatingId(null);
    }
  }

  async function deleteItem(item: Item) {
    if (!requireSignIn()) return;
    if (!window.confirm(`确定删除「${item.title}」吗？\n删除后无法恢复。`)) return;
    setDeletingId(item.id);
    try {
      const response = await apiFetch("/api/items", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const data = await response.json();
      if (!response.ok || !data.deleted) throw new Error(data.error || "删除失败");
      setItems(old => old.filter(saved => saved.id !== item.id));
      setSelected(null);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "删除失败，请稍后再试。");
    } finally {
      setDeletingId(null);
    }
  }

  function extractImportUrls(text: string) {
    const normalized = text.replace(/\\u0026/g, "&").replace(/\\\//g, "/");
    const matches = normalized.match(/https?:\/\/[^\s"'<>，。；、\])}]+/gi) || [];
    return Array.from(new Set(matches.map(url => url.replace(/[.,;!?）】」]+$/, "")))).slice(0, 50);
  }

  async function loadImportFile(file?: File) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return window.alert("文件请控制在 5MB 以内。");
    setImportText(await file.text());
  }

  async function runBulkImport() {
    if (!requireSignIn()) return;
    const urls = extractImportUrls(importText);
    if (!urls.length) return window.alert("没有识别到网页链接。请粘贴聊天记录，或上传包含链接的 TXT、CSV、JSON 文件。");
    setImportProgress({ done: 0, total: urls.length, saved: 0 });
    let saved = 0;
    for (let index = 0; index < urls.length; index++) {
      try {
        const response = await apiFetch("/api/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: urls[index], note: `批量导入自 ${importSource}` }),
        });
        const data = await response.json();
        if (response.ok && data.item) {
          const spec = categoryMap[data.item.category] || categoryMap.生活;
          const imported = readableItem({ ...data.item, accent: spec.accent, glyph: spec.glyph, savedAt: "刚刚" } as Item);
          setItems(old => data.duplicate ? old : [imported, ...old.filter(item => item.id !== imported.id)]);
          if (!data.duplicate) saved++;
        }
      } catch { /* continue importing the remaining links */ }
      setImportProgress({ done: index + 1, total: urls.length, saved });
    }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!requireSignIn()) return;
    const value = input.trim();
    if (!value) return;
    setMessages(m => [...m, { mine: true, text: value }]);
    setInput("");

    const urlMatch = value.match(/https?:\/\/\S+/);
    const moveMatch = value.match(/(?:分到|归到|放到)\s*[「“]?([^→>」”下\s]+)[」”]?\s*(?:下|→|>)?\s*(?:的)?\s*[「“]?([^」”\s]+)?/);
    if (urlMatch) {
      setSaving(true);
      setMessages(m => [...m, { text: "正在阅读网页、生成摘要并同步到云端…" }]);
      try {
        const note = value.replace(urlMatch[0], "").replace(/收藏|帮我|这个|一下/g, "").trim();
        const response = await apiFetch("/api/items", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: urlMatch[0], note }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "收藏失败");
        const spec = categoryMap[data.item.category] || categoryMap.生活;
        const item = readableItem({ ...data.item, accent: spec.accent, glyph: spec.glyph, savedAt: "刚刚" } as Item);
        setItems(old => data.duplicate ? old : data.repaired ? old.map(saved => saved.id === item.id ? item : saved) : [item, ...old]);
        setMessages(m => [...m, { text: `${data.duplicate ? "这条已经收藏过了" : data.repaired ? "已重新抓取并修复摘要" : "收好了"} ✓\n${item.category} → ${item.subcategory}\n${item.aiProcessed ? "AI 已完成摘要与分类。" : "已抽取正文并同步云端；AI 密钥配置后会自动智能分类。"}` }]);
      } catch (error) { setMessages(m => [...m, { text: `没有收成功：${error instanceof Error ? error.message : "请稍后再试"}` }]); }
      finally { setSaving(false); }
    } else if (moveMatch && items.length) {
      const big = moveMatch[1] || "生活";
      const small = moveMatch[2] || "自定义";
      setItems(old => old.map((it, index) => index === 0 ? { ...it, category: big, subcategory: small } : it));
      apiFetch("/api/items", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: items[0].id, category: big, subcategory: small }) });
      window.setTimeout(() => setMessages(m => [...m, { text: `已调整 ✓\n最近一条收藏现在属于「${big} → ${small}」。` }]), 350);
    } else {
      setQuery(value.replace(/给我看看|找一下|我想看|的内容|最近/g, "").trim());
      setTab("library");
      window.setTimeout(() => setMessages(m => [...m, { text: "我在内容库里为你筛选好了。" }]), 300);
    }
  }

  return (
    <main className={`app-shell ${authenticated ? "" : "demo-mode"}`}>
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">拾</span><span>拾集<small>你的私人知识收件箱</small></span></div>
        <nav>
          <button className={tab === "inbox" ? "active" : ""} onClick={() => setTab("inbox")}><span>⌁</span> 收件箱 <b>{items.filter(i => !i.read).length}</b></button>
          <button className={tab === "library" ? "active" : ""} onClick={() => setTab("library")}><span>▦</span> 内容库</button>
        </nav>
        <div className="side-section"><p>分类</p>{categories.slice(1).map(cat => <button key={cat} onClick={() => { setCategory(cat); setTab("library"); }}><i className={`dot ${categoryMap[cat]?.accent || "coral"}`} />{cat}<em>{items.filter(i => i.category === cat).length}</em></button>)}</div>
        <button className="iphone-entry import-entry" onClick={() => authenticated ? setImportOpen(true) : signIn()}><span>⇩</span><p>批量导入收藏<small>{authenticated ? "聊天记录 · 小红书 · YouTube" : "登录后使用"}</small></p><b>→</b></button>
        <button className="iphone-entry" onClick={() => authenticated ? setSetup(true) : signIn()}><span>⌁</span><p>添加到 iPhone 分享<small>{authenticated ? "用快捷指令一键收藏" : "登录后使用"}</small></p><b>→</b></button>
        <button className="iphone-entry app-install" onClick={installApp}><span>▣</span><p>{installed ? "Keepsy App 已安装" : "安装 Keepsy App"}<small>{installed ? "可从手机桌面直接打开" : "iPhone · Android · 电脑"}</small></p><b>{installed ? "✓" : "↓"}</b></button>
        <div className="weekly"><span>本周回顾</span><strong>{items.length}</strong><p>条灵感已同步到云端</p><div><i /></div></div>
        <div className="profile"><span>{authenticated ? (viewer?.displayName?.[0] || "Y") : "K"}</span><p>{authenticated ? (viewer?.displayName || "我的 Keepsy") : "公开体验"}<small>{authenticated ? "私人内容仅自己可见" : "免费注册，建立独立收藏库"}</small></p>{authenticated ? <a href="/auth?mode=signout">退出</a> : <button onClick={signIn}>注册 / 登录</button>}</div>
      </aside>

      <section className="workspace">
        <header className="topbar"><button className="mobile-brand" onClick={() => setTab("inbox")}>拾</button><div><p>{tab === "inbox" ? "收件箱" : "内容库"}</p><span>{authenticated ? (tab === "inbox" ? "有什么值得留下的？" : `${filtered.length} 条收藏，慢慢看`) : "任何人可浏览演示 · 注册后拥有独立私人收藏库"}</span></div>{!installed && <button className="install-button" onClick={installApp}>安装 App</button>}{!authenticated && ready && <button className="signin-button" onClick={signIn}>免费注册 / 登录</button>}<button className="round" onClick={() => setTab("library")} aria-label="搜索">⌕</button></header>

        {tab === "inbox" ? (
          <div className="chat-view">
            <div className="date-label">今天</div>
            <div className="messages">
              {messages.map((message, index) => <div key={index} className={`message-row ${message.mine ? "mine" : "bot"}`}>{!message.mine && <span className="bot-avatar">拾</span>}<div className="bubble">{message.text.split("\n").map((line, i) => <span key={i}>{line}</span>)}</div></div>)}
              <div className="smart-card"><div className="smart-head"><span>✦</span><p>今日拾集<small>已经替你整理好了</small></p><b>{items.length}</b></div><div className="mini-grid">{items.slice(0, 3).map(item => <button key={item.id} onClick={() => setSelected(item)}><i className={item.accent}>{item.glyph}</i><span>{item.title}<small>{item.category} · {item.readTime} 分钟</small></span></button>)}</div><button className="see-all" onClick={() => setTab("library")}>查看全部收藏 <span>→</span></button></div>
              <div ref={endRef} />
            </div>
            <form className="composer" onSubmit={send}><button type="button" aria-label="添加" onClick={() => authenticated ? setSetup(true) : signIn()}>＋</button><input disabled={saving || !authenticated} value={input} onChange={e => setInput(e.target.value)} placeholder={!authenticated ? "登录后粘贴链接，建立你的私人收藏库" : saving ? "正在整理这条内容…" : "粘贴链接，或告诉我你想找什么…"} /><button className="send" disabled={saving || !authenticated} aria-label="发送">{saving ? "·" : "↑"}</button><p>{ready ? (authenticated ? "云端已连接 · 每位用户拥有独立资料库" : "当前为只读演示 · 登录后才能收藏、编辑和删除") : "正在确认访问状态…"}</p></form>
          </div>
        ) : (
          <div className="library-view">
            <div className="library-intro"><div><span className="eyebrow">YOUR COLLECTION</span><h1>值得留下的，<br />都在这里。</h1></div><p>不必记住标题。搜一个模糊的念头，<br />我会帮你把它找回来。</p></div>
            <div className="filters"><label>⌕<input value={query} onChange={e => setQuery(e.target.value)} placeholder="搜索标题、想法或分类…" /></label><div>{categories.map(cat => cat === "全部" ? <button key={cat} onClick={() => setCategory(cat)} className={category === cat ? "active" : ""}>{cat}</button> : <span className={`category-filter ${category === cat ? "active" : ""}`} key={cat}><button onClick={() => setCategory(cat)}>{cat}</button>{authenticated && <button className="remove-category" disabled={deletingCategory === cat} onClick={() => deleteCategory(cat)} aria-label={`删除大类 ${cat}`} title="删除大类">{deletingCategory === cat ? "…" : "×"}</button>}</span>)}{authenticated ? <button className="add-category" onClick={addCategory}>＋ 新建大类</button> : <button className="add-category" onClick={signIn}>登录后自定义</button>}</div></div>
            <div className="subcategory-groups">{groupedItems.map(group => <section className="subcategory-group" key={group.name}><header className="subcategory-progress"><div><p>小类目</p><h2>{group.name}</h2></div><div className="progress-summary"><span><b>{group.percentage}%</b> 已读</span><small>{group.readCount} 条已读 · {group.unreadCount} 条未读</small></div><div className="progress-track" role="progressbar" aria-label={`${group.name}阅读进度`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={group.percentage}><i style={{ width: `${group.percentage}%` }} /></div></header><div className="card-grid">{group.items.map(item => <article key={item.id} className={`content-card ${item.read ? "is-read" : "is-unread"}`} onClick={() => setSelected(item)}><div className={`visual ${item.accent} ${item.imageUrl ? "has-image" : ""}`} style={item.imageUrl ? { backgroundImage: `linear-gradient(rgba(20,20,15,.05),rgba(20,20,15,.24)),url(${item.imageUrl})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}><span className="source-chip">{item.source}</span><span className={`read-chip ${item.read ? "" : "unread-chip"}`}>{item.read ? "✓ 已读" : "● 未读"}</span><b>{item.imageUrl ? "" : item.glyph}</b><small>{item.domain}</small></div><div className="card-copy"><div className="tags"><button className="tag-edit" title="修改大类" onClick={event => { event.stopPropagation(); renameCategory(item); }}>{item.category} <b>✎</b></button><button className="tag-edit" title="修改小类名称" onClick={event => { event.stopPropagation(); renameSubcategory(item); }}>{item.subcategory} <b>✎</b></button></div><h2>{item.title}</h2><p>{item.summary || item.content?.slice(0, 170)}</p><footer><span>{item.savedAt}</span><span>{item.read ? "已读 · 再次查看 →" : "未读 · 开始阅读 →"}</span></footer></div></article>)}</div></section>)}</div>
            {!filtered.length && <div className="empty"><span>⌁</span><h2>还没有找到相近的收藏</h2><p>换一个更模糊的关键词试试看。</p></div>}
          </div>
        )}
      </section>

      <nav className="bottom-nav"><button className={tab === "inbox" ? "active" : ""} onClick={() => setTab("inbox")}><span>⌁</span>收件箱</button><button className="quick-add" onClick={() => authenticated ? setImportOpen(true) : signIn()}>＋</button><button className={tab === "library" ? "active" : ""} onClick={() => setTab("library")}><span>▦</span>内容库</button></nav>

      {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><article className="reader" onClick={e => e.stopPropagation()}><button className="close" onClick={() => setSelected(null)}>×</button><div className={`reader-hero ${selected.accent}`} style={selected.imageUrl ? { backgroundImage: `linear-gradient(rgba(20,20,15,.1),rgba(20,20,15,.22)),url(${selected.imageUrl})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}><span>{selected.source}</span><b>{selected.imageUrl ? "" : selected.glyph}</b></div><div className="reader-body"><div className="tags"><button className="tag-edit" title="修改大类" onClick={() => renameCategory(selected)}>{selected.category} <b>✎</b></button><button className="tag-edit" title="修改小类名称" onClick={() => renameSubcategory(selected)}>{selected.subcategory} <b>✎</b></button>{isVideoItem(selected) && <span>视频转文字</span>}{selected.aiProcessed && <span>AI 整理</span>}{selected.read && <span className="read-status">✓ 已读</span>}</div><h1>{selected.title}<button className="title-edit" onClick={() => renameTitle(selected)} aria-label="修改标题">✎</button></h1><StructuredSummary text={selected.summary} /><hr /><details className="source-details"><summary>{isVideoItem(selected) ? "展开视频文字稿" : "展开原始正文"}</summary><p className="article-text">{selected.content || (isVideoItem(selected) ? "该平台没有公开字幕或可读取的视频文件，因此暂时无法生成文字稿。你仍可通过下方按钮查看原始视频。" : "该平台没有向网页访问器开放正文，因此目前只能显示标题和 AI 摘要。你可以点击下方“重新提取并整理”再次尝试。")}</p></details><div className="reader-actions"><button disabled={refreshingId === selected.id} onClick={() => refreshItem(selected)}>{refreshingId === selected.id ? "正在重新整理…" : "↻ 重新提取并整理"}</button><button className={selected.read ? "read-active" : ""} disabled={updatingId === selected.id} onClick={() => toggleRead(selected)}>{updatingId === selected.id ? "正在更新…" : selected.read ? "↶ 标为未读" : "✓ 标为已读"}</button><a href={selected.url} target="_blank" rel="noreferrer">查看原始页面 ↗</a><button className="delete-action" disabled={deletingId === selected.id} onClick={() => deleteItem(selected)}>{deletingId === selected.id ? "正在删除…" : "删除收藏"}</button></div></div></article></div>}
      {importOpen && <div className="modal-backdrop" onClick={() => !importProgress || importProgress.done === importProgress.total ? setImportOpen(false) : undefined}><article className="import-card" onClick={event => event.stopPropagation()}><button className="close" disabled={Boolean(importProgress && importProgress.done < importProgress.total)} onClick={() => setImportOpen(false)}>×</button><p className="eyebrow">BULK IMPORT</p><h2>批量导入收藏</h2><p className="import-intro">粘贴聊天记录、上传导出文件，或使用浏览器助手读取当前收藏页。拾集会自动找出链接、去重、读取并智能分类。</p><a className="extension-download" href="/shiji-browser-helper.zip" download>⌁ 下载“拾集网页助手”</a><div className="source-options">{["iMessage","小红书","YouTube","X","Medium","Substack","其他来源"].map(source => <button className={importSource === source ? "active" : ""} key={source} onClick={() => setImportSource(source)}>{source}</button>)}</div><textarea value={importText} onChange={event => setImportText(event.target.value)} placeholder={"在这里粘贴聊天记录或一批链接…\n\n例如：\n今天看到这个很有用 https://example.com/article"} /><label className="file-drop">⇧ 上传 TXT / CSV / JSON<input type="file" accept=".txt,.csv,.json,text/plain,text/csv,application/json" onChange={event => loadImportFile(event.target.files?.[0])} /></label>{importProgress && <div className="import-progress"><div><i style={{ width: `${Math.round(importProgress.done / importProgress.total * 100)}%` }} /></div><p>{importProgress.done < importProgress.total ? `正在整理 ${importProgress.done + 1}/${importProgress.total}…` : `导入完成：新增 ${importProgress.saved} 条，重复 ${importProgress.total - importProgress.saved} 条`}</p></div>}<button className="import-submit" disabled={Boolean(importProgress && importProgress.done < importProgress.total)} onClick={runBulkImport}>{importProgress && importProgress.done < importProgress.total ? "正在批量导入…" : `识别并导入${extractImportUrls(importText).length ? ` ${extractImportUrls(importText).length} 条` : ""}`}</button><small>单次最多导入 50 个链接。浏览器助手只读取你当前打开的收藏页面，不上传账号密码或 Cookie。</small></article></div>}
      {setup && <div className="modal-backdrop" onClick={() => setSetup(false)}><article className="setup-card" onClick={e => e.stopPropagation()}><button className="close" onClick={() => setSetup(false)}>×</button><span className="setup-icon">⌁</span><p className="eyebrow">IPHONE QUICK SAVE</p><h2>从任何 App，一键收进拾集</h2><ol><li><b>1</b><span>打开 iPhone「快捷指令」，新建快捷指令。</span></li><li><b>2</b><span>打开“在共享表单中显示”，接收类型选择“URL”。</span></li><li><b>3</b><span>加入“打开 URL”，填写下方地址，并把链接末尾接上“快捷指令输入”。</span></li><li><b>4</b><span>命名为“收藏到拾集”。以后在小红书、Safari 等 App 点分享即可。</span></li></ol><code>{typeof window !== "undefined" ? `${window.location.origin}/save?url=` : "/save?url="}</code><button className="primary" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/save?url=`)}>复制快捷入口</button><small>第一次使用会要求登录；之后收藏会直接同步到你的私人资料库。</small></article></div>}
    </main>
  );
}
