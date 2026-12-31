export const events = {
  test: ["Test notification · no purchase", "수신 시험 · 실제 주문 아님", "alerts"],
  signup: ["New member", "신규 회원가입", "users"],
  order: ["Order received · payment not confirmed", "주문 접수 · 결제 확인 전", "orders"],
  payment_success: ["Payment confirmed", "결제 완료", "orders"],
  payment_failed: ["Payment failed", "결제 실패", "orders"],
  cancelled: ["Order cancelled", "주문 취소 완료", "orders"],
  cancel_request: ["Cancellation requested", "취소 요청", "refunds"],
  return_request: ["Return requested", "반품 요청", "refunds"],
  refund_approved: ["Refund approved", "환불 승인", "refunds"],
  refund_rejected: ["Refund declined", "환불 거절", "refunds"],
  refunded: ["Refund completed", "환불 완료", "refunds"],
  exchange_request: ["Exchange requested", "교환 요청", "fulfillment"],
  inquiry: ["New inquiry", "신규 문의", "boards"],
  review: ["New review", "신규 후기", "boards"],
  low_stock: ["Low stock", "재고 부족", "products"],
  out_of_stock: ["Out of stock", "품절", "products"],
} as const;
export type Kind = keyof typeof events;
export type Delivery = "off" | "pending" | "sending" | "sent" | "failed";
export type Inbox = {
  items: { id:string; kind:Kind; ref:string; orderNumber?:string; time:string; read:boolean; push:Delivery; email:Delivery; sms:Delivery }[];
  unread:number; more:boolean; pending:number; failed:number;
  settings:{push:boolean;email:boolean;sms:boolean}; devices:{id:string;time:string}[];
  smsReady:boolean;
  smsOverview?:{balance:number|null;checked:string|null;healthy:boolean;relay:boolean;crm:number;extra:number;general:number;total:number;failed:number;expanded:boolean}|null;
  emailTestReady:boolean;
  key:string|null; emailReady:boolean;
};
