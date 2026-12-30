import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
function load(path, mocks = {}) {
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    fileName: path, compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, id => mocks[id] ?? require(id));
  return exports;
}
const redirects = load("src/lib/productReturn.ts");
test("the header and board share only the exact inquiry return path", () => {
  for (const query of ["", "tab=review", "tab=inquiry&tab=inquiry", "tab=inquiry&redirect=/admin"]) {
    assert.equal(redirects.boardPath(query), "/board");
  }
  for (const path of ["/login", "/signup"]) {
    assert.equal(redirects.accountLink(path, redirects.boardPath("tab=inquiry")), path + "?returnTo=%2Fboard%3Ftab%3Dinquiry");
  }
});
test("board sign-in allows only exact board and private inbox paths", () => {
  for (const path of ["/board", "/board?tab=inquiry"]) {
    assert.equal(redirects.accountLink("/login", path), "/login?returnTo=" + encodeURIComponent(path));
  }
  for (const path of ["/board?tab=inquiry&to=/admin", "/board?returnTo=/profile", "/board/..", "/board#unsafe", "//board"]) {
    assert.equal(redirects.productReturn(path), "/");
  }
});

test("English and Korean board notices explain buyer eligibility before loading any posts", () => {
  const language = load("src/lib/language.tsx");
  const Board = load("src/app/board/Board.tsx", {
    "next/navigation": { useSearchParams: () => null },
    "@/lib/language": language, "@/lib/productReturn": redirects, "./board.module.css": { default: {} },
  }).default;
  const render = (lang, initial) => renderToStaticMarkup(createElement(language.LanguageContext.Provider,
    { value:lang }, createElement(Board, { initial })));
  const preview = renderToStaticMarkup(createElement(Board, { initial:"review", readOnlyPreview:true }));
  assert.match(preview, /Read-only preview/);
  assert.match(preview, /disabled=""[^>]*>Write a review/);
  assert.doesNotMatch(preview, /<form|<textarea|href=/);
  const en = render("en", "review");
  const ko = render("ko", "inquiry");
  assert.match(en, /Only customers who purchased/);
  assert.match(en, /My inquiries/);
  assert.doesNotMatch(en, /[가-힣]/);
  assert.match(ko, /구매한 회원만 후기를 작성/);
  assert.match(ko, /내 문의/);
});
