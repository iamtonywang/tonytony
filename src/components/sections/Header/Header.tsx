"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { accountLink } from "@/lib/productReturn";
import styles from "./Header.module.css";

export default function Header({ isLoggedIn }: { isLoggedIn: boolean }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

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

  return (
    <header className={styles.header}>
      <nav className={styles.nav} aria-label="Global navigation">
        <div className={styles.topRow}>
          <Link href="/" className={styles.brand}>
            TONYWANG
          </Link>
          <button
            type="button"
            className={styles.menuButton}
            aria-label={isMenuOpen ? "Close navigation menu" : "Open navigation menu"}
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
          <Link href="/ourwork" className={styles.link} onClick={handleMenuClose}>
            Our Work
          </Link>
          <Link href="/why" className={styles.link} onClick={handleMenuClose}>
            WHY?
          </Link>
          <Link href="/products" className={styles.link} onClick={handleMenuClose}>
            NIGAJUN
          </Link>
          <Link href="/board" className={styles.link} onClick={handleMenuClose}>
            게시판
          </Link>
          {!isLoggedIn ? (
            <Link href={accountLink("/login", pathname)} className={styles.link} onClick={handleMenuClose}>
              Login
            </Link>
          ) : (
            <>
              <Link href="/mypage" className={styles.link} onClick={handleMenuClose}>
                MyPage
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
                {isLoggingOut ? "로그아웃중" : "Logout"}
              </button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
