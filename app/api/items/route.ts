import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { categoryDefinitions, savedItems } from "../../../db/schema";
import { getChatGPTUser } from "../../chatgpt-auth";

const CATEGORIES = ["工作", "学习", "生活", "健康", "美妆", "学术", "心理"];

async function ownerEmail() {
  const user = await getChatGPTUser();
  return user?.email || "local-preview@shiji.app";
}

function sourceFor(domain: string) {
  if (domain.includes("xiaohongshu")) return "小红书";
  if (domain.includes("instagram")) return "Instagram";
  if (domain.includes("threads")) return "Threads";
  if (domain.includes("weixin") || domain.includes("wechat")) return "公众号";
  if (domain.includes("youtube") || domain.includes("youtu.be")) return "YouTube";
  return "网页";
}

function fallbackCategory(text: string) {
  const rules: [string, RegExp, string][] = [
    ["学术", /论文|研究|academic|paper|journal/i, "研究方法"],
    ["健康", /健康|运动|睡眠|饮食|health|fitness/i, "健康习惯"],
    ["美妆", /美妆|护肤|皮肤|妆|beauty|skin/i, "护肤"],
    ["心理", /心理|情绪|焦虑|拖延|内耗/i, "情绪管理"],
    ["工作", /工作|效率|管理|商业|职场|productivity/i, "效率系统"],
    ["学习", /学习|读书|课程|知识|learn/i, "知识输入"],
  ];
  const match = rules.find(([, re]) => re.test(text));
  return { category: match?.[0] || "生活", subcategory: match?.[2] || "生活灵感" };
}

function safeUrl(raw: string) {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error("仅支持网页链接");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || /^(127\.|10\.|192\.168\.|169\.254\.)/.test(host)) throw new Error("不支持内部网络地址");
  return url;
}

function decode(value: string) {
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

function meta(html: string, key: string) {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, "i"),
  ];
  return decode(patterns.map(p => html.match(p)?.[1]).find(Boolean) || "");
}

function isVideoHost(url: URL) {
  return /(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)vimeo\.com$|(^|\.)bilibili\.com$|(^|\.)instagram\.com$|(^|\.)threads\.net$|(^|\.)xiaohongshu\.com$/.test(url.hostname);
}

function youtubeTranscript(html: string) {
  const match = html.match(/"captionTracks":(\[[\s\S]*?\]),"audioTracks"/);
  if (!match) return "";
  try {
    const tracks = JSON.parse(match[1]) as { baseUrl?: string; languageCode?: string }[];
    const track = tracks.find(item => /^zh/.test(item.languageCode || "")) || tracks.find(item => /^en/.test(item.languageCode || "")) || tracks[0];
    return track?.baseUrl || "";
  } catch {
    return "";
  }
}

async function fetchYouTubeTranscript(html: string) {
  const captionUrl = youtubeTranscript(html);
  if (!captionUrl) return "";
  try {
    const response = await fetch(`${captionUrl}&fmt=json3`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; ShijiBot/1.0)" } });
    if (!response.ok) return "";
    const data = await response.json() as { events?: { segs?: { utf8?: string }[] }[] };
    return decode((data.events || []).flatMap(event => event.segs || []).map(segment => segment.utf8 || "").join(" ")).slice(0, 18000);
  } catch {
    return "";
  }
}

async function transcribeMedia(mediaUrl: URL) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return "";
  const response = await fetch(mediaUrl, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; ShijiBot/1.0)" },
    redirect: "follow",
  });
  if (!response.ok) return "";
  const type = response.headers.get("content-type")?.split(";")[0] || "";
  const size = Number(response.headers.get("content-length") || "0");
  if ((!type.startsWith("audio/") && !type.startsWith("video/")) || !size || size > 20 * 1024 * 1024) return "";
  const extension = type.split("/")[1]?.replace("quicktime", "mov") || "mp4";
  const form = new FormData();
  form.append("model", "gpt-4o-mini-transcribe");
  form.append("response_format", "json");
  form.append("file", new Blob([await response.arrayBuffer()], { type }), `video.${extension}`);
  const transcription = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!transcription.ok) return "";
  const data = await transcription.json() as { text?: string };
  return decode(data.text || "").slice(0, 18000);
}

async function extractPage(url: URL) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; ShijiBot/1.0)" }, redirect: "follow" });
    if (!response.ok) throw new Error(`网页返回 ${response.status}`);
    const type = response.headers.get("content-type") || "";
    if (!type.includes("text/html")) {
      const content = await transcribeMedia(url);
      return { title: url.pathname.split("/").pop() || url.hostname, description: content ? "视频内容已自动转成文字。" : "媒体链接已保存，但文件过大或无法公开读取。", content, imageUrl: "" };
    }
    const html = (await response.text()).slice(0, 1_500_000);
    const title = meta(html, "og:title") || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || url.hostname);
    const description = meta(html, "og:description") || meta(html, "description");
    const imageUrl = meta(html, "og:image");
    let content = "";
    if (/youtube\.com|youtu\.be/.test(url.hostname)) content = await fetchYouTubeTranscript(html);
    if (!content && isVideoHost(url)) {
      const media = meta(html, "og:video") || meta(html, "og:video:url") || meta(html, "twitter:player:stream");
      if (media) {
        try { content = await transcribeMedia(safeUrl(new URL(media, url).toString())); } catch { /* platform did not expose a downloadable media file */ }
      }
    }
    if (!content) content = decode(html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<noscript[\s\S]*?<\/noscript>/gi, " ").replace(/<[^>]+>/g, " ")).slice(0, 18000);
    return { title: title.slice(0, 240), description: description.slice(0, 700), content, imageUrl };
  } finally { clearTimeout(timer); }
}

