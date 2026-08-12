import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { categoryDefinitions, categoryExclusions, savedItems } from "../../../db/schema";
import { getChatGPTUser } from "../../chatgpt-auth";

const CATEGORIES = ["工作", "学习", "生活", "健康", "美妆", "学术", "心理"];

async function ownerEmail() {
  const user = await getChatGPTUser();
  return user?.email || null;
}

function sourceFor(domain: string) {
  if (domain.includes("xiaohongshu")) return "小红书";
  if (domain.includes("instagram")) return "Instagram";
  if (domain.includes("threads")) return "Threads";
  if (domain.includes("weixin") || domain.includes("wechat")) return "公众号";
  if (domain.includes("youtube") || domain.includes("youtu.be")) return "YouTube";
  return "网页";
}

function fallbackCategory(text: string, categories: string[]) {
  const rules: [string, RegExp, string][] = [
    ["学术", /论文|研究|academic|paper|journal/i, "研究方法"],
    ["健康", /健康|运动|睡眠|饮食|health|fitness/i, "健康习惯"],
    ["美妆", /美妆|护肤|皮肤|妆|beauty|skin/i, "护肤"],
    ["心理", /心理|情绪|焦虑|拖延|内耗/i, "情绪管理"],
    ["工作", /工作|效率|管理|商业|职场|productivity/i, "效率系统"],
    ["学习", /学习|读书|课程|知识|learn/i, "知识输入"],
  ];
  const match = rules.find(([name, re]) => categories.includes(name) && re.test(text));
  return { category: match?.[0] || (categories.includes("生活") ? "生活" : categories[0]), subcategory: match?.[2] || "待整理" };
}

