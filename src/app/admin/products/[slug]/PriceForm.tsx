"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Props = { slug: string; expected: string; base: number; discount: number };
export default function PriceForm({ slug, expected, base, discount }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [amount, setAmount] = useState(String(base));
  const [off, setOff] = useState(String(discount));
  const total = Number(amount) - Number(off);
  const valid = /^[1-9]\d{0,9}$/.test(amount) && /^(0|[1-9]\d{0,9})$/.test(off) && total > 0;
  const won = (n: number) => n.toLocaleString("ko-KR") + "원";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || busy) return;
    const reason = new FormData(event.currentTarget).get("reason");
    setBusy(true);
    const unknown = "저장 결과를 확인할 수 없습니다. 새로고침 후 현재 가격을 확인하세요.";
    try {
      const response = await fetch("/api/admin/products/price", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, expected, priceAmount: amount, discountAmount: off, reason }),
      });
      const result = await response.json();
      if (response.ok && result.state === "saved") {
        window.alert("가격을 저장했습니다. 판매는 자동으로 시작되지 않습니다.");
        router.refresh();
        return;
      }
      if (response.status === 400) {
        setMessage("기존 가격과 다른 금액, 할인액, 변경 사유를 확인하세요.");
        setBusy(false);
      } else setMessage(response.status === 403 ? "변경 권한이 없습니다." :
        response.status === 409 ? "가격 또는 판매 상태가 변경됐습니다. 새로고침해 주세요." : unknown);
    } catch { setMessage(unknown); }
  }

  const field = { display: "block", width: "100%", padding: 10, marginTop: 6, background: "#fff", color: "#222" };
  return (
    <form onSubmit={save} style={{ display: "grid", gap: 18 }}>
      <p>현재 판매가 {won(base - discount)}</p>
      <label>정상가 (원)<input style={field} required inputMode="numeric" maxLength={10} value={amount}
        onChange={e => setAmount(e.target.value)} /></label>
      <label>할인액 (원)<input style={field} required inputMode="numeric" maxLength={10} value={off}
        onChange={e => setOff(e.target.value)} /></label>
      <strong>변경 후 판매가 {valid ? won(total) : "금액을 확인하세요"}</strong>
      <label>변경 사유<textarea name="reason" style={field} required maxLength={300} /></label>
      <p>저장 후에도 판매는 중지 상태로 유지됩니다. 새 가격에 맞춰 판매 조건을 별도로 확인하세요.</p>
      <button type="submit" disabled={busy || !valid} style={{ padding: 12, border: "1px solid currentColor" }}>가격 저장</button>
      <p role="status">{message}</p>
    </form>
  );
}
