# 拾集 Keepsy · 个人知识管理 Agent（Personal Agent）

拾集是一个面向个人的跨平台知识收藏工具。把小红书、X、Threads、Instagram、微信公众号、Medium、Substack、YouTube、普通网页或视频链接交给它，它会尝试读取内容、生成摘要、自动分类，并在适合手机阅读的内容库中展示。

线上版本：<https://shiji-private-inbox.y11iu66666.chatgpt.site>

> 正在迁移至独立 Cloudflare + Supabase 部署，新地址尚未验证上线。访客仅浏览示范内容，登录用户使用私人收藏库。部署步骤和待验证项目见 [DEPLOY-CLOUDFLARE.md](./DEPLOY-CLOUDFLARE.md)。仓库不包含私密 API Key、登录 Cookie 或用户收藏数据。

## 从收集到重访

我最初做拾集，是因为收藏散落在不同平台，想再读时经常记不起标题，甚至想不起保存在哪。现在我希望它还能主动帮我发现旧资料的用处，同时让我决定哪些内容值得继续读。

### 新版内容库

- **今日回顾**每天轮换最多 3 条收藏，兼顾未读和重读，可随时换一批。
- **自动专题与关联阅读**根据标题关键词、摘要中的主题和小类展示关联理由，保留手动分类。当前使用本地规则，不依赖向量服务。
- **问收藏**从当前载入的最近 250 条以内的收藏中检索，每篇最多检查前 32,000 个正文字符。打开编号来源即可回到阅读页。
- **可选 AI 归纳**需要登录并配置服务端 `OPENAI_API_KEY`。用户点击归纳后，服务端校验资料归属，将问题和最多 5 条摘录发送给 OpenAI。引用编号由程序检查，内容仍需对照来源。访客可使用示例库检索，默认无需调用模型。

以上是仓库新版功能。已部署的版本可能不同。运行 `npm ci` 和 `npm run dev` 后，访问本地地址的 `/?portfolio=1&view=library`。运行 `npm test` 构建并执行测试，问答集成测试使用模拟数据。

## 主要功能

- 聊天式收藏：在收件箱中粘贴链接即可开始整理。
- 网页正文提取：保存标题、图片、正文、来源和阅读时间。
- AI 分类：默认支持工作、学习、生活、健康、美妆、学术、心理，也支持用户自定义大类和小类。
- 内容编辑：可修改标题、大类和小类。
- 知识长文模式：生成一句话结论、核心观点、分层大纲和行动清单。
- 视频内容整理：优先读取公开视频字幕；符合条件时尝试语音转文字。
- 站内阅读：无需跳转到原 App 即可查看摘要、知识大纲和已提取正文。
- 阅读管理：标记已读/未读、删除收藏，并按小类显示阅读进度。
- 批量导入：支持粘贴聊天记录或上传 TXT、CSV、JSON，自动提取和去重链接。
- iPhone 分享入口：可通过快捷指令把其他 App 的链接送入拾集。
- 浏览器助手：扫描当前收藏页，适配小红书、X、YouTube、Medium、Substack，并提供通用网页模式。
- 云端同步：新版本使用 Supabase 持久保存收藏、分类和阅读状态，使用登录校验和 RLS 按用户隔离；原 D1 收藏尚未迁移。

## 产品流程

```text
链接 / 聊天记录 / 收藏页
          ↓
  页面读取或字幕提取
          ↓
 AI 摘要、分类与大纲
          ↓
   私人云端内容库
          ↓
 搜索、阅读、编辑、进度管理
```

## 技术栈

- React + TypeScript
- vinext / Vite
- Cloudflare Workers
- Cloudflare D1
- Drizzle ORM
- Sign in with ChatGPT
- OpenAI Responses API
- Chrome Extension Manifest V3

## 目录结构

```text
app/
  api/items/          收藏、更新、删除与内容处理接口
  api/categories/     自定义分类接口
  save/               iPhone 快捷收藏入口
  page.tsx            收件箱、内容库和阅读器
db/
  schema.ts           D1 数据表
drizzle/              数据库迁移
shiji-browser-helper/ 浏览器扩展源码
public/
  shiji-browser-helper.zip
.openai/
  hosting.json        Sites 资源声明
```

## 本地开发

要求 Node.js `>=22.13.0`。

```bash
npm install
copy .env.example .env.local
npm run dev
```

生产构建：

```bash
npm run build
```

## 环境变量

复制 `.env.example` 为 `.env.local`：

```env
OPENAI_API_KEY=
```

不要提交 `.env.local`。线上环境变量需要在站点托管设置中单独配置。

## 数据与隐私

- 收藏数据按当前登录用户的邮箱隔离。
- API Key 仅保存在本地环境文件或托管平台的加密环境变量中。
- 浏览器助手不会上传密码或 Cookie，只读取用户主动打开并扫描的页面。
- 批量导入在执行前会显示链接预览。
- 私人平台限制抓取时，系统只保存能够确认的标题、描述和链接，不绕过登录或付费限制。

## 浏览器助手

1. 下载并解压 `public/shiji-browser-helper.zip`。
2. Chrome 打开 `chrome://extensions`。
3. 开启开发者模式。
4. 选择“加载已解压的扩展程序”。
5. 选择 `shiji-browser-helper` 文件夹。
6. 打开目标收藏页，点击扩展并扫描。
7. 点击“送到拾集预览”，确认后批量导入。

目前针对小红书帖子、X 帖文和 YouTube 视频做了专门链接识别。Medium、Substack 和其他站点使用通用列表提取。网站结构变化时可能需要更新适配规则。

## 当前限制

- iOS 网页无法直接读取完整 iMessage 历史记录；需要分享、导出或后续的 Mac 端助手。
- 小红书等平台没有面向普通用户的稳定私人收藏 API，网页助手依赖当前登录页面。
- YouTube“稍后观看”和观看历史不能通过官方 Data API 完整读取，需使用网页助手。
- 部分视频平台不公开字幕或媒体文件，可能只能保存链接和页面摘要。
- 批量 AI 处理会产生 API 调用费用，建议先小批量测试。

## 路线图

- Google OAuth 与 YouTube 播放列表官方同步
- Mac 端 iMessage 链接连接器
- 更多平台收藏页适配器
- 导入任务队列、暂停与失败重试
- 标签、全文搜索和跨内容关联
- 摘要模板与分类规则个性化

## License

Private project. All rights reserved.
