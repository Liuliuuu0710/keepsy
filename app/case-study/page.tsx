"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "./page.module.css";

const workflow = [
  { id: "01", name: "收集", en: "Capture", icon: "↗", title: "把保存动作压缩成一次分享", body: "用户从小红书、公众号、YouTube、Threads、Instagram 或任意网页分享链接。系统统一接收 URL，不要求用户先决定分类。", output: "标准化 URL + 用户上下文", note: "入口支持聊天框、iPhone 快捷指令、浏览器扩展与批量导入。" },
  { id: "02", name: "提取", en: "Extract", icon: "⌁", title: "针对内容类型选择提取策略", body: "网页进入正文清洗；微信公众号使用正文容器定向提取；YouTube 优先读取字幕；公开媒体文件进入语音转写。平台阻断时仍保留可用书签。", output: "标题 + 正文/字幕 + 封面 + 来源", note: "脚本、菜单、分享提示、推荐阅读与重复标题会在进入模型前被剔除。" },
  { id: "03", name: "理解", en: "Understand", icon: "✦", title: "让 AI 输出可验证的结构", body: "短内容生成 2–3 句摘要；知识长文切换为分层大纲。模型只能从用户现有大类中选择，并生成具体小类，避免类别持续失控。", output: "摘要 + 大类 + 小类 +阅读时长", note: "严格 JSON Schema 限定字段；失败时回退到本地规则，不阻断收藏。" },
  { id: "04", name: "存储", en: "Store", icon: "▦", title: "以用户身份作为数据边界", body: "收藏、类别与已读状态写入云端数据库，所有查询都带 owner 标识。匿名访问不接触数据库，只显示本地示范数据。", output: "独立私人资料库", note: "URL 唯一索引用于去重；自定义类别会进入后续 AI 分类候选集合。" },
  { id: "05", name: "再发现", en: "Recall", icon: "⌕", title: "把收藏变成可消费的信息", body: "用户可按大类、小类、关键词和阅读状态浏览。卡片先提供判断价值所需的信息，详情页再展开结构化摘要与原文。", output: "搜索、预览、阅读与复盘", note: "小类进度条让“存了但没看”的积压可见，支持已读/未读双向切换。" },
];

const layers = {
  product: {
    label: "产品体验层",
    intro: "同一套知识库，覆盖从捕获到回看的完整闭环。",
    nodes: [
      ["输入入口", "聊天收藏 · 快捷指令 · 浏览器扩展 · 批量导入"],
      ["内容理解", "正文提取 · 视频转写 · AI 摘要 · 智能分类"],
      ["知识消费", "卡片预览 · 分类浏览 · 阅读进度 · 原文回溯"],
    ],
  },
  system: {
    label: "系统服务层",
    intro: "前端保持轻量，把可信边界与内容处理放在服务端。",
    nodes: [
      ["Client", "React / Vinext · 响应式 Web · Chrome Extension"],
      ["API", "身份校验 · URL 安全检查 · 提取编排 · CRUD"],
      ["Intelligence", "OpenAI Responses · JSON Schema · Transcription"],
      ["Data", "Cloudflare D1 · 用户隔离 · 唯一索引 · 迁移"],
    ],
  },
  trust: {
    label: "信任与降级层",
    intro: "每个外部依赖都必须有失败路径，收藏动作不能因 AI 或平台限制而丢失。",
    nodes: [
      ["身份", "匿名只读演示 → 登录后按用户隔离"],
      ["提取", "平台专用提取 → 通用正文清洗 → 最小书签"],
      ["理解", "AI 结构化输出 → 关键词规则 → 待整理"],
      ["恢复", "重新提取 · 手动改标题/分类 · 原始页面回溯"],
    ],
  },
};

