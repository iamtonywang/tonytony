// Only localize fixed service messages. Never translate member input.
const english = new Map([
  ["휴대전화 인증번호를 확인해 주세요.", "Check your SMS code or request a new one."],
  ["허용되지 않은 요청입니다.", "Please try again from this website."],
  ["잘못된 요청 형식입니다.", "Check the form and try again."],
  ["다시 로그인해 주세요.", "Please sign in again."],
  ["현재 비밀번호를 확인해 주세요.", "Check your current password."],
  ["회원 확인에 실패했습니다.", "Unable to verify your account."],
  ["회원 상태를 확인해 주세요.", "Check your account status."],
  ["운영 관리자 계정은 탈퇴할 수 없습니다.", "The store owner’s account cannot be closed."],
  ["탈퇴 확인 문구와 현재 비밀번호를 확인해 주세요.", "Check the confirmation text and your current password."],
  ["진행 중인 주문·결제·배송·교환·환불을 먼저 마무리해 주세요.", "Finish any open orders, payments, deliveries, exchanges or refunds before closing your account."],
  ["회원정보가 변경되었습니다. 새로고침해 주세요.", "Your profile has changed. Refresh this page."],
  ["다른 곳에서 회원정보가 변경됐습니다. 새로고침해 주세요.", "Your profile was changed elsewhere. Refresh this page."],
  ["이미 사용 중인 전화번호입니다.", "This phone number is already in use."],
  ["이름, 휴대전화, 연락 이메일, 주소와 비밀번호를 확인해 주세요.", "Check your name, phone number, contact email, address and password."],
]);

export function memberMessage(message: unknown, ko: boolean, fallback: string) {
  if (typeof message !== "string" || !message) return fallback;
  return ko ? message : english.get(message) ?? fallback;
}
