"use client";

import { FormEvent, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase-browser";

function returnPath() {
  const raw = new URLSearchParams(window.location.search).get("return_to") || "/";
  try {
    const target = new URL(raw, window.location.origin);
    return target.origin === window.location.origin ? `${target.pathname}${target.search}${target.hash}` : "/";
  } catch { return "/"; }
}

export default function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") !== "signout") return;
    getSupabaseBrowserClient().auth.signOut().finally(() => window.location.replace("/"));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true); setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/` } });
        if (error) throw error;
        if (data.session) window.location.replace(returnPath());
        else setMessage("验证邮件已经发出。请打开邮件完成确认，再回来登录。");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.replace(returnPath());
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "暂时无法完成，请稍后重试。");
    } finally { setLoading(false); }
  }

  return <main className="auth-page"><section className="auth-card">
    <a className="auth-brand" href="/"><span>拾</span><b>Keepsy</b></a>
    <p className="eyebrow">PRIVATE KNOWLEDGE INBOX</p>
    <h1>{mode === "signup" ? "建立你的私人收藏库" : "欢迎回来"}</h1>
    <p className="auth-intro">每位用户拥有完全独立的数据空间。其他人无法查看你的收藏、分类和阅读记录。</p>
    <div className="auth-tabs"><button className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>免费注册</button><button className={mode === "signin" ? "active" : ""} onClick={() => setMode("signin")}>登录</button></div>
    <form onSubmit={submit}><label>邮箱<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" /></label><label>密码<input required minLength={8} type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="至少 8 位" /></label><button disabled={loading}>{loading ? "请稍候…" : mode === "signup" ? "创建账号" : "登录 Keepsy"}</button></form>
    {message && <p className="auth-message">{message}</p>}
    <small>继续即表示你同意仅将账号用于保存自己的知识内容。</small>
  </section></main>;
}