const decisions = [
  { title: "先收藏，后整理", problem: "要求用户在保存前选择分类，会增加中断感并降低捕获率。", choice: "入口只接收链接；分类在后台完成，用户可在结果页纠正。", tradeoff: "需要提供可编辑分类与稳定的 AI 约束。" },
  { title: "长短内容双轨摘要", problem: "统一摘要格式对短帖太重、对知识长文又过浅。", choice: "根据正文长度切换自然摘要或层级大纲，并使用不同字数预算。", tradeoff: "提示词与渲染器需要共同维护格式协议。" },
  { title: "可恢复优先于全自动", problem: "社交平台经常限制爬取，视频也可能没有公开字幕。", choice: "提取失败仍保存链接与可确认元数据，并暴露重新提取和原文入口。", tradeoff: "部分收藏首次进入时信息密度较低，但不会丢失。" },
  { title: "删除类别不删除内容", problem: "类别属于组织结构，内容才是用户资产。两者级联删除风险过高。", choice: "删除大类时迁移其内容到保留类别，并从未来 AI 候选集合中排除。", tradeoff: "需要显式确认、回退类别和排除表。" },
];

const edgeCases = [
  ["重复链接", "owner + URL 唯一索引", "返回已有收藏，不重复计费或制造副本"],
  ["页面包含大量脚本", "代码标记检测 + 容器清洗", "截断污染内容，并允许重新提取"],
  ["平台阻止抓取", "最小可用书签策略", "保留 URL、来源和标题，提供原文入口"],
  ["AI 不可用", "本地关键词分类", "收藏继续完成，标记为未经过 AI"],
  ["删除仍有内容的类别", "先迁移再隐藏", "内容不丢失，AI 不再选择已删类别"],
  ["匿名访客", "API 服务端拒绝写入", "仅显示本地示范数据，不消耗 AI 额度"],
];

const prototypeUrls = [
  "/?portfolio=1&view=inbox",
  "/?portfolio=1&view=library&item=4",
  "/?portfolio=1&view=library&item=4",
  "/?portfolio=1&view=library",
  "/?portfolio=1&view=library",
];

const prototypeHints = [
  "在收件箱中查看链接捕获入口",
  "打开真实详情页，观察正文与来源结构",
  "查看 AI 结构化摘要与可编辑分类",
  "浏览云端内容库、分类与阅读状态",
  "搜索、筛选并打开任意示范收藏",
];