async function availableCategories(email: string) {
  const custom = await getDb().select().from(categoryDefinitions).where(eq(categoryDefinitions.ownerEmail, email));
  const excluded = await getDb().select().from(categoryExclusions).where(eq(categoryExclusions.ownerEmail, email));
  const excludedNames = new Set(excluded.map(item => item.name));
  return [...CATEGORIES, ...custom.map(item => item.name).filter(name => !CATEGORIES.includes(name))].filter(name => !excludedNames.has(name));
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

function cleanReadableHtml(fragment: string) {
  const text = decode(fragment
    .replace(/<(script|style|noscript|template|svg|canvas)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/section|\/div|\/li|\/h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " "));
  return text
    .replace(/(?:var\s+__INLINE_SCRIPT__|window\.__|document\.getElementById|function\s*\([^)]*\)\s*\{)[\s\S]*$/i, "")
    .replace(/微信扫一扫[^。；\n]*|取消允许|轻点两下取消[^。；\n]*|在小程序中沉浸阅读|点击阅读原文|预览时标签不可点/gi, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 18000);
}

function extractWechatContent(html: string) {
  const marker = html.match(/<[^>]+\bid=["']js_content["'][^>]*>/i);
  if (marker?.index == null) return "";
  const start = marker.index + marker[0].length;
  const tail = html.slice(start);
  const boundaries = [
    tail.search(/<div[^>]+\bid=["']js_pc_qr_code["']/i),
    tail.search(/<div[^>]+\bclass=["'][^"']*rich_media_area_extra/i),
    tail.search(/<\/article>/i),
    tail.search(/<script\b/i),
  ].filter(index => index > 0);
  const end = boundaries.length ? Math.min(...boundaries) : Math.min(tail.length, 500_000);
  return cleanReadableHtml(tail.slice(0, end));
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
    if (!content && /mp\.weixin\.qq\.com|weixin\.qq\.com/.test(url.hostname)) content = extractWechatContent(html);
    if (!content) content = cleanReadableHtml(html);
    return { title: title.slice(0, 240), description: description.slice(0, 700), content, imageUrl };
  } finally { clearTimeout(timer); }
}

async function analyze(input: { title: string; description: string; content: string; domain: string }, categories: string[]) {
  const fallback = fallbackCategory(`${input.title} ${input.description} ${input.content.slice(0, 1000)}`, categories);
  const isLongKnowledge = input.content.length >= 1200;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { ...fallback, summary: input.description || "内容已保存，等待稍后阅读。", aiProcessed: false };
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "gpt-5-nano", reasoning: { effort: "low" }, max_output_tokens: isLongKnowledge ? 700 : 260,
      input: `你是私人知识库的内容编辑。请先识别并忽略页面菜单、分享提示、关注引导、版权声明、推荐阅读、JavaScript/CSS 代码和重复标题，再根据真正正文返回严格 JSON，不要 markdown。

分类要求：
- category 必须从这些大类中选择：${categories.join("、")}
- 优先选择语义最贴切的使用者自定义类别，不要只根据来源平台分类
- subcategory 用 2-8 个中文字准确描述具体主题

摘要要求：
${isLongKnowledge ? `- 这是知识长文，summary 必须输出层级分明的纯文本大纲，严格使用以下格式：
一句话结论：用不超过 45 字说清核心结论

核心观点
- 观点一（每点不超过 35 字）
- 观点二
- 观点三

分层大纲
1. 一级主题
   1.1 关键概念或论据
   1.2 方法、步骤或案例
2. 一级主题
   2.1 关键概念或论据

行动清单
- 读者可以立刻执行的动作
- 最多 3 项
- 总字数控制在 260-450 个中文字；一级主题 3-6 个，每个主题下 1-3 个二级要点
- 合并重复内容，删除宣传、寒暄、课程预告和安装命令的琐碎展开
- 保留重要数字、步骤、定义和因果关系，不写连续长段落`
: `- 70-130 个中文字，写成 2-3 句自然中文
- 第一优先说明内容讨论什么；随后给出最重要的事实、观点、方法或参与条件
- 让没有打开原文的人也能判断是否值得阅读`}
- 不照抄标题，不使用“本文介绍了”“值得一读”等空话
- 若正文不足，只总结能够确认的信息，不猜测、不补造

<标题>${input.title}</标题>
<来源>${input.domain}</来源>
<页面描述>${input.description}</页面描述>
<正文>${input.content.slice(0, isLongKnowledge ? 12000 : 4500)}</正文>`,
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
    if (!email) return Response.json({ error: "请先登录后查看私人收藏" }, { status: 401 });
    const items = await getDb().select().from(savedItems).where(eq(savedItems.ownerEmail, email)).orderBy(desc(savedItems.createdAt), desc(savedItems.id)).limit(250);
    const pollutedIndex = items.findIndex(item => /__INLINE_SCRIPT__|localStorage\.getItem|document\.getElementById|regeneratorRuntime|WeixinJSBridge|function\s*\(/i.test(item.content));
    if (pollutedIndex >= 0) {
      const old = items[pollutedIndex];
      try {
        const url = safeUrl(old.url);
        const page = await extractPage(url);
        const categories = await availableCategories(email);
        const ai = await analyze({ ...page, domain: url.hostname }, categories);
        const [repaired] = await getDb().update(savedItems).set({
          title: page.title,
          category: ai.category,
          subcategory: ai.subcategory,
          summary: ai.summary,
          content: page.content,
          imageUrl: page.imageUrl || null,
          readTime: Math.max(1, Math.ceil(page.content.length / 600)),
          aiProcessed: ai.aiProcessed,
        }).where(and(eq(savedItems.id, old.id), eq(savedItems.ownerEmail, email))).returning();
        if (repaired) items[pollutedIndex] = repaired;
      } catch { /* return the safely filtered client view and retry on a future load */ }
    }
    return Response.json({ items });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "读取失败" }, { status: 500 }); }
}

export async function POST(request: Request) {
  try {
    const email = await ownerEmail();
    if (!email) return Response.json({ error: "请先登录后再收藏内容" }, { status: 401 });
    const payload = await request.json() as { url?: string; note?: string; refresh?: boolean };
    const url = safeUrl(payload.url || "");
    const existing = await getDb().select().from(savedItems).where(and(eq(savedItems.ownerEmail, email), eq(savedItems.url, url.toString()))).limit(1);
    const repairExisting = existing[0] && /__INLINE_SCRIPT__|document\.getElementById|window\.__|function\s*\(/i.test(existing[0].content);
    if (existing[0] && !repairExisting && !payload.refresh) return Response.json({ item: existing[0], duplicate: true });
    let page = { title: url.hostname, description: payload.note || "", content: "", imageUrl: "" };
    try { page = await extractPage(url); } catch { /* keep a useful bookmark even when a platform blocks extraction */ }
    if (payload.note?.trim()) page.description = `${payload.note.trim()} ${page.description}`.trim();
    const categories = await availableCategories(email);
    const ai = await analyze({ ...page, domain: url.hostname }, categories);
    const values = { title: page.title, source: sourceFor(url.hostname), domain: url.hostname.replace(/^www\./, ""), category: ai.category, subcategory: ai.subcategory, summary: ai.summary, content: page.content, imageUrl: page.imageUrl || null, readTime: Math.max(1, Math.ceil(page.content.length / 600)), aiProcessed: ai.aiProcessed };
    if (existing[0]) {
      const [item] = await getDb().update(savedItems).set(values).where(and(eq(savedItems.id, existing[0].id), eq(savedItems.ownerEmail, email))).returning();
      return Response.json({ item, duplicate: false, repaired: true });
    }
    const [item] = await getDb().insert(savedItems).values({ ownerEmail: email, url: url.toString(), ...values }).returning();
    return Response.json({ item }, { status: 201 });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "收藏失败" }, { status: 400 }); }
}

export async function PATCH(request: Request) {
  try {
    const email = await ownerEmail();
    if (!email) return Response.json({ error: "请先登录后再编辑收藏" }, { status: 401 });
    const body = await request.json() as { id?: number; title?: string; category?: string; subcategory?: string; read?: boolean };
    if (!body.id) return Response.json({ error: "缺少收藏编号" }, { status: 400 });
    const update: { title?: string; category?: string; subcategory?: string; read?: boolean } = {};
    if (body.title?.trim()) update.title = body.title.trim().slice(0, 240);
    if (body.category) update.category = body.category.slice(0, 30);
    if (body.subcategory) update.subcategory = body.subcategory.slice(0, 40);
    if (typeof body.read === "boolean") update.read = body.read;
    if (update.category && !CATEGORIES.includes(update.category)) {
      await getDb().delete(categoryExclusions).where(and(eq(categoryExclusions.ownerEmail, email), eq(categoryExclusions.name, update.category)));
      const exists = await getDb().select().from(categoryDefinitions).where(and(eq(categoryDefinitions.ownerEmail, email), eq(categoryDefinitions.name, update.category))).limit(1);
      if (!exists[0]) await getDb().insert(categoryDefinitions).values({ ownerEmail: email, name: update.category });
    }
    const [item] = await getDb().update(savedItems).set(update).where(and(eq(savedItems.id, body.id), eq(savedItems.ownerEmail, email))).returning();
    return Response.json({ item });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "更新失败" }, { status: 400 }); }
}

export async function DELETE(request: Request) {
  try {
    const email = await ownerEmail();
    if (!email) return Response.json({ error: "请先登录后再删除收藏" }, { status: 401 });
    const body = await request.json() as { id?: number };
    if (!body.id) return Response.json({ error: "缺少收藏编号" }, { status: 400 });
    const [item] = await getDb().delete(savedItems)
      .where(and(eq(savedItems.id, body.id), eq(savedItems.ownerEmail, email)))
      .returning();
    if (!item) return Response.json({ error: "没有找到这条收藏" }, { status: 404 });
    return Response.json({ deleted: true, id: item.id });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "删除失败" }, { status: 400 });
  }
}
