"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { accountLink, boardPath } from "@/lib/productReturn";
import { useLanguage, setLanguage } from "@/lib/language";
import styles from "./Header.module.css";

// Server markup can be visible before React attaches the language handlers.
const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export default function Header({ isLoggedIn, isAdmin }: { isLoggedIn: boolean; isAdmin: boolean }) {
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const ko = useLanguage() === "ko";
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const destination = pathname === "/board" ? boardPath(search.toString()) : pathname;

  const handleMenuToggle = () => {
    setIsMenuOpen((prev) => !prev);
  };

  const handleMenuClose = () => {
    setIsMenuOpen(false);
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
      });
      if (res.ok) {
        router.replace("/");
        router.refresh();
        return;
      }
    } finally {
      setIsLoggingOut(false);
    }
  };

  const header = (
    <header className={styles.header} translate="no">
      <nav className={styles.nav} aria-label={ko ? "주 메뉴" : "Global navigation"}>
        <div className={styles.topRow}>
          <Link prefetch={isLoggedIn ? false : null} href="/" className={styles.brand} onClick={handleMenuClose}>
            TONYWANG
          </Link>
          <div className={styles.languages} role="group" aria-label={ko ? "언어" : "Language"}>
            <button type="button" lang="en" aria-pressed={!ko} disabled={!ready} onClick={() => setLanguage("en", () => router.refresh())}>EN</button>
            <button type="button" lang="ko" aria-pressed={ko} disabled={!ready} onClick={() => setLanguage("ko", () => router.refresh())}>한국어</button>
          </div>
          <button
            type="button"
            className={styles.menuButton}
            aria-label={isMenuOpen ? (ko ? "메뉴 닫기" : "Close navigation menu") : (ko ? "메뉴 열기" : "Open navigation menu")}
            aria-expanded={isMenuOpen}
            aria-controls="header-menu-row"
            onClick={handleMenuToggle}
          >
            <span className={styles.menuIcon} />
          </button>
        </div>
        <div
          id="header-menu-row"
          className={`${styles.menuRow} ${isMenuOpen ? styles.menuRowOpen : ""}`}
        >
          <Link prefetch={isLoggedIn ? false : null} href="/ourwork" className={styles.link} onClick={handleMenuClose}>
            {ko ? "연구 활동" : "Our Work"}
          </Link>
          <Link prefetch={isLoggedIn ? false : null} href="/why" className={styles.link} onClick={handleMenuClose}>
            {ko ? "왜?" : "WHY?"}
          </Link>
          <Link prefetch={isLoggedIn ? false : null} href="/products" translate="no" className={styles.link} onClick={handleMenuClose}>
            NIGAJUN
          </Link>
          <Link prefetch={isLoggedIn ? false : null} href="/board" className={styles.link} onClick={handleMenuClose}>
            {ko ? "게시판" : "Board"}
          </Link>
          {!isLoggedIn ? (
            <Link prefetch={isLoggedIn ? false : null} href={accountLink("/login", destination)} className={styles.link} onClick={handleMenuClose}>
              {ko ? "로그인" : "Login"}
            </Link>
          ) : (
            <>
              <Link prefetch={isLoggedIn ? false : null} href="/mypage" className={styles.link} onClick={handleMenuClose}>
                {ko ? "마이페이지" : "My Page"}
              </Link>
              <button
                type="button"
                className={styles.link}
                onClick={handleLogout}
                disabled={isLoggingOut}
                // 버튼 기본 스타일 제거: 텍스트 링크처럼 보이도록 최소 reset
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  margin: 0,
                  cursor: "pointer",
                  font: "inherit",
                  color: "inherit",
                }}
              >
                {isLoggingOut ? (ko ? "로그아웃 중" : "Signing out…") : (ko ? "로그아웃" : "Logout")}
              </button>
            </>
          )}
        </div>
      </nav>
    </header>
  );

  if (!isLoggedIn || !isAdmin) return header;
  return (
    <>
      {header}
      <Link className={styles.owner} href="/admin" prefetch={false} onClick={handleMenuClose}>
        {ko ? "관리자 현황" : "Admin dashboard"}
      </Link>
    </>
  );
}
