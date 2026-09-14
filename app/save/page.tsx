"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

export default function QuickSave() {
  const [url, setUrl] = useState("");
  const [state, setState] = useState<"ready" | "saving" | "done" | "error">("ready");
  const [message, setMessage] = useState("确认后，这条链接会进入你的私人资料库。");
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  useEffect(() => { setUrl(new URLSearchParams(window.location.search).get("url") || ""); }, []);
  async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
    const { data } = await getSupabaseBrowserClient().auth.getSession();
    const headers = new Headers(init.headers);
    if (data.session?.access_token) headers.set("Authorization", `Bearer ${data.session.access_token}`);
    return fetch(input, { ...init, headers });
  }
  useEffect(() => { apiFetch("/api/status").then(response => response.json()).then(data => setAuthenticated(Boolean(data.authenticated))).catch(() => setAuthenticated(false)); }, []);
  async function save() {
    if (!url) { setState("error"); setMessage("没有收到可收藏的链接。请返回原 App 再分享一次。"); return; }
    setState("saving"); setMessage("正在阅读、分类并同步到云端…");
    try {
      const response = await apiFetch("/api/items", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "收藏失败");
      setState("done"); setMessage(`${data.duplicate ? "已经收藏过" : "收藏完成"} · ${data.item.category} → ${data.item.subcategory}`);
    } catch (error) { setState("error"); setMessage(error instanceof Error ? error.message : "收藏失败，请稍后再试。"); }
  }
  return <main className="quick-save-page"><section><span className={`save-orb ${state}`}>{state === "done" ? "✓" : state === "saving" ? "…" : "拾"}</span><p className="eyebrow">QUICK SAVE</p><h1>{state === "done" ? "已经收好了。" : "收藏到拾集"}</h1><p>{authenticated === false ? "请先登录，再把链接收进你的私人资料库。" : message}</p>{url && <code>{url}</code>}<div>{state !== "done" && (authenticated === false ? <a className="save-login" href={`/auth?return_to=${encodeURIComponent(`/save?url=${url}`)}`}>登录后收藏</a> : <button onClick={save} disabled={state === "saving" || authenticated === null}>{state === "saving" ? "正在整理…" : "确认收藏"}</button>)}<a href="/">返回拾集</a></div></section></main>;
}
