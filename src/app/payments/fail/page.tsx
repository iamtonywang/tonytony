import Link from "next/link";

export default function PaymentFailure() {
  return <section><h1>결제가 완료되지 않았습니다.</h1>
    <p>다시 결제하기 전에 주문 내역을 확인해 주세요.</p><Link href="/mypage?tab=orders">주문 내역 확인</Link></section>;
}
