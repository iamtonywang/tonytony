export const labels = {
  catalog: "상품·재고·배송 및 반품 조건 관리",
  price: "상품 가격 변경",
  cash: "입금 대사 및 등록",
  "users.list": "회원 목록 및 요약",
  "users.detail": "회원 상세",
  "orders.list": "주문 목록 및 요약",
  "orders.detail": "주문 상세",
  "refunds.list": "환불 목록 및 요약",
  "refunds.detail": "환불 상세",
  "review.read": "후기 조회",
  "review.hide": "후기 숨김",
  "review.history": "후기 이력",
  "inquiry.read": "문의 조회",
  "inquiry.answer": "문의 답변",
  "inquiry.hide": "문의 숨김",
  "inquiry.history": "문의 이력",
  "order.manage": "주문 처리 화면 조회",
  "order.queue": "처리 대기 목록",
  "order.prepare": "배송 준비",
  "order.hold": "배송 보류",
  "order.release": "배송 보류 해제",
  "order.ship": "발송 처리",
  "order.deliver": "배송 완료",
  "order.accept_return": "반품 접수",
  "order.collect": "반품 회수",
  "order.receive": "반품 입고",
  "order.inspect": "반품 검수",
  "order.approve": "환불 승인",
  "order.reject": "환불 거절",
  "order.refund": "환불 실행 및 결과 반영",
  "order.restock": "재입고 처리",
} as const;

export type Staff = {
  id: string;
  login: string;
  role: string;
  active: boolean;
  rights: string[];
  version: string;
};

export function prerequisite(scope: string) {
  const [group, action] = scope.split(".");
  if (action === "detail") return group + ".list";
  if (group === "order" && action !== "manage") return "order.manage";
  if ((group === "review" || group === "inquiry") && action !== "read") return group + ".read";
  return "";
}
