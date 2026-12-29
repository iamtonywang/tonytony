import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("all eight product pages retain purchase guards and remove filler",()=>{
  for(const id of ["00","11","22","44","55","77","88","99"]){
    const code=readFileSync(`src/app/products/[slug]/views/nigajun-${id}/Nigajun${id}View.tsx`,"utf8");
    assert.doesNotMatch(code,/released soon|제품 핵심 설명|Closing Brand Message|필수 냉장|아침·저녁|추가 정보가/);
    assert.match(code,/product\?\.canBuy/);
    assert.match(code,id==="44"?/50ML/:/제품 문의/);
  }
});
test("only commercial settings are editable",()=>{
  const ui=readFileSync("src/app/admin/products/Operations.tsx","utf8");
  assert.doesNotMatch(ui,/비공개 등록|name="image"|name="maker"|JSON 다운로드/);
  const route=readFileSync("src/app/api/admin/catalog/route.ts","utf8");
  assert.doesNotMatch(route,/"create"/);
  assert.match(route,/matchesLabel/);
});
