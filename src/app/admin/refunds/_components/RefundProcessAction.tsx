import Link from "next/link";

type Props = {
  detail: { orderNumber: string; requestedAt: string; refundStatus: string } | null;
  onProcessed: () => void;
};

export default function RefundProcessAction({ detail }: Props) {
  if (!detail) return null;
  return <p>요청 이력은 보존됩니다. 직접판매 주문은 <Link href="/admin/fulfillment">배송·취소·반품 관리</Link>에서
    주문번호 {detail.orderNumber}의 최신 상태를 확인하고 처리하세요.</p>;
}
