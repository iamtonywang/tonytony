import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const code = ts.transpileModule(readFileSync("src/components/sections/Header/Header.tsx","utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

for (const language of ["en", "ko"]) test("owner navigation and language controls in " + language, () => {
  const modules = {
    react: React, "react/jsx-runtime": jsx,
    "next/link": { default: ({href,children}) => React.createElement("a", {href}, children) },
    "next/navigation": { usePathname: () => "/", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() },
    "@/lib/productReturn": { accountLink: path => path },
    "@/lib/language": { useLanguage: () => language },
    "./Header.module.css": { default: {} },
  };
  const exports = {};
  vm.runInNewContext(code, {exports, require: name => modules[name]});
  for (const isLoggedIn of [true, false]) for (const isAdmin of [true, false]) {
    const markup = renderToStaticMarkup(React.createElement(exports.default, {isLoggedIn, isAdmin}));
    assert.equal(markup.includes('href="/admin"'), isLoggedIn && isAdmin);
    if (isLoggedIn && isAdmin) {
      assert.match(markup, /<\/header><a href="\/admin">/);
      assert.equal(markup.match(/href="\/admin"/g)?.length, 1);
    }
    assert.equal(markup.includes(language === "en" ? "Admin dashboard" : "관리자 현황"), isLoggedIn && isAdmin);
    const switches = markup.match(/<button[^>]*lang="(?:ko|en)"[^>]*>/g) ?? [];
    assert.equal(switches.length, 2);
    assert.ok(switches.every(tag => tag.includes('disabled=""')));
    const account = isLoggedIn ? "/mypage" : "/login";
    assert.ok(markup.indexOf('href="/products"') < markup.indexOf('href="/board"'));
    assert.ok(markup.indexOf('href="/board"') < markup.indexOf('href="' + account + '"'));
    assert.ok(markup.includes(language === "en" ? ">Board<" : ">게시판<"));
    assert.ok(markup.includes('lang="' + language + '" aria-pressed="true"'));
  }
});
