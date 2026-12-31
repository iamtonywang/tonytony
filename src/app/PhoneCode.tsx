"use client";
import {useEffect,useState} from "react";
import {useLanguage} from "@/lib/language";

export default function PhoneCode({loginId,purpose}:{loginId?:string;purpose?:"reset"|"find"|"change"}) {
  const ko=useLanguage()==="ko";
  const signup=loginId!==undefined;
  const [wait,setWait]=useState(0);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    if(!wait) return;
    const timer=setTimeout(()=>setWait(wait-1),1000);
    return ()=>clearTimeout(timer);
  },[wait]);
  async function send(form:HTMLFormElement) {
    if(busy || wait) return;
    const phone=String(new FormData(form).get("phone")??"").replace(/[ -]/g,"");
    if(!/^010\d{8}$/.test(phone) || (signup && !loginId.trim())) {
      setMessage(ko?"아이디와 휴대전화 번호를 확인해 주세요.":"Check your ID and mobile number.");
      return;
    }
    setBusy(true);
    setMessage("");
    (form.elements.namedItem("otp") as HTMLInputElement).value="";
    try {
      const res=await fetch("/api/auth/phone",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({purpose:purpose??(signup?"signup":"profile"),phone,loginId})});
      if(res.status===429) {
        setWait(60);
        setMessage(ko?"발송 한도에 도달했습니다. 나중에 다시 시도해 주세요.":"Request limit reached. Try again later.");
      } else if(res.ok && (await res.json()).ok) {
        setWait(60);
        setMessage(ko?"3분 안에 인증번호를 입력하고 제출해 주세요.":"Enter the code and submit within 3 minutes.");
      } else throw Error();
    } catch {setMessage(ko?"인증번호를 보내지 못했습니다.":"Could not send a code.");}
    finally {setBusy(false);}
  }
  return <div style={{display:"grid",gap:8,fontSize:14}}>
    {!signup && !purpose && <span>{ko?"전화번호 변경 시 인증이 필요합니다.":"A code is required to change your number."}</span>}
    <button type="button" disabled={busy || wait>0} onClick={e=>void send(e.currentTarget.form!)}>
      {ko?"인증번호 받기":"Send SMS code"}{wait>0 && " ("+wait+"s)"}
    </button>
    <label>{ko?"문자 인증번호":"SMS code"}
      <input name="otp" required={signup || !!purpose} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" />
    </label>
    <span role="status">{message}</span>
  </div>;
}
