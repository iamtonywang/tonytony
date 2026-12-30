"use client";
import { useEffect, useRef } from "react";

// Temporary owner-only stopwatch. No storage, requests, identifiers or page contents.
export default function Timing() {
  const box = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    const panel = box.current, output = result.current;
    if (location.hash !== "#timing28" || !panel || !output) return;
    panel.hidden = false;
    let frame = 0;
    let seq = 0;
    function measure(path: string, start: number) {
      cancelAnimationFrame(frame);
      const id = ++seq;
      const name = path.split("/").pop();
      if (!name || !output) return;
      output.value = "T28 pending " + name;
      const tick = () => {
        if (performance.now() - start > 15000) {
          if (output) output.value = "T28 timeout " + name;
          return;
        }
        if (location.pathname === path && document.querySelector('[data-ready28="' + name + '"]')?.getClientRects().length) {
          frame = requestAnimationFrame(() => {
            if (id === seq && output) output.value = ["T28",innerWidth,name,Math.round(performance.now()-start),"ms"].join(" ");
          });
        } else frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    function clicked(e: MouseEvent) {
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      if (!link || link.origin !== location.origin || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (/^\/admin(?:\/(products|orders|refunds|users|cash|boards|fulfillment))?$/.test(link.pathname))
        measure(link.pathname, e.timeStamp);
    }
    document.addEventListener("click",clicked,true);
    measure(location.pathname,0);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("click",clicked,true); };
  },[]);
  return <div hidden ref={box}>
    <output ref={result} />
    <button type="button" onClick={()=>window.open("/admin#timing28","_blank","popup,noopener,width=390,height=850")}>390px test</button>
  </div>;
}
