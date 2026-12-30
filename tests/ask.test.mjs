import assert from "node:assert/strict";
import test from "node:test";

test("Q&A uses owner-scoped excerpts, checks missing IDs and drops unsupported references", async t => {
  const user = {id:"00000000-0000-4000-8000-000000000001",email:"tester@example.org"};
  const row = {id:1,title:"有效的周计划",summary:"提前安排优先级",content:"",subcategory:"计划"};
  const key = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "mock";
  t.after(()=>{if (key) process.env.OPENAI_API_KEY=key; else delete process.env.OPENAI_API_KEY;});
  let calls=0, output="安排优先级[1]";
  t.mock.method(globalThis,"fetch",async (input,init) => {
    const req = new Request(input,init);
    const url = new URL(req.url);
    if (url.pathname === "/auth/v1/user") return Response.json(user);
    if (url.pathname === "/rest/v1/saved_items") {
      assert.equal(url.searchParams.get("user_id"), "eq."+user.id);
      return Response.json([row]);
    }
    assert.equal(url.hostname,"api.openai.com");
    const payload = await req.json();
    assert.equal(payload.store,false);
    assert.deepEqual(JSON.parse(payload.input).sources,[{number:1,excerpt:row.summary}]);
    calls++;
    return Response.json({status:"completed",output:[{content:[{text:output}]}]});
  });
  const {default:worker} = await import("../dist/server/index.js");
  const ask = (ids) => worker.fetch(new Request("https://keepsy.example/api/ask",{
    method:"POST",headers:{Authorization:"Bearer fake", "Content-Type":"application/json"},
    body:JSON.stringify({question:"如何安排周计划",ids})
  }),{ASSETS:{fetch:async()=>new Response("",{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal((await ask([1,1])).status,400);
  assert.equal((await ask([1,2])).status,409);
  assert.equal(calls,0);
  assert.equal((await (await ask([1])).json()).answer,output);
  output="不存在的资料[8]";
  assert.equal((await (await ask([1])).json()).answer,"");
  assert.equal(calls,2);
});
