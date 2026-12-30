import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import test from "node:test";

const developmentPreviewMeta =
  /<meta(?=[^>]*\bname=["']codex-preview["'])(?=[^>]*\bcontent=["']development["'])[^>]*>/i;
const templateRoot = new URL("../", import.meta.url);


async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("renders the Keepsy inbox without the development placeholder", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.doesNotMatch(html, developmentPreviewMeta);
  assert.match(html, /拾集 · 私人知识收件箱/);
  assert.match(html, /内容库/);
  assert.match(html, /收件箱/);
  assert.doesNotMatch(html, /Your site is taking shape|react-loading-skeleton/);
  await assert.rejects(access(new URL("public/_sites-preview", templateRoot)));
});

test("private answers cannot be requested anonymously or cached", async () => {
  const {default: worker} = await import("../dist/server/index.js");
  const response = await worker.fetch(new Request("https://example.com/api/ask", {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({question:"周计划", ids:[1]})
  }), {ASSETS:{fetch:async()=>new Response("Not found",{status:404})}}, {waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await response.json(), {answer:""});
});
