"use client";

import { useState } from "react";

const amounts = [
  ["price", "최종 판매가 (원)", 1, 9999999999],
  ["available", "가용 재고 (개)", 0, 2147483647],
  ["shipping", "주문당 기본 배송비 (원)", 0, 9999999999],
  ["returnFee", "단순 변심 반품비 (원)", 0, 9999999999],
] as const;
const fields = [
  ["package", "포장 단위와 용량"], ["maker", "제조업자"], ["seller", "책임판매업자"],
  ["classification", "품목 및 기능성 심사·보고 해당 여부"], ["expiry", "사용기한 및 개봉 후 기간"],
  ["instructions", "사용법 및 주의사항"], ["delivery", "출고일과 지역별 배송 조건"],
  ["returns", "반품지·반품 기간·비용 부담 기준"], ["source", "제품 표시·가격표·재고 기준일·운임표 근거"],
] as const;

export function salesDraft(slug: string, form: FormData) {
  if (!/^nigajun-(00|11|22|44|55|77|88|99)$/.test(slug)) return null;
  const values: Record<string, string | number> = {};
  for (const [key, , min, max] of amounts) {
    const raw = form.get(key);
    if (typeof raw !== "string" || !/^(0|[1-9]\d{0,9})$/.test(raw) || Number(raw) < min || Number(raw) > max) return null;
    values[key] = Number(raw);
  }
  for (const [key] of fields) {
    const raw = form.get(key);
    if (typeof raw !== "string" || !raw.trim() || raw.length > 1000) return null;
    values[key] = raw.trim();
  }
  return { slug, currency: "KRW", status: "draft", enabled: false, values };
}

export default function SalesWorksheet({ slug }: { slug: string }) {
  const [message, setMessage] = useState("");
  function download(form: HTMLFormElement) {
    if (!form.reportValidity()) return;
    const draft = salesDraft(slug, new FormData(form));
    if (!draft) return setMessage("빈칸과 금액·수량을 확인해 주세요. 숫자는 정수로 입력하세요.");
    const link = document.createElement("a");
    link.download = slug + "-draft.json";
    link.href = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    setMessage("초안 다운로드를 요청했습니다. 운영 상품과 판매 상태는 그대로입니다.");
  }
  return (
    <details style={{ marginTop: 32, borderTop: "1px solid currentColor", paddingBlock: 16 }}>
      <summary style={{ cursor: "pointer" }}>판매 조건 검토표 작성</summary>
      <p style={{ marginBlock: 16 }}>이 기기에서만 작성하는 검토용 초안입니다. 서버에 저장되지 않으며 페이지를 떠나면 입력 내용이 사라집니다. 확인된 자료만 입력하고 개인정보는 제외하세요.</p>
      <form autoComplete="off" onSubmit={event => event.preventDefault()} onChange={() => setMessage("")} style={{ display: "grid", gap: 16, textAlign: "left" }}>
        {amounts.map(([key, label, min, max]) => (
          <label key={key}>{label}
            <input name={key} required inputMode="numeric" pattern={min ? "[1-9][0-9]{0,9}" : "0|[1-9][0-9]{0,9}"} maxLength={String(max).length}
              style={{ width: "100%", padding: 10, fontSize: 16, background: "white", color: "black" }} />
          </label>
        ))}
        {fields.map(([key, label]) => (
          <label key={key}>{label}
            <textarea name={key} required maxLength={1000} rows={2}
              style={{ width: "100%", padding: 10, fontSize: 16, background: "white", color: "black" }} />
          </label>
        ))}
        <button type="button" onClick={event => download(event.currentTarget.form!)} style={{ padding: 12, border: "1px solid currentColor" }}>검토용 JSON 다운로드</button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
