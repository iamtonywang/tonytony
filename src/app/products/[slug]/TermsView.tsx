"use client";
import { Copy, useLanguage } from "@/lib/language";
import Image from "next/image";
import type { ReactNode } from "react";
import { descriptions, descriptionsEn, type Terms } from "@/lib/catalogFields";

export { complete } from "./complete";

export default function TermsView({terms,name,children}:{terms:Terms; name:string; children?:ReactNode}) {
  const ko = useLanguage() === "ko";
  const regions = Object.entries(terms.regions);
  const won=(n:unknown)=>"₩"+Number(n).toLocaleString("ko-KR");
  return <section id="product-terms" style={{scrollMarginTop:120,maxWidth:760,margin:"48px auto",padding:24,lineHeight:1.75,overflowWrap:"anywhere"}}>
    <h2>{name}</h2>
    <Image unoptimized width={720} height={720} src={String(terms.image)} alt={name||""}
      style={{width:"100%",height:"auto",marginBlock:24}} />
    {Object.entries(ko ? descriptions : descriptionsEn).filter(([k])=>k!=="source"&&k!=="image").map(([k,v])=>
      <p key={k} style={{whiteSpace:"pre-wrap"}}><strong>{v}</strong> · {String(terms[k])}</p>)}
    <p><Copy en="Standard shipping" ko="기본 배송비" /> {won(terms.shipping)} {terms.freeAt ? (ko ? "· 할인 후 "+won(terms.freeAt)+" 이상 기본 배송비 무료" : "· Free standard shipping from "+won(terms.freeAt)+" after discounts"):""}</p>
    {regions.length>0 && <details><summary><Copy en="Postcode surcharges (also apply to free shipping)" ko="우편번호별 추가비 (무료배송 시에도 적용)" /></summary>
      {regions.map(([code,fee])=><p key={code}>{code} · {won(fee)}</p>)}</details>}
    <p><Copy en="Return fee" ko="반품비" /> {won(terms.returnFee)} <Copy en="· Exchange fee" ko="· 교환비" /> {won(terms.exchangeFee)}</p>
    {children}
  </section>;
}
