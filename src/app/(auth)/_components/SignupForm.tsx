"use client";

import PhoneCode from "@/app/PhoneCode";
import { authMessage } from "./authMessage";
import { Copy, useLanguage } from "@/lib/language";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { accountLink } from "@/lib/productReturn";
import styles from "./SignupForm.module.css";

const SUCCESS_NAV_DELAY_MS = 1000;

function validateBasicPhone(phone: string): boolean {
  return /^010\d{8}$/.test(phone);
}

export default function SignupForm({destination}: {destination: string}) {
  const ko = useLanguage() === "ko";
  const router = useRouter();
  const navigateTimerRef = useRef<number | null>(null);

  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [retryCode, setRetryCode] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const minPasswordLength = useMemo(() => 6, []);

  useEffect(() => {
    return () => {
      if (navigateTimerRef.current !== null) {
        window.clearTimeout(navigateTimerRef.current);
      }
    };
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSubmitting) return;

    setError(null);
    setRetryCode(false);
    setSuccess(null);

    const loginIdTrimmed = loginId.trim();
    const phoneTrimmed = phone.trim().replace(/[\s-]/g, "");

    // Client-side format validation only.
    if (!loginIdTrimmed) {
      setError("로그인 ID를 입력해 주세요.");
      return;
    }
    if (!password || password.length < minPasswordLength) {
      setError("비밀번호를 올바르게 입력해 주세요.");
      return;
    }
    if (!phoneTrimmed || !validateBasicPhone(phoneTrimmed)) {
      setError("010으로 시작하는 휴대전화 번호 11자리를 입력해 주세요.");
      return;
    }

    const otp = e.currentTarget.elements.namedItem("otp");
    const submittedCode = new FormData(e.currentTarget).get("otp");
    const unconfirmed = "가입 결과를 확인하지 못했습니다. 먼저 입력한 아이디와 비밀번호로 로그인해 보세요.";
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login_id: loginIdTrimmed,
          password,
          phone: phoneTrimmed,
          otp: submittedCode,
        }),
      });

      const data: unknown = await res.json().catch(() => null);
      if (!data || typeof data !== "object" || !("ok" in data) || "signupUnconfirmed" in data) {
        setError(unconfirmed);
        return;
      }

      const ok = (data as { ok?: unknown }).ok;
      const message = (data as { message?: unknown }).message;

      if (ok === true) {
        setSuccess("회원가입 요청이 완료되었습니다.");
        if (navigateTimerRef.current !== null) {
          window.clearTimeout(navigateTimerRef.current);
        }
        navigateTimerRef.current = window.setTimeout(() => {
          navigateTimerRef.current = null;
          router.replace(accountLink("/login", destination));
        }, SUCCESS_NAV_DELAY_MS);
        return;
      }

      if (!("otpRejected" in data && data.otpRejected === true)) {
        setRetryCode(true);
        if (otp instanceof HTMLInputElement && otp.value === submittedCode) otp.value = "";
      }
      setError(typeof message === "string" ? message : "회원가입에 실패했습니다.");
    } catch {
      setError(unconfirmed);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className={styles.container}>
      <div className={styles.inner}>
        <main>
          <div className={styles.headerText}>
            <h1 className={styles.brand}>TONYWANG</h1>
            <p className={styles.sub}><Copy en="Plant Cell Genetic Protein Laboratory" ko="식물세포 유전자 단백질 연구소" /></p>
            <p className={styles.sub}><Copy en="Molecular Bio-Bio Technology" ko="분자 생명공학" /></p>
            <p className={styles.desc}><Copy en="Hi, I wish you all the best for being my friend" ko="만나서 반갑습니다. 당신의 행복을 기원합니다." /></p>
          </div>
          <form className={styles.form} onSubmit={onSubmit}>
            <div>
              <label htmlFor="login_id" className={styles.centerText}>
                <Copy en="Login ID" ko="로그인 아이디" />
              </label>
              <input
                id="login_id"
                name="login_id"
                type="text"
                autoComplete="username"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <div>
              <label htmlFor="password" className={styles.centerText}>
                <Copy en="Password" ko="비밀번호" />
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <div>
              <label htmlFor="phone" className={styles.centerText}>
                <Copy en="Phone" ko="휴대전화 번호" />
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <PhoneCode loginId={loginId} />
            {error ? (
              <p role="alert" style={{ color: "#fff", background: "#612432" }}>
                {ko ? error : authMessage(error)}
                {retryCode && <><br/><Copy ko="다시 가입하려면 입력 내용을 확인하고 새 인증번호를 받아 주세요." en="Check your details and request a new code before trying to sign up again."/></>}
              </p>
            ) : null}
            {success ? <p style={{ color: "#e5ffdc" }}>{ko ? success : authMessage(success)}</p> : null}

            <p style={{fontSize:14,lineHeight:1.6,textAlign:"center"}}>
              <Copy en="Before signing up, please read our" ko="가입 전" /> <a href="/terms" target="_blank" rel="noopener noreferrer"><u><Copy en="Terms of Use" ko="이용약관" /></u></a><Copy en=" and" ko="과" />{" "}
              <a href="/privacy" target="_blank" rel="noopener noreferrer"><u><Copy en="Privacy Policy" ko="개인정보처리방침" /></u></a><Copy en="." ko="을 확인해 주세요." />
            </p>
            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (ko ? "처리 중…" : "Submitting…") : (ko ? "회원가입" : "Sign up")}
            </button>
          </form>
        </main>
      </div>
    </div>
  );
}

