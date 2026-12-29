"use client";
import { useLanguage } from "@/lib/language";
import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { checks as checksKo, descriptions as descriptionsKo, charges as chargesKo, checksEn, descriptionsEn, chargesEn, readTerms, type Terms } from "@/lib/catalogFields";
import styles from "./operations.module.css";
import TermsView, { complete } from "@/app/products/[slug]/TermsView";

type Model = {
  editor: boolean; firstPrice: boolean; name: string; token: string; data: Terms;
  enabled: boolean; qty: number | null; price: number | null; missing: string[];

  log: {id:string; movement:string;staff?:string;reason?:string;reference?:string; before_qty:number|null; after_qty:number; recorded_at:string}[];
};
function catalogErrors(ko: boolean) {
  const errors: Record<string,string> = {
    invalid:(ko ? "입력값과 재고 수량을 확인하세요. 입고 전에 가격 등록이 필요합니다." : "Check the values and quantity. Set a price before adding stock."),
    conflict:(ko ? "이미 등록된 코드이거나 상태가 바뀌었습니다. 다시 조회하세요." : "This code already exists or the record changed. Refresh the page."),
    payment:(ko ? "결제·환불 연동이 준비되지 않았습니다." : "Payments and refunds are not ready."), image:(ko ? "상품 이미지를 확인할 수 없습니다." : "Could not verify the product image."),
    denied:(ko ? "상품 관리 또는 가격 담당자 지정이 필요합니다." : "Product or pricing permissions are required."),
    unknown:(ko ? "처리 결과를 확인하지 못했습니다. 다시 조회한 뒤 확인하세요." : "Could not confirm the result. Refresh to verify.")
  };
  return errors;
}
const koreanErrors = catalogErrors(true);
const englishErrors = catalogErrors(false);
async function call(errors: Record<string,string>, body: object) {
  const r = await fetch("/api/admin/catalog",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const result = await r.json();
  if (!r.ok) throw Error(errors[result.state] || errors.unknown);
  return result.value as Model;
}
export default function Operations({sku}: {sku:string}) {
  const ko = useLanguage() === "ko";
  const reason = <label>{ko ? "작업 사유" : "Reason"}<input required name="memo" maxLength={300} pattern=".*\S.*" /></label>;
  const movements:Record<string,string>={in:(ko ? "수동 입고" : "Manual receipt"),out:(ko ? "수동 출고" : "Manual issue"),order:(ko ? "주문 차감" : "Order"),x_ship:(ko ? "교환 재발송 차감" : "Replacement sent"),cancel:(ko ? "취소 복구" : "Canceled order"),restock:(ko ? "반품 재입고" : "Return restocked"),expiry:(ko ? "결제 미완료 복구" : "Unpaid order released")};
  const errors = ko ? koreanErrors : englishErrors;
  const checks = ko ? checksKo : checksEn;
  const descriptions = ko ? descriptionsKo : descriptionsEn;
  const charges = ko ? chargesKo : chargesEn;
  const router = useRouter();
  const [state,setState] = useState<Model>();
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [version,setVersion] = useState(0);
  // Retain the version that the owner was editing across language changes.
  const readCatalog = useEffectEvent((sku: string) => call(errors, {sku, op:"read"}));
  const readFailed = useEffectEvent((message: string) =>
    setMessage(message === koreanErrors.denied || message === englishErrors.denied ? errors.denied : errors.unknown));
  useEffect(()=>{
    let active=true;
    readCatalog(sku).then(value=>{if(active) setState(value);})
      .catch(e=>{if(active) readFailed(e.message);});
    return ()=>{active=false;};
  },[sku,version]);
  function refresh() { setState(undefined); setVersion(v=>v+1); router.refresh(); }
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!state || busy) return;
    const f = new FormData(e.currentTarget);
    const op = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    if (!op) return;
    let arg;
    try {
      arg = op==="save"?readTerms(f, ko ? "ko" : "en"):op==="price"?{price:f.get("price")}:
        op==="start"?{verified:f.has("verified")}:op==="stop"?{}:{quantity:f.get("quantity")};
    } catch (error) {setMessage((error as Error).message);return;}
    setBusy(true); setMessage("");
    try {
      await call(errors, {op,sku,arg,memo:f.get("memo"),expected:state.token??""});
      setMessage((ko ? "저장했습니다." : "Saved.")); refresh();
    } catch (err) { setMessage(Object.values(errors).includes((err as Error).message)?(err as Error).message:errors.unknown); }
    finally {setBusy(false);}
  }
  const regionMap = state?.data?.regions;
  const entries = typeof regionMap==="object"?Object.entries(regionMap):[];
  return <div className={styles.panel}>
    <h2>{ko ? "판매 및 재고 관리" : "Sales and inventory"}</h2>
    <button type="button" disabled={busy} onClick={()=>{setMessage("");refresh();}}>{ko ? "다시 조회" : "Refresh"}</button>
    {!state && !message && <p>{ko ? "조회 중…" : "Loading…"}</p>}
    {state && <fieldset key={state.token||version} disabled={busy}>
        <h3>{state.name}</h3>
        <p>{state.enabled?(ko ? "판매 설정 켜짐" : "Sales enabled"):(ko ? "판매 중지" : "Sales paused")} {ko ? "· 재고" : "· Stock"} {state.qty??(ko ? "미등록" : "Not set")} {ko ? "· 가격" : "· Price"} {state.price===null?(ko ? "미등록" : "Not set"):state.price.toLocaleString()+(ko ? "원" : " KRW")}</p>
        {state.firstPrice && <form onSubmit={submit}><label>{ko ? "최초 판매가 (원)" : "Initial sale price (KRW)"}<input required name="price" inputMode="numeric" pattern="[1-9][0-9]{0,9}" /></label>{reason}<button value="price">{ko ? "최초 가격 등록" : "Set initial price"}</button></form>}
        {state.editor && <>
          <section>
            <h3>{ko ? "판매 전 확인" : "Before selling"}</h3>
            <small>{ko ? "제품 정보와 이미지는 사이트 배포본에서 관리합니다. 판매 조건 저장 시 확정된 표시사항이 함께 적용됩니다." : "Product information and images are managed in the website code. Saving sales terms applies verified label details."}</small>
            <details><summary>{ko ? "저장한 고객 표시사항 미리보기" : "Preview saved customer information"}</summary>
              {complete(state.data) ? <TermsView terms={state.data} name={state.name} /> : <p>{ko ? "상품 표시사항과 배송·회수 조건을 먼저 저장하세요." : "Save the product, shipping and collection details first."}</p>}
            </details>
            <p>{state.missing.length?(ko ? "미충족 항목 ·" : "Missing ·") + " "+state.missing.map(k=>checks[k]||k).join(", "):(ko ? "필수 항목 입력 완료" : "Required fields complete")}</p>
            <form onSubmit={submit}>
              {!state.enabled && <label><input type="checkbox" required name="verified" /> {ko ? "실제 상품 표시, 이미지, 가격, 재고 및 배송·회수 자료를 대조했습니다." : "I checked the actual product label, images, price, stock, shipping and collection details."}</label>}
              {reason}
              <button value={state.enabled?"stop":"start"} disabled={!state.enabled&&!!state.missing.length}>{state.enabled?(ko ? "판매 중지" : "Sales paused"):(ko ? "판매 시작" : "Start selling")}</button>
            </form>
          </section>
          <section>
            <details><summary>{ko ? "배송·교환·반품 설정" : "Shipping, exchanges and returns"}</summary>
              <p>{ko ? "확인한 항목만 저장하세요. 빈칸으로 저장하면 그 항목이 지워집니다. 판매 중에는 먼저 판매를 중지하세요." : "Save only verified details. Blank fields clear stored values. Pause sales before editing."}</p>
              <form onSubmit={submit}><fieldset disabled={state.enabled}>
                {Object.entries(descriptions).filter(([k])=>["delivery","returns","returnAddress"].includes(k)).map(([k,label])=><label key={k}>{label}
                  <textarea rows={2} name={k} maxLength={1000} defaultValue={String(state.data[k]??"")} />
                </label>)}
                <div className={styles.grid}>{Object.entries(charges).map(([k,label])=><label key={k}>{label} {ko ? "(원)" : "(KRW)"}
                  <input name={k} inputMode="numeric" maxLength={10} defaultValue={String(state.data[k]??"")} />
                </label>)}</div>
                <small>{ko ? "무료배송 기준액 0은 기준 미사용입니다. 할인 후 상품 금액이 기준 이상이면 기본비만 면제됩니다." : "Zero disables the free shipping threshold. Only the standard fee is waived when the discounted subtotal reaches the threshold."}</small>
                <label>{ko ? "지역 추가비 (한 줄에 우편번호 5자리와 금액을 공백으로 구분)" : "Regional charges (one five-digit postal code and fee per line, separated by a space)"}
                  <textarea rows={4} name="regions" defaultValue={entries.map(([a,b])=>a+" "+b).join("\n")} /></label>
                <label><input type="checkbox" name="noRegions" defaultChecked={!!regionMap&&!entries.length} /> {ko ? "지역 추가비 없음" : "No regional charges"}</label>
                {reason}<button value="save">{ko ? "배송·반품 조건 저장" : "Save shipping and return terms"}</button>
              </fieldset></form>
            </details>
          </section>
          <section><h3>{ko ? "재고 입출고" : "Stock adjustments"}</h3><small>{ko ? "주문 수량은 접수 시 자동 차감됩니다. 택배 발송 때 다시 차감하지 마세요." : "Stock decreases automatically when an order is placed. Do not deduct it again when shipping."}</small>
            <form onSubmit={submit}>
              <label>{ko ? "변동 수량 (개)" : "Units"}<input name="quantity" required inputMode="numeric" pattern="[1-9][0-9]{0,9}" /></label>
              {reason}<button value="in">{ko ? "입고" : "Add stock"}</button><button value="out">{ko ? "재고 차감" : "Deduct stock"}</button>
            </form>
            <h3>{ko ? "최근 재고 변동" : "Recent stock changes"}</h3>
            {state.log.map(l=><p key={l.id}>{new Date(l.recorded_at).toLocaleString(ko ? "ko-KR" : "en-US",{timeZone:"Asia/Seoul"})} · {movements[l.movement]??(ko ? "재고 조정" : "Stock adjustment")} · {l.before_qty??(ko ? "미등록" : "Not set")} → {l.after_qty}{ko ? "개" : ""}<br/>{l.reference} {l.staff && (ko ? "관리자 #" : "Admin #")+l.staff} {l.reason}</p>)}
          </section>
        </>}
    </fieldset>}
    {message && <p role="status">{message}</p>}
  </div>;
}
