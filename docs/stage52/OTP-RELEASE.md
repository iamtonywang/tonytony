# 휴대전화 소유 확인 배포 절차

운영 회원 관리 기준은 07c0c4e이다. 이 브랜치의 가입·번호 변경은 문자 중계가 없으면 실패하므로 운영 브랜치에 먼저 병합하지 않는다. 기존 주문 문자 자동화는 고정 수신자용이며 그대로 유지한다.

앱과 중계 서버 모두 시험 시 OTP_MODE=pilot 및 OTP_PILOT_PHONE에 지정된 국내 휴대전화 한 개를 숫자 11자리로 설정한다. 시험은 운영 외 환경에서만 허용한다. 시험이 끝나면 양쪽 키와 토큰을 교체하고 시험용 호스트의 접근을 종료한다. 운영 앱은 VERCEL_ENV=production에서만 OTP_MODE=production을 허용하며 중계 서버도 OTP_MODE=production으로 전환한다. 운영에서는 양쪽 모두 OTP_PILOT_PHONE 변수를 제거한다. 모드 미설정 시 발송을 차단한다.

1. SOLAPI에 등록 가능한 고정 출구 IP, SMS 권한이 있는 전용 키와 등록 발신번호를 확보한다. 전용 호스트에서 Node 24로 otp-relay.mjs를 실행한다. OTP_RELAY_DB는 전용 영속 파일의 절대경로로 두고 최초에만 --init을 실행한다. TLS 인증서와 개인키 경로 OTP_RELAY_CERT, OTP_RELAY_KEY, SOLAPI_API_KEY, SOLAPI_API_SECRET, SOLAPI_SENDER와 무작위 32바이트 소문자 hex OTP_RELAY_TOKEN을 보호된 서비스 환경에 설정한다. 요청 본문과 헤더를 기록하지 않는다.
2. 앱에는 OTP_RELAY_TOKEN, 별도로 생성한 OTP_HASH_SECRET(32바이트 소문자 hex), OTP_RELAY_URL(HTTPS /v1/otp, 443 또는 8443)을 서버 전용으로 설정한다. 신뢰 가능한 Vercel 요청 헤더를 사용한다. 실패 포함 24시간 10회 중 공개 가입은 최대 8회다. 실제 잔액·발송량 및 남용 방어를 점검한 후 운영한다.
3. 운영과 분리된 실제 Supabase에서 members.sql 적용 여부를 확인하고 otp.sql을 트랜잭션으로 적용한다. 실제 인증 문자 수신, 만료·재전송·실패, Auth와 회원 동시 생성 및 제약 실패 시 롤백, 기존 운영자 로그인과 가입·탈퇴를 검증한다. 운영자 연락처·비밀번호·상태를 시험용으로 변경하지 않는다. 미사용 가입 티켓은 60초 후 만료되고 5분 주기로 제거한다. 발송 제한 해시는 24시간 경과 후 같은 주기로 정리한다.
4. 백업 후 운영 DB에 otp.sql을 한 번 적용하고 앱 전환, 기존 배포 URL 접근 차단, 인증 및 기존 주문 문자 회귀 시험 후 cutover.sql을 별도로 적용한다. 기존 앱으로 복귀할 때는 cutover.sql 주석의 권한 복구를 먼저 수행한다. 구버전에서는 인증이 강제되지 않는다. 장애 시 Auth·회원 연결을 대조하고 일괄 삭제하지 않는다.

## 전용 IPv4 배포

- 중계 서버에 Node 24와 전용 tony-otp 서비스 계정을 준비한다. 서비스 코드 경로는 /opt/tony-otp/otp-relay.mjs 이며 OS 관리자만 수정할 수 있어야 한다. /etc/tony-otp/secrets.env 는 관리자 전용 0600으로 관리한다. EC2 사용자 데이터, 로그, 소스에 비밀값을 넣지 않는다.
- 서버에서만 TLS 키를 만들고 인증서의 IP SAN을 할당한 고정 IPv4와 일치시킨다. /etc/tony-otp/key.pem과 /etc/tony-otp/chain.pem을 systemd 자격 증명으로 읽는다. 앱에는 공개 인증서 DER의 단일 행 base64 값 OTP_RELAY_CERT_DER와 https://고정IPv4:8443/v1/otp 형태의 OTP_RELAY_URL을 등록한다. 개인키는 전송하지 않는다. 인증서 만료 전 갱신과 앱 신뢰 설정 교체를 함께 시험한다.
- tony-otp.service의 StateDirectory와 동일한 /var/lib/tony-otp를 서비스 소유 0700으로 만들고 tony-otp 권한으로 claims.sqlite를 최초 한 번만 초기화한다. 이미 운영 중인 DB를 덮어쓰지 않는다. 시스템 시간이 맞는지 확인한다. 주문용 SMS 환경변수는 중계기에 전달하지 않는다.
- 미사용 시 탄력적 IP도 크레딧을 소진한다. 무료 플랜 만료 또는 잔액 소진 전 대체 발송 경로를 확보한다. IP를 반환하기 전에 SOLAPI에서 해당 키를 폐기하고 등록 IP를 제거한다.
