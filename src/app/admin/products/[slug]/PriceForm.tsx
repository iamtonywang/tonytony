"use client";
import { useLanguage } from "@/lib/language";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Props = { slug: string; expected: string; base: number; discount: number };
export default function PriceForm({ slug, expected, base, discount }: Props) {
  const ko = useLanguage() === "ko";
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [amount, setAmount] = useState(String(base));
  const [off, setOff] = useState(String(discount));
  const total = Number(amount) - Number(off);
  const valid = /^[1-9]\d{0,9}$/.test(amount) && /^(0|[1-9]\d{0,9})$/.test(off) && total > 0;
  const won = (n: number) => n.toLocaleString(ko ? "ko-KR" : "en-US") + (ko ? "원" : " KRW");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || busy) return;
    const reason = new FormData(event.currentTarget).get("reason");
    setBusy(true);
    const unknown = (ko ? "저장 결과를 확인할 수 없습니다. 새로고침 후 현재 가격을 확인하세요." : "Save status unknown. Refresh to check the current price.");
    try {
      const response = await fetch("/api/admin/products/price", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, expected, priceAmount: amount, discountAmount: off, reason }),
      });
      const result = await response.json();
      if (response.ok && result.state === "saved") {
        window.alert((ko ? "가격을 저장했습니다. 판매는 자동으로 시작되지 않습니다." : "Price saved. Sales remain paused."));
        router.refresh();
        return;
      }
      if (response.status === 400) {
        setMessage((ko ? "기존 가격과 다른 금액, 할인액, 변경 사유를 확인하세요." : "Enter a different price and check the discount and reason."));
        setBusy(false);
      } else setMessage(response.status === 403 ? (ko ? "변경 권한이 없습니다." : "You do not have permission to change prices.") :
        response.status === 409 ? (ko ? "가격 또는 판매 상태가 변경됐습니다. 새로고침해 주세요." : "The price or sales status changed. Refresh the page.") : unknown);
    } catch { setMessage(unknown); }
  }

  const field = { display: "block", width: "100%", padding: 10, marginTop: 6, background: "transparent", color: "inherit" };
  return (
    <form onSubmit={save} style={{ display: "grid", gap: 18 }}>
      <p>{ko ? "현재 판매가" : "Current sale price"} {won(base - discount)}</p>
      <label>{ko ? "정상가 (원)" : "List price (KRW)"}<input style={field} required inputMode="numeric" maxLength={10} value={amount}
        onChange={e => setAmount(e.target.value)} /></label>
      <label>{ko ? "할인액 (원)" : "Discount (KRW)"}<input style={field} required inputMode="numeric" maxLength={10} value={off}
        onChange={e => setOff(e.target.value)} /></label>
      <strong>{ko ? "변경 후 판매가" : "New sale price"} {valid ? won(total) : (ko ? "금액을 확인하세요" : "Check the price")}</strong>
      <label>{ko ? "변경 사유" : "Reason for change"}<textarea name="reason" style={field} required maxLength={300} /></label>
      <p>{ko ? "저장 후에도 판매는 중지 상태로 유지됩니다. 새 가격에 맞춰 판매 조건을 별도로 확인하세요." : "Sales remain paused after saving. Check the sales terms for the new price."}</p>
      <button type="submit" disabled={busy || !valid} style={{ padding: 12, border: "1px solid currentColor" }}>{ko ? "가격 저장" : "Save price"}</button>
      <p role="status">{message}</p>
    </form>
  );
}
