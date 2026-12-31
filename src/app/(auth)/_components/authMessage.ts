const messages: Record<string, string> = {
  "가입 결과를 확인하지 못했습니다. 먼저 입력한 아이디와 비밀번호로 로그인해 보세요.": "We couldn’t confirm sign-up. Try signing in with the ID and password you entered first.",
  "휴대전화 인증번호를 확인해 주세요.": "Check your SMS code or request a new one.",
  "잘못된 요청 형식입니다.": "Check the form and try again.",
  "로그인 ID를 입력해 주세요.": "Enter your login ID.",
  "비밀번호를 올바르게 입력해 주세요.": "Check your password.",
  "로그인에 실패했습니다.": "Sign-in failed. Check your login ID and password.",
  "로그인이 완료되었습니다.": "Signed in.",
  "로그인 후 사용자 정보를 생성하지 못했습니다.": "We could not load your profile after sign-in.",
  "010으로 시작하는 휴대전화 번호 11자리를 입력해 주세요.": "Enter an 11-digit Korean mobile number starting with 010.",
  "이미 사용 중인 로그인 ID입니다.": "This login ID is already in use.",
  "이미 사용 중인 전화번호입니다.": "This phone number is already registered.",
  "회원가입 요청이 완료되었습니다.": "Sign-up request received.",
  "회원가입에 실패했습니다.": "Sign-up failed. Please try again.",
};
export function authMessage(message: string) {
  return messages[message] ?? "We couldn’t complete your request. Please try again later.";
}
