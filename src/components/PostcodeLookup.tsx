"use client";

import { Copy, useLanguage } from "@/lib/language";
import { useEffect, useRef, useState } from "react";

export function postalPair(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const { zonecode, address } = value as Record<string, unknown>;
  if (typeof zonecode !== "string" || !/^[0-9]{5}$/.test(zonecode) ||
      typeof address !== "string" || !address.trim() || address.length > 250 || /\p{Cc}/u.test(address)) return null;
  return { zipcode: zonecode, address1: address.trim() };
}

const failed = "주소 검색에 실패했습니다. 팝업 허용과 네트워크 연결을 확인한 뒤 다시 시도해 주세요.";
export default function PostcodeLookup({onSelect,disabled=false}: {
  onSelect: (zipcode:string,address:string)=>void; disabled?: boolean;
}) {
  const close = useRef<null|(()=>void)>(null);
  const [waiting,setWaiting] = useState(false);
  const ko = useLanguage() === "ko";
  const [notice,setNotice] = useState("");
  useEffect(()=>()=>close.current?.(),[]);
  useEffect(()=>{
    if (disabled) close.current?.();
  },[disabled]);

  function open() {
    if (close.current) { close.current(); return; }
    try {
      const id = crypto.randomUUID();
      const channel = new BroadcastChannel("postcode-"+id);
      const expire = () => { close.current?.(); setNotice(ko ? failed : "Address search failed. Allow pop-ups and check your connection."); };
      let timer = window.setTimeout(expire, 15000);
      setWaiting(true);
      setNotice(ko ? "검색창에서 기본 주소를 선택하세요." : "Choose your address in the search window.");
      close.current = () => {
        window.clearTimeout(timer);
        channel.onmessage = null;
        channel.postMessage("close");
        channel.close();
        close.current = null;
        setWaiting(false);
        setNotice("");
      };
      channel.onmessage = ({data})=>{
        if (data?.type==="ready") {
          window.clearTimeout(timer);
          timer = window.setTimeout(expire, 300000);
          return;
        }
        close.current?.();
        if (data?.type==="cancel") return;
        const pair = data?.type==="address" && postalPair(data);
        if (!pair) return setNotice(ko ? failed : "Address search failed. Allow pop-ups and check your connection.");
        onSelect(pair.zipcode,pair.address1);
        setNotice(ko ? "검색 결과에서 우편번호와 기본 주소를 함께 입력했습니다." : "Postcode and street address added.");
      };
      window.open("/postcode#"+id,"_blank","noopener,noreferrer,popup,width=480,height=640");
    } catch { close.current?.(); setNotice(ko ? failed : "Address search failed. Allow pop-ups and check your connection."); }
  }
  return <div style={{minWidth:0}}>
    <button type="button" disabled={disabled} onClick={open}
      style={{padding:"10px 12px",color:"inherit",background:"transparent",border:"1px solid currentColor",cursor:"pointer"}}>
      {ko ? (waiting?"검색 취소":"우편번호 찾기") : (waiting?"Cancel search":"Find postcode")}
    </button>
    <small style={{display:"block",marginTop:6,lineHeight:1.5}}><Copy en="Kakao address search · Opens in a new window" ko="카카오 주소 검색 · 새 창" /></small>
    {notice&&<p role="status" style={{fontSize:14,lineHeight:1.5}}>{notice}</p>}
  </div>;
}