async function analyze(input: { title: string; description: string; content: string; domain: string }, categories: string[]) {
  const fallback = fallbackCategory(`${input.title} ${input.description} ${input.content.slice(0, 1000)}`);
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { ...fallback, summary: input.description || "内容已保存，等待稍后阅读。", aiProcessed: false };
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "gpt-5-nano", reasoning: { effort: "low" }, max_output_tokens: 180,
      input: `你是私人知识库的整理助手。根据内容返回严格 JSON，不要 markdown。category 必须是：${categories.join("、")} 之一；优先选择语义最贴切的使用者自定义类别。subcategory 是 2-6 个中文字；summary 是 45-90 字中文摘要。\n标题：${input.title}\n来源：${input.domain}\n描述：${input.description}\n正文：${input.content.slice(0, 2500)}`,
      text: { format: { type: "json_schema", name: "saved_item", strict: true, schema: { type: "object", additionalProperties: false, properties: { category: { type: "string", enum: categories }, subcategory: { type: "string" }, summary: { type: "string" } }, required: ["category", "subcategory", "summary"] } } },
    }),
  });
  if (!response.ok) return { ...fallback, summary: input.description || "内容已保存，等待稍后阅读。", aiProcessed: false };
  const data = await response.json() as { output_text?: string; output?: { content?: { text?: string }[] }[] };
  const raw = data.output_text || data.output?.flatMap(o => o.content || []).map(c => c.text || "").join("") || "";
  try { return { ...JSON.parse(raw), aiProcessed: true }; } catch { return { ...fallback, summary: input.description || "内容已保存，等待稍后阅读。", aiProcessed: false }; }
}

export async function GET() {
  try {
    const email = await ownerEmail();
    const items = await getDb().select().from(savedItems).where(eq(savedItems.ownerEmail, email)).orderBy(desc(savedItems.createdAt), desc(savedItems.id)).limit(250);
    return Response.json({ items });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "读取失败" }, { status: 500 }); }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json() as { url?: string; note?: string };
    const url = safeUrl(payload.url || "");
    const email = await ownerEmail();
    const existing = await getDb().select().from(savedItems).where(and(eq(savedItems.ownerEmail, email), eq(savedItems.url, url.toString()))).limit(1);
    if (existing[0]) return Response.json({ item: existing[0], duplicate: true });
    let page = { title: url.hostname, description: payload.note || "", content: "", imageUrl: "" };
    try { page = await extractPage(url); } catch { /* keep a useful bookmark even when a platform blocks extraction */ }
    if (payload.note?.trim()) page.description = `${payload.note.trim()} ${page.description}`.trim();
    const customCategories = await getDb().select().from(categoryDefinitions).where(eq(categoryDefinitions.ownerEmail, email));
    const categories = [...CATEGORIES, ...customCategories.map(item => item.name).filter(name => !CATEGORIES.includes(name))];
    const ai = await analyze({ ...page, domain: url.hostname }, categories);
    const [item] = await getDb().insert(savedItems).values({ ownerEmail: email, url: url.toString(), title: page.title, source: sourceFor(url.hostname), domain: url.hostname.replace(/^www\./, ""), category: ai.category, subcategory: ai.subcategory, summary: ai.summary, content: page.content, imageUrl: page.imageUrl || null, readTime: Math.max(1, Math.ceil(page.content.length / 600)), aiProcessed: ai.aiProcessed }).returning();
    return Response.json({ item }, { status: 201 });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "收藏失败" }, { status: 400 }); }
}

export async function PATCH(request: Request) {
  try {
    const email = await ownerEmail();
    const body = await request.json() as { id?: number; title?: string; category?: string; subcategory?: string; read?: boolean };
    if (!body.id) return Response.json({ error: "缺少收藏编号" }, { status: 400 });
    const update: { title?: string; category?: string; subcategory?: string; read?: boolean } = {};
    if (body.title?.trim()) update.title = body.title.trim().slice(0, 240);
    if (body.category) update.category = body.category.slice(0, 30);
    if (body.subcategory) update.subcategory = body.subcategory.slice(0, 40);
    if (typeof body.read === "boolean") update.read = body.read;
    if (update.category && !CATEGORIES.includes(update.category)) {
      const exists = await getDb().select().from(categoryDefinitions).where(and(eq(categoryDefinitions.ownerEmail, email), eq(categoryDefinitions.name, update.category))).limit(1);
      if (!exists[0]) await getDb().insert(categoryDefinitions).values({ ownerEmail: email, name: update.category });
    }
    const [item] = await getDb().update(savedItems).set(update).where(and(eq(savedItems.id, body.id), eq(savedItems.ownerEmail, email))).returning();
    return Response.json({ item });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "更新失败" }, { status: 400 }); }
}
