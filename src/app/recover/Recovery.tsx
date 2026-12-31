"use client";
import Link from "next/link";
import {useState} from "react";
import {useLanguage} from "@/lib/language";
import PhoneCode from "@/app/PhoneCode";
import css from "./recovery.module.css";

export default function Recovery({change}:{change:boolean}){
 const ko=useLanguage()==="ko";
 const [mode,setMode]=useState<"reset"|"change"|"find">(change?"change":"find");
 const [login,setLogin]=useState("");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const [done,setDone]=useState(false);
 const find=mode==="find";
 const title=change?(ko?"비밀번호 변경":"Change password"):find?(ko?"아이디 찾기":"Find login ID"):(ko?"비밀번호 재설정":"Reset password");
 return <main className={css.box}>
  <h1>{title}</h1>
  <p>{ko?"인증된 휴대전화가 있는 일반회원 전용입니다. 관리자 또는 전화번호가 변경된 회원은 고객지원에 문의해 주세요.":"For customers with a verified mobile number. Administrators or customers who lost access to their number should contact support."}</p>
  {!done && <form key={mode} onSubmit={async e=>{
    e.preventDefault();
    if(busy)return;
    const fields=Object.fromEntries(new FormData(e.currentTarget));
    if(!find && (fields.password!==fields.confirm || String(fields.password).trim().length<10 ||
      new TextEncoder().encode(String(fields.password)).length>72 || (change && fields.current===fields.password))){
      setMessage(ko?"새 비밀번호와 확인 입력을 확인해 주세요. 기존 비밀번호와 다르게 입력하세요.":"Check the new password and confirmation. Choose a different password.");return;
    }
    setBusy(true);setMessage("");
    const retry=ko?"회원정보와 입력 내용을 확인하고 새 인증번호로 다시 시도해 주세요.":"Check your details and request a new code before trying again.";
    const uncertain=ko?"비밀번호 변경 여부를 확인하지 못했습니다. 먼저 새 비밀번호로 로그인해 보세요. 로그인이 되지 않으면 고객지원에 문의해 주세요.":"We couldn’t confirm the change. Try signing in with the new password first. If that fails, contact support.";
    const otp=e.currentTarget.elements.namedItem("otp");
    if(otp instanceof HTMLInputElement)otp.value="";
    try{
      const res=await fetch("/api/auth/recover",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        purpose:mode,loginId:login,phone:fields.phone,otp:fields.otp,current:fields.current,password:fields.password
      })});
      const data=await res.json();
      if(!res.ok || !data.ok) {
        if(!find && (data.changeUnconfirmed || data.ok!==false))throw Error();
        setMessage(retry);
        return;
      }
      setDone(true);
      setMessage(find?(ko?"로그인 아이디 · ":"Login ID · ")+data.login:(ko?"비밀번호가 변경됐습니다. 다시 로그인해 주세요.":"Password updated. Sign in again."));
    }catch{setDone(!find);setMessage(find?retry:uncertain);}
    finally{setBusy(false);}
  }}>
   <fieldset disabled={busy}>
    {mode==="reset" && <label>{ko?"아이디":"Login ID"}<input autoComplete="username" value={login} onChange={e=>setLogin(e.target.value)} required maxLength={100}/></label>}
    {change && <label>{ko?"현재 비밀번호":"Current password"}<input type="password" name="current" autoComplete="current-password" required/></label>}
    <label>{ko?"등록한 휴대전화":"Registered mobile"}<input name="phone" inputMode="tel" autoComplete="tel" required maxLength={13}/></label>
    <PhoneCode purpose={mode} loginId={mode==="reset"?login:undefined}/>
    {!find && <>
      <label>{ko?"새 비밀번호 (10자 이상, 72바이트 이하)":"New password (10+ characters, max 72 bytes)"}<input type="password" name="password" minLength={10} required autoComplete="new-password"/></label>
      <label>{ko?"새 비밀번호 확인":"Confirm password"}<input type="password" name="confirm" required autoComplete="new-password"/></label>
    </>}
    <button type="submit">{title}</button>
   </fieldset>
  </form>}
  <p role="status">{message}</p>
  {!change && <button type="button" disabled={busy} onClick={()=>{setDone(false);setMessage("");setLogin("");setMode(find?"reset":"find");}}>{find?(ko?"비밀번호 재설정":"Reset password"):(ko?"아이디 찾기":"Find login ID")}</button>}
  <p><Link href="/login">{ko?"로그인":"Sign in"}</Link> · <a href="mailto:heytonywang@gmail.com">{ko?"고객지원":"Support"}</a></p>
 </main>;
}
