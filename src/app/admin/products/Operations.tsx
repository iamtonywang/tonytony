"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { checks, descriptions, charges, readTerms, type Terms } from "@/lib/catalogFields";
import styles from "./operations.module.css";
import TermsView, { complete } from "@/app/products/[slug]/TermsView";

type Model = {
  editor: boolean; firstPrice: boolean; name: string; token: string; data: Terms;
  enabled: boolean; qty: number | null; price: number | null; missing: string[];

  log: {id:string; movement:string;staff?:string;reason?:string;reference?:string; before_qty:number|null; after_qty:number; recorded_at:string}[];
};
const errors: Record<string,string> = {
  invalid:"입력값과 재고 수량을 확인하세요. 입고 전에 가격 등록이 필요합니다.",
  conflict:"이미 등록된 코드이거나 상태가 바뀌었습니다. 다시 조회하세요.",
  payment:"결제·환불 연동이 준비되지 않았습니다.", image:"상품 이미지를 확인할 수 없습니다.",
  denied:"상품 관리 또는 가격 담당자 지정이 필요합니다.",
  unknown:"처리 결과를 확인하지 못했습니다. 다시 조회한 뒤 확인하세요."
};
async function call(body: object) {
  const r = await fetch("/api/admin/catalog",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const result = await r.json();
  if (!r.ok) throw Error(errors[result.state] || errors.unknown);
  return result.value as Model;
}
const reason = <label>작업 사유<input required name="memo" maxLength={300} pattern=".*\S.*" /></label>;
const movements:Record<string,string>={in:"수동 입고",out:"수동 출고",order:"주문 차감",x_ship:"교환 재발송 차감",cancel:"취소 복구",restock:"반품 재입고",expiry:"결제 미완료 복구"};
export default function Operations({sku}: {sku:string}) {
  const router = useRouter();
  const [state,setState] = useState<Model>();
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [version,setVersion] = useState(0);
  useEffect(()=>{
    let active=true;
    call({sku,op:"read"}).then(value=>{if(active) setState(value);})
      .catch(e=>{if(active) setMessage(errors.denied===e.message?errors.denied:errors.unknown);});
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
      arg = op==="save"?readTerms(f):op==="price"?{price:f.get("price")}:
        op==="start"?{verified:f.has("verified")}:op==="stop"?{}:{quantity:f.get("quantity")};
    } catch (error) {setMessage((error as Error).message);return;}
    setBusy(true); setMessage("");
    try {
      await call({op,sku,arg,memo:f.get("memo"),expected:state.token??""});
      setMessage("저장했습니다."); refresh();
    } catch (err) { setMessage(Object.values(errors).includes((err as Error).message)?(err as Error).message:errors.unknown); }
    finally {setBusy(false);}
  }
  const regionMap = state?.data?.regions;
  const entries = typeof regionMap==="object"?Object.entries(regionMap):[];
  return <div className={styles.panel}>
    <h2>판매 및 재고 관리</h2>
    <button type="button" disabled={busy} onClick={()=>{setMessage("");refresh();}}>다시 조회</button>
    {!state && !message && <p>조회 중…</p>}
    {state && <fieldset key={state.token||version} disabled={busy}>
        <h3>{state.name}</h3>
        <p>{state.enabled?"판매 설정 켜짐":"판매 중지"} · 재고 {state.qty??"미등록"} · 가격 {state.price===null?"미등록":state.price.toLocaleString()+"원"}</p>
        {state.firstPrice && <form onSubmit={submit}><label>최초 판매가 (원)<input required name="price" inputMode="numeric" pattern="[1-9][0-9]{0,9}" /></label>{reason}<button value="price">최초 가격 등록</button></form>}
        {state.editor && <>
          <section>
            <h3>판매 전 확인</h3>
            <small>제품 정보와 이미지는 사이트 배포본에서 관리합니다. 판매 조건 저장 시 확정된 표시사항이 함께 적용됩니다.</small>
            <details><summary>저장한 고객 표시사항 미리보기</summary>
              {complete(state.data) ? <TermsView terms={state.data} name={state.name} /> : <p>상품 표시사항과 배송·회수 조건을 먼저 저장하세요.</p>}
            </details>
            <p>{state.missing.length?"미충족 항목 · "+state.missing.map(k=>checks[k]||k).join(", "):"필수 항목 입력 완료"}</p>
            <form onSubmit={submit}>
              {!state.enabled && <label><input type="checkbox" required name="verified" /> 실제 상품 표시, 이미지, 가격, 재고 및 배송·회수 자료를 대조했습니다.</label>}
              {reason}
              <button value={state.enabled?"stop":"start"} disabled={!state.enabled&&!!state.missing.length}>{state.enabled?"판매 중지":"판매 시작"}</button>
            </form>
          </section>
          <section>
            <details><summary>배송·교환·반품 설정</summary>
              <p>확인한 항목만 저장하세요. 빈칸으로 저장하면 그 항목이 지워집니다. 판매 중에는 먼저 판매를 중지하세요.</p>
              <form onSubmit={submit}><fieldset disabled={state.enabled}>
                {Object.entries(descriptions).filter(([k])=>["delivery","returns","returnAddress"].includes(k)).map(([k,label])=><label key={k}>{label}
                  <textarea rows={2} name={k} maxLength={1000} defaultValue={String(state.data[k]??"")} />
                </label>)}
                <div className={styles.grid}>{Object.entries(charges).map(([k,label])=><label key={k}>{label} (원)
                  <input name={k} inputMode="numeric" maxLength={10} defaultValue={String(state.data[k]??"")} />
                </label>)}</div>
                <small>무료배송 기준액 0은 기준 미사용입니다. 할인 후 상품 금액이 기준 이상이면 기본비만 면제됩니다.</small>
                <label>지역 추가비 (한 줄에 우편번호 5자리와 금액을 공백으로 구분)
                  <textarea rows={4} name="regions" defaultValue={entries.map(([a,b])=>a+" "+b).join("\n")} /></label>
                <label><input type="checkbox" name="noRegions" defaultChecked={!!regionMap&&!entries.length} /> 지역 추가비 없음</label>
                {reason}<button value="save">배송·반품 조건 저장</button>
              </fieldset></form>
            </details>
          </section>
          <section><h3>재고 입출고</h3><small>주문 수량은 접수 시 자동 차감됩니다. 택배 발송 때 다시 차감하지 마세요.</small>
            <form onSubmit={submit}>
              <label>변동 수량 (개)<input name="quantity" required inputMode="numeric" pattern="[1-9][0-9]{0,9}" /></label>
              {reason}<button value="in">입고</button><button value="out">재고 차감</button>
            </form>
            <h3>최근 재고 변동</h3>
            {state.log.map(l=><p key={l.id}>{new Date(l.recorded_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})} · {movements[l.movement]??"재고 조정"} · {l.before_qty??"미등록"} → {l.after_qty}개<br/>{l.reference} {l.staff && "관리자 #"+l.staff} {l.reason}</p>)}
          </section>
        </>}
    </fieldset>}
    {message && <p role="status">{message}</p>}
  </div>;
}
