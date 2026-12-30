import assert from "node:assert/strict";
import test from "node:test";
import {topics, related, evidence, review, validAnswer} from "../lib/recall.ts";
import {readableItem} from "../lib/reader.ts";

const items = ["AI 绘图与分镜","怎样安排周计划","分镜设计技巧","鸟类观察","AI 助手"].map((title,i)=>({
  id:i+1, title, subcategory:"待整理", summary:["画面设计","优先处理三个目标","摄影机位","林地","拼接素材"][i], read:i===3,
}));
test("topics cross categories without changing bookmarks; links exclude self",()=>{
  const original=structuredClone(items);
  assert.ok(topics(items).some(([name])=>name==="影像创作"));
  assert.deepEqual(related(items,items[0]).map(([item])=>item.id).sort(),[3,5]);
  assert.deepEqual(items,original);
  assert.deepEqual(related(items.slice(0,2),items[0]),[]);
});
test("local evidence handles title matches, body-only queries and no evidence",()=>{
  assert.equal(evidence(items,"怎样安排周计划？")[0].quote,"优先处理三个目标");
  assert.equal(evidence([{...items[1],content:"x".repeat(500)+"旅途见闻"}],"旅途")[0].field,"正文");
  assert.deepEqual(evidence(items,"如何种植草莓"),[]);
  assert.deepEqual(evidence(items,"   "),[]);
  assert.deepEqual(evidence([{...items[0],title:"email"}],"AI"),[]);
});
test("review rotates without duplicates and handles empty libraries",()=>{
  assert.deepEqual(review([],1),[]);
  assert.equal(review(items.slice(0,1),1).length,1);
  assert.notDeepEqual(review(items,10),review(items,11));
  assert.equal(new Set(review(items,2)).size,3);
  assert.ok(review(items,2).some(item=>item.read));
});
test("citations must point to provided passages",()=>{
  assert.ok(validAnswer("结论[1]和[2]",2));
  for(const text of ["没有引用","[0]","[1][3]"])assert.equal(validAnswer(text,2),false);
});
test("reader and answers strip the same script noise",()=>{
  assert.equal(readableItem({...items[0],content:"A &amp; B var __INLINE_SCRIPT__=noise"}).content,"A & B");
});
test("related phrases can cross categories without coupling ambiguous words",()=>{
  const entries=["大脑与情绪","第二大脑","内耗与反刍"].map((title,id)=>({id,title,subcategory:"待整理",summary:""}));
  assert.deepEqual(related(entries,entries[0]).map(([item])=>item.id),[2]);
});
