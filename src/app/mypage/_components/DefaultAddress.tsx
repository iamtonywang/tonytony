import { useState } from "react";
import PostcodeLookup from "@/components/PostcodeLookup";
import type { MyPageSummary } from "../types";

export default function DefaultAddress({summary,busy}:{summary:MyPageSummary|null; busy:boolean}) {
  const [zipcode,setZip] = useState(summary?.zipcode??"");
  const [address,setAddress] = useState(summary?.address1??"");
  const [detail,setDetail] = useState(summary?.address2??"");
  function change(nextZip:string,nextAddress:string) {
    if (!nextAddress||nextZip!==zipcode||nextAddress!==address) setDetail("");
    setZip(nextZip);
    setAddress(nextAddress);
  }
  return <fieldset disabled={busy}>
    <legend>기본 배송지 (선택)</legend>
    <p>이름과 함께 저장하면 다음 주문서에 표시됩니다. 이미 접수한 주문에는 반영되지 않습니다.</p>
    <PostcodeLookup onSelect={change} disabled={busy}/>
    <label>우편번호<input name="zipcode" readOnly value={zipcode} /></label>
    <label>기본 주소<input name="address1" readOnly value={address} /></label>
    <label>상세 주소<input name="address2" readOnly={!address} autoComplete="address-line2" maxLength={250}
      value={detail} onChange={e=>setDetail(e.target.value)} /></label>
    {(zipcode||address||detail)&&<button type="button" onClick={()=>change("","")} style={{padding:10}}>배송지 비우기</button>}
  </fieldset>;
}
