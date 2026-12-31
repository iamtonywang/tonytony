import Link from "next/link";
import PhoneCode from "@/app/PhoneCode";
import { useLanguage } from "@/lib/language";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MyPageSummary } from "../types";
import { memberMessage } from "./memberMessage";
import styles from "./MyPage.module.css";
import formStyles from "./Profile.module.css";
import DefaultAddress from "./DefaultAddress";
import Withdraw from "./Withdraw";

type Props = {
	summary: MyPageSummary | null;
};

export default function ProfileSection({ summary }: Props) {
	const ko = useLanguage() === "ko";
	const unconfirmed = ko ? "저장 결과를 확인할 수 없습니다. 새로고침 후 회원정보를 확인해 주세요." : "We couldn’t confirm the update. Refresh the page and check your profile.";
	const router = useRouter();
	const [editing, setEditing] = useState<string | null>(null);
	const [saved, setSaved] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const revision = summary?.revision;
	const open = Boolean(editing && editing === revision);

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!open || busy) return;
		const form = event.currentTarget;
		const fields = Object.fromEntries(new FormData(form));
		const password = form.elements.namedItem("password") as HTMLInputElement;
		password.value = "";
		setBusy(true);
		setError("");
		try {
			const response = await fetch("/api/mypage/profile", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ ...fields, revision: editing }),
			});
			const data = await response.json();
			if (!response.ok || data?.ok !== true) {
				setError(memberMessage(data?.message, ko, unconfirmed));
				return;
			}
			setEditing(null);
			setSaved(editing);
			router.refresh();
		} catch {
			setError(unconfirmed);
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className={styles.profileBlock} aria-label={ko ? "회원정보" : "Profile"}>
			<p className={styles.profileText}>
				<span className={styles.profileLabel}>{ko ? "로그인 ID" : "Login ID"}</span>
				<span className={styles.profileValue}>{summary?.loginId ?? "-"}</span>
			</p>
			<p className={styles.profileText}>
				<span className={styles.profileLabel}>{ko ? "이름" : "Name"}</span>
				<span className={styles.profileValue}>{summary?.realName ?? "-"}</span>
			</p>
			<p className={styles.profileText}>
				<span className={styles.profileLabel}>{ko ? "휴대전화" : "Phone"}</span>
				<span className={styles.profileValue}>{summary?.phone ?? "-"}</span>
			</p>
			{saved && <p className={styles.profileText} role="status">{ko ? "회원정보가 저장되었습니다." : "Your profile has been saved."}</p>}
			{!revision ? <p role="alert" className={styles.profileText}>{ko ? "회원정보를 모두 불러오지 못했습니다. 새로고침해 주세요." : "Unable to load your full profile. Please refresh."}</p>
				: open ? (
					<form className={formStyles.editor} onSubmit={save}>
						<label>{ko ? "이름" : "Name"}
							<input name="realName" autoComplete="name" maxLength={80} required={!!summary?.realName} defaultValue={summary?.realName ?? ""} />
						</label>
						<label>{ko ? "휴대전화" : "Mobile phone"}
							<input name="phone" type="tel" autoComplete="tel" required placeholder="010-1234-5678" maxLength={13} defaultValue={summary?.phone ?? ""} />
						</label>
						<label>{ko ? "연락 이메일 (선택)" : "Contact email (optional)"}
							<input name="contactEmail" type="email" autoComplete="email" maxLength={254} defaultValue={summary?.contactEmail ?? ""} />
						</label>
						<p>{ko ? "연락 이메일은 주문에 사용하며 로그인 정보는 그대로 유지됩니다." : "This email is used for orders. Your sign-in details stay the same."}</p>
						<DefaultAddress summary={summary} busy={busy} />
						<PhoneCode />
            <label>{ko ? "현재 비밀번호" : "Current password"}
							<input name="password" type="password" autoComplete="current-password" required maxLength={1024} />
						</label>
						{error && <p role="alert">{error}</p>}
						<div className={formStyles.buttons}>
							<button type="button" disabled={busy} onClick={() => setEditing(null)}>{ko ? "취소" : "Cancel"}</button>
							<button type="submit" disabled={busy}>{busy ? ko ? "저장 중…" : "Saving…" : ko ? "저장" : "Save"}</button>
						</div>
					</form>
				) : (
					<button type="button" className={formStyles.edit} disabled={revision === saved}
						onClick={() => { setEditing(revision); setError(""); setSaved(null); }}>{ko ? "회원정보 수정" : "Edit profile"}</button>
				)}
			{!open && revision && <p><Link href="/recover?change=1">{ko?"일반회원 비밀번호 변경":"Customer password change"}</Link></p>}
            {!open && revision && revision !== saved && <Withdraw key={revision} revision={revision} />}
		</section>
	);
}
