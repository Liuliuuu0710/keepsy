function safeChar(n: number) { return n <= 0x10ffff ? String.fromCodePoint(n) : "�"; }

export function decodeEntities(value = "") {
  let decoded = value;
  for (let pass = 0; pass < 3; pass++) {
    const next = decoded
      .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => safeChar(parseInt(hex, 16)))
      .replace(/&#(\d+);?/g, (_, number: string) => safeChar(parseInt(number, 10)))
      .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
      .replace(/&apos;|&#39;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">");
    if (next === decoded) break;
    decoded = next;
  }
  return decoded.replace(/\s+/g, " ").trim();
}

export function readableItem<T extends {content?:string;title:string;summary:string}>(item: T): T {
  const decodedContent = decodeEntities(item.content || "");
  const codeMarkers = [
    "var __INLINE_SCRIPT__", "localStorage.getItem(", "document.getElementById(",
    "regeneratorRuntime", "WeixinJSBridge", "function _typeof", "Object.defineProperty(",
  ];
  const codeStart = codeMarkers.map(marker => decodedContent.indexOf(marker)).filter(index => index >= 0).sort((a, b) => a - b)[0];
  const content = codeStart == null ? decodedContent : decodedContent.slice(0, codeStart).trim();
  return { ...item, title: decodeEntities(item.title), summary: decodeEntities(item.summary), content };
}
