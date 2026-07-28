const scanButton = document.querySelector("#scan");
const sendButton = document.querySelector("#send");
const status = document.querySelector("#status");
const result = document.querySelector("#result");
const preview = document.querySelector("#preview");
const count = document.querySelector("#count");
let collected = [];
let sourceName = "网页";

function platformFor(host) {
  if (host.includes("xiaohongshu")) return "小红书";
  if (host === "x.com" || host.endsWith(".x.com") || host.includes("twitter")) return "X";
  if (host.includes("youtube")) return "YouTube";
  if (host.includes("medium")) return "Medium";
  if (host.includes("substack")) return "Substack";
  return host;
}

async function activeTab() {
  return (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
}

activeTab().then(tab => {
  try {
    sourceName = platformFor(new URL(tab.url).hostname);
    document.querySelector("#site").textContent = `${sourceName} · 当前页面`;
  } catch {}
});

scanButton.addEventListener("click", async () => {
  const tab = await activeTab();
  if (!tab?.id || !/^https?:/.test(tab.url || "")) return;
  scanButton.disabled = true;
  status.textContent = "正在滚动并识别收藏内容，请保持此页面打开…";
  const scrollCount = Number(document.querySelector("#scrolls").value);
  try {
    const [{ result: links }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async count => {
        const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
        const seenHeights = new Set();
        for (let i = 0; i < count; i++) {
          window.scrollBy({ top: Math.max(window.innerHeight * .86, 650), behavior: "smooth" });
          await sleep(750);
          seenHeights.add(document.documentElement.scrollHeight);
          if (seenHeights.size > 2 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 30) break;
        }
        const host = location.hostname;
        const patterns = host.includes("xiaohongshu")
          ? [/\/explore\//, /\/discovery\/item\//]
          : host === "x.com" || host.includes("twitter")
            ? [/\/status\/\d+/]
            : host.includes("youtube")
              ? [/\/watch\?/, /\/shorts\//]
              : [];
        const links = [...document.querySelectorAll("a[href]")].map(anchor => {
          try {
            const url = new URL(anchor.href, location.href);
            url.hash = "";
            return url.href;
          } catch { return ""; }
        }).filter(Boolean).filter(url => {
          const parsed = new URL(url);
          if (!["http:", "https:"].includes(parsed.protocol)) return false;
          if (patterns.length) return patterns.some(pattern => pattern.test(parsed.pathname + parsed.search));
          return parsed.hostname !== location.hostname || parsed.pathname !== location.pathname;
        });
        return [...new Set(links)].slice(0, 500);
      },
      args: [scrollCount]
    });
    collected = links || [];
    count.textContent = String(collected.length);
    preview.value = collected.slice(0, 30).join("\n");
    result.hidden = false;
    status.textContent = collected.length ? "扫描完成。请检查数量后送到拾集。" : "没有找到可导入链接，请确认当前是收藏列表页面。";
  } catch (error) {
    status.textContent = `无法读取此页面：${error.message || "请刷新后重试"}`;
  } finally {
    scanButton.disabled = false;
  }
});

sendButton.addEventListener("click", async () => {
  if (!collected.length) return;
  sendButton.disabled = true;
  await chrome.storage.local.set({
    shijiImport: { text: collected.join("\n"), source: sourceName, createdAt: Date.now() }
  });
  await chrome.tabs.create({ url: "https://shiji-private-inbox.y11iu66666.chatgpt.site/#browser-import" });
  window.close();
});
