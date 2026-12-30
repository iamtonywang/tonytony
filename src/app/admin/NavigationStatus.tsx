"use client";

import { useLinkStatus } from "next/link";
import { useLanguage } from "@/lib/language";
import styles from "./store.module.css";

export default function NavigationStatus() {
  const { pending } = useLinkStatus();
  const ko = useLanguage() === "ko";
  return <span className={styles.progress} role="status">
    {pending && (ko ? "불러오는 중…" : "Loading…")}
  </span>;
}
