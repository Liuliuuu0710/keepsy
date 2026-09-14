import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

test("message scroll effect never returns a non-function cleanup", () => {
  const source = ts.createSourceFile("page.tsx", readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect;
  function visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect" && node.arguments[1]?.getText(source) === "[messages]") effect = node.arguments[0].getText(source);
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(effect, "message scrolling effect must exist");
  for (const result of [undefined, Promise.resolve(), true]) {
    let calls = 0;
    const run = Function("endRef", `return (${effect})`)({ current: { scrollIntoView() { calls++; return result; } } });
    assert.equal(run(), undefined);
    assert.equal(run(), undefined, "message update must remain safe");
    assert.equal(calls, 2);
  }
  assert.equal(Function("endRef", `return (${effect})`)({current: null})(), undefined);
});
