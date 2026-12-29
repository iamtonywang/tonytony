import { useLanguage } from "@/lib/language";
import { useState } from "react";
import PostcodeLookup from "@/components/PostcodeLookup";
import type { MyPageSummary } from "../types";

export default function DefaultAddress({summary,busy}:{summary:MyPageSummary|null; busy:boolean}) {
  const ko = useLanguage() === "ko";
  const [zipcode,setZip] = useState(summary?.zipcode??"");
  const [address,setAddress] = useState(summary?.address1??"");
  const [detail,setDetail] = useState(summary?.address2??"");
  function change(nextZip:string,nextAddress:string) {
    if (!nextAddress||nextZip!==zipcode||nextAddress!==address) setDetail("");
    setZip(nextZip);
    setAddress(nextAddress);
  }
  return <fieldset disabled={busy}>
    <legend>{ko ? "기본 배송지 (선택)" : "Default shipping address (optional)"}</legend>
    <p>{ko ? "이름과 함께 저장하면 다음 주문서에 표시됩니다. 이미 접수한 주문에는 반영되지 않습니다." : "Save your name and address for future orders. This will not change existing orders."}</p>
    <PostcodeLookup onSelect={change} disabled={busy}/>
    <label>{ko ? "우편번호" : "Postal code"}<input name="zipcode" readOnly value={zipcode} /></label>
    <label>{ko ? "기본 주소" : "Street address"}<input name="address1" readOnly value={address} /></label>
    <label>{ko ? "상세 주소" : "Apartment, suite or unit"}<input name="address2" readOnly={!address} autoComplete="address-line2" maxLength={250}
      value={detail} onChange={e=>setDetail(e.target.value)} /></label>
    {(zipcode||address||detail)&&<button type="button" onClick={()=>change("","")} style={{padding:10}}>{ko ? "배송지 비우기" : "Clear address"}</button>}
  </fieldset>;
}
