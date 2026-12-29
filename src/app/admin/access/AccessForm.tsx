"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { labels, prerequisite, type Staff } from "./scopes";

const name = (key: string) => Object.hasOwn(labels, key) ? labels[key as keyof typeof labels] : key;
const control = { width: "100%", padding: 10, fontSize: 16, background: "white", color: "black", border: "1px solid #777" };
export default function AccessForm({ staff, self }: { staff: Staff[]; self: string }) {
  const [target, select] = useState("");
  const [scope, choose] = useState("");
  const [reason, explain] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, notify] = useState("");
  const router = useRouter();
  const person = staff.find(row => row.id === target && row.id !== self);
  const revoke = person?.rights.includes(scope);
  const dependency = prerequisite(scope);
  const dependents = person?.rights.filter(key => prerequisite(key) === scope) ?? [];
  const blocked = !person || !scope ? "" :
    revoke && dependents.length ? "먼저 회수할 권한은 " + dependents.map(name).join(", ") + "입니다." :
    !revoke && !person.active ? "비활성 계정은 회수만 가능합니다." :
    !revoke && scope === "cash" && !["operator", "super_admin"].includes(person.role) ? "입금 업무를 맡을 수 없는 역할입니다." :
    !revoke && dependency && !person.rights.includes(dependency) ? "먼저 " + name(dependency) + " 권한을 부여하세요." : "";
  const reset = () => { choose(""); explain(""); };
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person || !scope || !reason.trim() || blocked || busy) return;
    setBusy(true);
    notify("");
    try {
      const response = await fetch("/api/admin/access", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, scope, change: revoke ? "revoke" : "grant", expected: person.version, reason }),
      });
      if (response.ok && (await response.json()).state === "saved") notify("변경을 기록했습니다.");
      else if (response.status === 409) notify("최신 권한을 확인한 뒤 다시 선택하세요.");
      else if (response.status === 403) notify("담당자 또는 계정 상태를 확인하세요.");
      else if (response.status === 400) notify("입력한 권한과 사유를 확인하세요.");
      else throw new Error();
    } catch {
      notify("처리 결과가 불확실합니다. 재시도 전에 최신 권한을 확인하세요.");
    } finally {
      setBusy(false);
      select("");
      reset();
      router.refresh();
    }
  }
  const own = staff.find(row => row.id === self);
  return <>
    <p>내 권한 · {own?.rights.map(name).join(", ") || "부여된 개별 권한 없음"}</p>
    {staff.every(row => row.id === self) ? <p style={{ marginBlock: 20 }}>변경할 다른 관리자 계정이 없습니다.</p> :
      <form onSubmit={save}>
        <fieldset disabled={busy} style={{ display: "grid", gap: 16, minWidth: 0, border: 0, marginBlock: 24 }}>
          <label>담당 관리자
            <select style={control} required value={target} onChange={e => { select(e.target.value); reset(); notify(""); }}>
              <option value="">담당자 선택</option>
              {staff.filter(row => row.id !== self).map(row =>
                <option key={row.id} value={row.id}>{row.login} · #{row.id} · {row.role}{row.active ? "" : " · 부여 불가"}</option>)}
            </select>
          </label>
          {person && <>
            <p>현재 권한 · {person.rights.map(name).join(", ") || "없음"}</p>
            <label>변경 업무
              <select style={control} required value={scope} onChange={e => { choose(e.target.value); explain(""); }}>
                <option value="">업무 선택</option>
                {Object.entries(labels).map(([key, label]) =>
                  <option key={key} value={key}>{person.rights.includes(key) ? "회수" : "부여"} · {label}</option>)}
              </select>
            </label>
            {blocked ? <p>{blocked}</p> : scope && <>
              <label>변경 사유 (개인정보 제외)
                <input style={control} required maxLength={300} value={reason} onChange={e => explain(e.target.value)} />
              </label>
              <button style={{ padding: 12, border: "1px solid currentColor", overflowWrap: "anywhere" }}
                disabled={!reason.trim()} type="submit">{person.login} · {name(scope)} {revoke ? "회수" : "부여"}</button>
            </>}
          </>}
        </fieldset>
      </form>}
    <p role="status">{notice}</p>
  </>;
}
