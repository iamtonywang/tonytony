"use client";

import { useEffect } from "react";

const channelKey = "tonytony:idle:session";
const interval = 30_000;

export default function IdleSession({ tag, remaining }: { tag: string | null; remaining: number }) {
  useEffect(() => {
    // Only a session change signal, never a token, login ID or source of authority.
    try {
      if (tag) localStorage.setItem(channelKey, tag);
      else localStorage.removeItem(channelKey);
    } catch { /* Cross-tab expiry still uses the shared HTTP-only cookie. */ }
    if (!tag) return;
    const session = tag;
    let deadline = Date.now() + remaining;
    let lastSent = 0;
    let lastInput = 0;
    let stopped = false;
    let busy = false;
    let timer: number;
    let trailing: number;

    function schedule() {
      window.clearTimeout(timer);
      timer = window.setTimeout(check, Math.max(0, deadline - Date.now()));
    }
    async function sync(touch: boolean) {
      if (stopped || busy) return;
      busy = true;
      const start = Date.now();
      const age = Math.max(0, start - lastInput);
      if (touch) {
        lastSent = start;
        lastInput = 0;
      }
      try {
        const response = await fetch("/api/auth/activity", {
          method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000),
          headers: { "x-idle-action": touch ? "touch" : "check", "x-idle-session": session, "x-idle-age": String(age) },
        });
        if (stopped) return;
        if (response.status === 401) deadline = 0;
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (stopped) return;
        if (!Number.isFinite(data.remaining) || data.remaining <= 0) throw new Error();
        deadline = start + data.remaining;
      } catch {
        if (stopped) return;
        if (Date.now() >= deadline) {
          stopped = true;
          window.location.replace("/login");
          return;
        }
      } finally {
        busy = false;
      }
      schedule();
      if (lastInput) queueTouch();
    }
    function check() { void sync(false); }
    function queueTouch() {
      window.clearTimeout(trailing);
      // Coalesce sustained input. A read-only check (including tab resume) never extends the deadline.
      const delay = Math.max(0, Math.min(lastSent + interval, deadline - 10_000) - Date.now());
      if (delay) trailing = window.setTimeout(() => void sync(true), delay);
      else void sync(true);
    }
    function input(event: Event) {
      if (!event.isTrusted || document.hidden || stopped) return;
      lastInput = Date.now();
      if (!busy) queueTouch();
    }
    function storage(event: StorageEvent) { if (event.key === channelKey && event.newValue !== session) check(); }
    function resume() { if (!document.hidden) check(); }
    function restore(event: PageTransitionEvent) { if (event.persisted) check(); }
    const events = ["pointerdown", "keydown", "wheel", "touchmove", "pointermove"];
    for (const name of events) window.addEventListener(name, input, { capture: true, passive: true });
    window.addEventListener("storage", storage);
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", resume);
    schedule();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.clearTimeout(trailing);
      for (const name of events) window.removeEventListener(name, input, true);
      window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [tag, remaining]);
  return null;
}