export default function CaseStudy() {
  const [activeFlow, setActiveFlow] = useState(0);
  const [layer, setLayer] = useState<keyof typeof layers>("product");
  const [privacy, setPrivacy] = useState<"guest" | "member">("guest");
  const [decision, setDecision] = useState(0);
  const active = workflow[activeFlow];
  const activeLayer = layers[layer];

  return (
    <main className={styles.page}>
      <header className={styles.nav}>
        <a className={styles.logo} href="#top"><span>K</span><b>Keepsy</b></a>
        <nav aria-label="案例页导航">
          <a href="#problem">问题</a><a href="#workflow">工作流</a><a href="#architecture">架构</a><a href="#decisions">决策</a>
        </nav>
        <Link className={styles.productLink} href="/">体验产品 <span>↗</span></Link>
      </header>

      <section className={styles.hero} id="top">
        <div className={styles.heroMeta}><span>PRODUCT DESIGN · AI SYSTEM · 2026</span><span>0 → 1 独立项目</span></div>
        <div className={styles.heroGrid}>
          <div>
            <p className={styles.kicker}>CASE STUDY 01</p>
            <h1>让散落的收藏，<br />重新成为<span>可用的知识。</span></h1>
            <p className={styles.lead}>Keepsy 是一个 AI 私人知识收件箱。它把跨平台链接自动转化为干净正文、结构化摘要与可检索分类，并在需要时把内容准确找回来。</p>
            <div className={styles.heroActions}><a href="#workflow">查看系统如何运行</a><a href="https://github.com/Liuliuuu0710/keepsy" target="_blank" rel="noreferrer">GitHub ↗</a></div>
          </div>
          <div className={styles.heroSystem} aria-label="Keepsy 核心闭环">
            <div className={styles.orbit}><span>CAPTURE</span><span>UNDERSTAND</span><span>RECALL</span></div>
            <div className={styles.core}><small>AI KNOWLEDGE INBOX</small><strong>拾</strong><p>Save once.<br />Find when it matters.</p></div>
            <div className={styles.floatCardA}><b>6+</b><span>内容来源</span></div>
            <div className={styles.floatCardB}><b>5</b><span>处理阶段</span></div>
          </div>
        </div>
        <div className={styles.scopeBar}>
          <div><small>我的角色</small><b>产品设计 · 交互设计 · 全栈开发</b></div>
          <div><small>核心技术</small><b>React · TypeScript · D1 · OpenAI</b></div>
          <div><small>交付形态</small><b>响应式 Web · 浏览器扩展 · 快捷指令</b></div>
        </div>
      </section>

      <section className={styles.problem} id="problem">
        <div className={styles.sectionIndex}>01 / PROBLEM</div>
        <div className={styles.problemGrid}>
          <div><p className={styles.eyebrow}>THE REAL PROBLEM</p><h2>收藏并不等于拥有。<br />真正缺失的是<span>再发现路径。</span></h2></div>
          <div className={styles.problemCopy}><p>有价值的信息散落在小红书、公众号、YouTube、Threads、Instagram 与网页中。用户用“收藏”解决当下的焦虑，却把理解、整理与回看推迟到了一个很少到来的以后。</p><blockquote>产品机会不是再做一个收藏夹，而是消除“从看到内容，到未来真正使用它”之间的摩擦。</blockquote></div>
        </div>
        <div className={styles.frictionMap}>
          {[['看见','内容出现于不同平台'],['保存','收藏入口与格式割裂'],['遗忘','缺少统一语义与提醒'],['需要','只记得模糊念头'],['放弃','找不到原来的内容']].map((x,i)=><div key={x[0]}><span>0{i+1}</span><b>{x[0]}</b><p>{x[1]}</p>{i<4&&<i>→</i>}</div>)}
        </div>
        <div className={styles.principles}>
          <article><span>01</span><h3>零整理负担</h3><p>保存时不要求命名、打标签或选择目录。</p></article>
          <article><span>02</span><h3>内容先于链接</h3><p>预览必须呈现“它讲了什么”，而非只展示来源。</p></article>
          <article><span>03</span><h3>自动但可纠正</h3><p>AI 做第一遍整理，用户保留最终控制权。</p></article>
          <article><span>04</span><h3>失败也不丢失</h3><p>提取或模型失败时，收藏动作仍然完成。</p></article>
        </div>
      </section>

      <section className={styles.workflowSection} id="workflow">
        <div className={styles.sectionHead}><div><p className={styles.eyebrow}>END-TO-END WORKFLOW</p><h2>一次分享背后的五阶段管线</h2></div><p>点击阶段查看输入、处理策略与系统输出。每一步都设计了明确的降级路径。</p></div>
        <div className={styles.flowTabs} role="tablist" aria-label="内容处理工作流">
          {workflow.map((step,i)=><button key={step.id} className={activeFlow===i?styles.activeFlow:""} onClick={()=>setActiveFlow(i)} role="tab" aria-selected={activeFlow===i}><span>{step.id}</span><b>{step.icon} {step.name}</b><small>{step.en}</small></button>)}
        </div>
        <div className={styles.flowDetail}>
          <div className={styles.flowVisual}>
            <div className={styles.prototypeMeta}><span><i /> LIVE PRODUCT PROTOTYPE</span><b>{active.id} / {active.en}</b></div>
            <div className={styles.phoneStage}>
              <div className={styles.phoneShadow} />
              <div className={styles.phoneShell}>
                <div className={styles.phoneTop}><span>9:41</span><i /><b>● ◒</b></div>
                <iframe key={prototypeUrls[activeFlow]} className={styles.phoneIframe} src={prototypeUrls[activeFlow]} title={`Keepsy 手机端真实原型：${active.name}`} />
                <div className={styles.homeIndicator} />
              </div>
              <div className={styles.prototypeCallout}><span>{active.icon}</span><div><small>当前观察重点</small><b>{prototypeHints[activeFlow]}</b></div></div>
            </div>
            <div className={styles.prototypeFooter}><span>样机内可直接点击和滚动</span><a href={prototypeUrls[activeFlow]} target="_blank" rel="noreferrer">全屏打开真实页面 ↗</a></div>
          </div>
          <div className={styles.flowText}><span>{active.id} — {active.en.toUpperCase()}</span><h3>{active.title}</h3><p>{active.body}</p><dl><div><dt>INPUT</dt><dd>{activeFlow===0?'跨平台 URL':workflow[activeFlow-1].output}</dd></div><div><dt>OUTPUT</dt><dd>{active.output}</dd></div></dl></div>
        </div>
      </section>

      <section className={styles.architecture} id="architecture">
        <div className={styles.sectionHead}><div><p className={styles.eyebrow}>SYSTEM ARCHITECTURE</p><h2>从体验闭环到可信系统</h2></div><p>通过三个视角理解同一个系统：用户看见什么、服务如何协作、失败时如何保持可用。</p></div>
        <div className={styles.layerSwitch}>{(Object.keys(layers) as (keyof typeof layers)[]).map(key=><button className={layer===key?styles.activeLayer:""} onClick={()=>setLayer(key)} key={key}>{layers[key].label}</button>)}</div>
        <div className={styles.layerCanvas}>
          <div className={styles.layerIntro}><span>ACTIVE VIEW</span><h3>{activeLayer.label}</h3><p>{activeLayer.intro}</p></div>
          <div className={styles.layerNodes}>{activeLayer.nodes.map((node,i)=><article key={node[0]}><span>0{i+1}</span><h4>{node[0]}</h4><p>{node[1]}</p>{i<activeLayer.nodes.length-1&&<i>↓</i>}</article>)}</div>
        </div>
      </section>

      <section className={styles.aiSection}>
        <div className={styles.sectionIndex}>04 / AI LOGIC</div>
        <div className={styles.aiGrid}>
          <div><p className={styles.eyebrow}>STRUCTURED INTELLIGENCE</p><h2>AI 不是黑盒，<br />而是一段<span>受约束的编辑流程。</span></h2><p>系统先清洗，再判断内容长度，最后要求模型以严格结构返回。类别不是无限生成，而是从用户当前可用的大类集合中选择。</p></div>
          <div className={styles.logicStack}>
            <div><span>IF</span><b>正文 ≥ 1,200 字</b><p>生成一句话结论、核心观点、分层大纲与行动清单</p></div>
            <div><span>ELSE</span><b>短内容 / 社交贴文</b><p>生成 70–130 字自然摘要，优先保留事实、方法与参与条件</p></div>
            <div><span>FAIL</span><b>模型或提取不可用</b><p>回退关键词分类与最小书签，用户稍后可重新提取</p></div>
          </div>
        </div>
        <div className={styles.promptContract}>
          <div><small>MODEL INPUT</small><code>title + domain + description + clean_content</code></div><span>→</span><div><small>CONSTRAINT</small><code>category ∈ user_categories</code></div><span>→</span><div><small>STRICT OUTPUT</small><code>{`{ category, subcategory, summary }`}</code></div>
        </div>
      </section>

      <section className={styles.privacySection}>
        <div className={styles.sectionHead}><div><p className={styles.eyebrow}>PRIVACY BY MODE</p><h2>公开产品，私人数据</h2></div><p>切换访客与登录状态，查看前端体验和服务端权限如何同时变化。</p></div>
        <div className={styles.privacyToggle}><button className={privacy==='guest'?styles.activePrivacy:""} onClick={()=>setPrivacy('guest')}>未登录访客</button><button className={privacy==='member'?styles.activePrivacy:""} onClick={()=>setPrivacy('member')}>已登录用户</button></div>
        <div className={`${styles.privacyCard} ${privacy==='member'?styles.memberCard:""}`}>
          <div className={styles.identityOrb}>{privacy==='guest'?'◎':'Y'}</div>
          <div><span>{privacy==='guest'?'PUBLIC DEMO':'PRIVATE WORKSPACE'}</span><h3>{privacy==='guest'?'只读演示，不接触数据库':'按身份加载独立收藏库'}</h3><p>{privacy==='guest'?'可以浏览六条本地示范内容与完整产品流程；收藏、编辑、删除和批量导入均由服务端拒绝。':'登录邮箱成为每次数据库查询的 owner 条件；不同用户无法读取或修改彼此的数据。'}</p></div>
          <ul>{(privacy==='guest'?['查看示范卡片','体验搜索与分类浏览','跳转登录','禁止写入与 AI 消耗']:['保存与批量导入','AI 摘要及视频转写','自定义分类','编辑、已读与删除']).map(x=><li key={x}>✓ {x}</li>)}</ul>
        </div>
      </section>

      <section className={styles.decisionsSection} id="decisions">
        <div className={styles.sectionHead}><div><p className={styles.eyebrow}>PRODUCT DECISIONS</p><h2>四个影响系统形态的取舍</h2></div><p>设计深度不仅来自功能数量，更来自对风险、边界与不可逆行为的处理。</p></div>
        <div className={styles.decisionGrid}>
          <div>{decisions.map((item,i)=><button key={item.title} onClick={()=>setDecision(i)} className={decision===i?styles.activeDecision:""}><span>0{i+1}</span>{item.title}<b>↗</b></button>)}</div>
          <article><small>DESIGN DECISION 0{decision+1}</small><h3>{decisions[decision].title}</h3><dl><div><dt>问题</dt><dd>{decisions[decision].problem}</dd></div><div><dt>选择</dt><dd>{decisions[decision].choice}</dd></div><div><dt>代价</dt><dd>{decisions[decision].tradeoff}</dd></div></dl></article>
        </div>
      </section>

      <section className={styles.edgeSection}>
        <div className={styles.sectionHead}><div><p className={styles.eyebrow}>EDGE CASE MATRIX</p><h2>把异常路径当作主流程设计</h2></div><p>真实内容平台不可控，因此系统质量取决于失败时仍能提供多少价值。</p></div>
        <div className={styles.edgeTable}><header><span>场景</span><span>系统策略</span><span>用户结果</span></header>{edgeCases.map(row=><div key={row[0]}><b>{row[0]}</b><span>{row[1]}</span><span>{row[2]}</span></div>)}</div>
      </section>

      <section className={styles.outcome}>
        <div><p className={styles.eyebrow}>SHIPPED OUTCOME</p><h2>从一个收藏入口，演进为完整的个人知识基础设施。</h2></div>
        <div className={styles.outcomeStats}><div><b>6+</b><span>平台与网页来源</span></div><div><b>4</b><span>内容捕获入口</span></div><div><b>3</b><span>内容理解降级层</span></div><div><b>1:1</b><span>用户与私人资料库</span></div></div>
        <div className={styles.roadmap}><span>NEXT</span><p>语义搜索与向量召回</p><p>跨收藏知识连接</p><p>可配置 AI 额度</p><p>原生分享扩展</p></div>
      </section>

      <footer className={styles.footer}>
        <div><p>KEEPSY · CASE STUDY</p><h2>Save now.<br />Find it when it matters.</h2></div>
        <div><Link href="/">打开 Keepsy 产品演示 ↗</Link><a href="https://github.com/Liuliuuu0710/keepsy" target="_blank" rel="noreferrer">查看 GitHub ↗</a><a href="#top">返回顶部 ↑</a></div>
      </footer>
    </main>
  );
}
