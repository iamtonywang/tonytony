import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MyPageSummary } from "../types";
import styles from "./MyPage.module.css";
import formStyles from "./Profile.module.css";

type Props = {
	summary: MyPageSummary | null;
};

export default function ProfileSection({ summary }: Props) {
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
				setError(data?.message || "회원정보를 저장하지 못했습니다.");
				return;
			}
			setEditing(null);
			setSaved(editing);
			router.refresh();
		} catch {
			setError("저장 결과를 확인할 수 없습니다. 새로고침 후 회원정보를 확인해 주세요.");
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className={styles.profileBlock} aria-label="Profile">
			<p className={styles.profileText}>
				<span className={styles.profileLabel}>Login ID</span>
				<span className={styles.profileValue}>{summary?.loginId ?? "-"}</span>
			</p>
			<p className={styles.profileText}>
				<span className={styles.profileLabel}>Name</span>
				<span className={styles.profileValue}>{summary?.realName ?? "-"}</span>
			</p>
			<p className={styles.profileText}>
				<span className={styles.profileLabel}>Phone</span>
				<span className={styles.profileValue}>{summary?.phone ?? "-"}</span>
			</p>
			{saved && <p className={styles.profileText} role="status">회원정보가 저장되었습니다.</p>}
			{!revision ? <p role="alert" className={styles.profileText}>회원정보를 모두 불러오지 못했습니다. 새로고침해 주세요.</p>
				: open ? (
					<form className={formStyles.editor} onSubmit={save}>
						<label>이름
							<input name="realName" autoComplete="name" maxLength={80} required={!!summary?.realName} defaultValue={summary?.realName ?? ""} />
						</label>
						<label>휴대전화
							<input name="phone" type="tel" autoComplete="tel" required placeholder="010-1234-5678" maxLength={13} defaultValue={summary?.phone ?? ""} />
						</label>
						<label>연락 이메일 (선택)
							<input name="contactEmail" type="email" autoComplete="email" maxLength={254} defaultValue={summary?.contactEmail ?? ""} />
						</label>
						<p>연락 이메일은 주문에 사용하며 로그인 정보는 그대로 유지됩니다.</p>
						<fieldset>
							<legend>기본 배송지 (선택)</legend>
							<p>배송지를 저장할 때는 이름, 우편번호와 기본 주소를 함께 입력해 주세요. 이미 접수된 주문은 변경되지 않습니다.</p>
							<label>우편번호
								<input name="zipcode" inputMode="numeric" autoComplete="postal-code" pattern="[0-9]{5}" maxLength={5} placeholder="5자리" defaultValue={summary?.zipcode ?? ""} />
							</label>
							<label>기본 주소
								<input name="address1" autoComplete="address-line1" maxLength={250} defaultValue={summary?.address1 ?? ""} />
							</label>
							<label>상세 주소
								<input name="address2" autoComplete="address-line2" maxLength={250} defaultValue={summary?.address2 ?? ""} />
							</label>
						</fieldset>
						<label>현재 비밀번호
							<input name="password" type="password" autoComplete="current-password" required maxLength={1024} />
						</label>
						{error && <p role="alert">{error}</p>}
						<div className={formStyles.buttons}>
							<button type="button" disabled={busy} onClick={() => setEditing(null)}>취소</button>
							<button type="submit" disabled={busy}>{busy ? "저장 중…" : "저장"}</button>
						</div>
					</form>
				) : (
					<button type="button" className={formStyles.edit} disabled={revision === saved}
						onClick={() => { setEditing(revision); setError(""); setSaved(null); }}>회원정보 수정</button>
				)}
		</section>
	);
}
