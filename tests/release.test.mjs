import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import worker from "../dist/server/index.js";

const env = { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } };
const ctx = { waitUntil() {}, passThroughOnException() {} };
const request = (path, method = "GET", body) => worker.fetch(new Request(`https://keepsy.example${path}`, {
  method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
}), env, ctx);

test("public release has the right account and no placeholder database", async () => {
  const config = JSON.parse(await readFile(new URL("../dist/server/wrangler.json", import.meta.url), "utf8"));
  assert.equal(config.name, "keepsy");
  assert.equal(config.account_id, "e8b6fd81ec8d6af1b52f59a267e82cd8");
  assert.equal(config.d1_databases.length, 0);
  assert.equal(config.vars.NEXT_PUBLIC_SUPABASE_URL, "https://jubtievcmfmtrzzrjumf.supabase.co");
});

test("visitors can view the demonstration and signup page", async () => {
  for (const path of ["/", "/auth", "/case-study"]) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /Keepsy|拾集/);
  }
});

test("private collection reads and mutations require authentication", async () => {
  for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
    const response = await request("/api/items", method, method === "GET" ? undefined : { id: 1, url: "https://example.com" });
    assert.equal(response.status, 401, method);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
  for (const method of ["POST", "DELETE"]) {
    assert.equal((await request("/api/categories", method, { name: "test" })).status, 401);
  }
});

test("anonymous status does not identify a user", async () => {
  const response = await request("/api/status");
  const status = await response.json();
  assert.equal(status.authenticated, false);
  assert.equal(status.user, null);
});

test("service worker only caches public static shell assets", async () => {
  const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /!SHELL.includes\(url.pathname\)/);
  assert.doesNotMatch(sw, /cache\.put\(request/);
  assert.doesNotMatch(sw, /caches\.match\("\/"\)/);
});
