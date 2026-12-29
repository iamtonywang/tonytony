import Image from "next/image";
import type { ReactNode } from "react";
import { descriptions, charges, imagePattern, type Terms } from "@/lib/catalogFields";

export function complete(t?: Terms | null) {
  return !!t && Object.keys(descriptions).every(k=>k==="source" || (typeof t[k]==="string" && t[k].trim())) &&
    imagePattern.test(String(t.image)) && Object.keys(charges).every(k=>Number.isInteger(t[k]) && Number(t[k])>=0) &&
    !!t.regions && typeof t.regions==="object" && !Array.isArray(t.regions) &&
    Object.entries(t.regions).every(([code,v])=>/^[0-9]{5}$/.test(code)&&Number.isInteger(v)&&v>=0);
}

export default function TermsView({terms,name,children}:{terms:Terms; name:string; children?:ReactNode}) {
  const regions = Object.entries(terms.regions);
  const won=(n:unknown)=>Number(n).toLocaleString("ko-KR")+"원";
  return <section id="product-terms" style={{scrollMarginTop:120,maxWidth:760,margin:"48px auto",padding:24,lineHeight:1.75,overflowWrap:"anywhere"}}>
    <h2>{name}</h2>
    <Image unoptimized width={720} height={720} src={String(terms.image)} alt={name||""}
      style={{width:"100%",height:"auto",marginBlock:24}} />
    {Object.entries(descriptions).filter(([k])=>k!=="source"&&k!=="image").map(([k,v])=>
      <p key={k} style={{whiteSpace:"pre-wrap"}}><strong>{v}</strong> · {String(terms[k])}</p>)}
    <p>기본 배송비 {won(terms.shipping)} {terms.freeAt ? "· 할인 후 "+won(terms.freeAt)+" 이상 기본 배송비 무료":""}</p>
    {regions.length>0 && <details><summary>우편번호별 추가비 (무료배송 시에도 적용)</summary>
      {regions.map(([code,fee])=><p key={code}>{code} · {won(fee)}</p>)}</details>}
    <p>반품비 {won(terms.returnFee)} · 교환비 {won(terms.exchangeFee)}</p>
    {children}
  </section>;
}
