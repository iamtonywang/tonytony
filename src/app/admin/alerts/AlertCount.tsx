"use client";
import {useEffect,useState} from "react";
import {action,changed} from "./client";
export default function AlertCount(){
  const [count,setCount]=useState(0);
  useEffect(()=>{
    let active=true,revision=0;
    const update=(e:Event)=>{revision++;setCount((e as CustomEvent<number>).detail);};
    const refresh=async()=>{
      if(document.hidden||location.pathname==="/admin/alerts")return;
      const current=++revision;
      try{
        const data=await action<{unread:number}>("count");
        if(active&&current===revision)setCount(data.unread);
      }catch{ /* Never block navigation when the count is unavailable. */ }
    };
    const initial=setTimeout(refresh,1800);
    const timer=setInterval(refresh,60000);
    window.addEventListener(changed,update);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{active=false;clearTimeout(initial);clearInterval(timer);
      window.removeEventListener(changed,update);document.removeEventListener("visibilitychange",refresh);};
  },[]);
  return count>0?<strong aria-live="polite"> ({count})</strong>:null;
}
