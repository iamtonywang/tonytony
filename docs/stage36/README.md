# 국내 고정 IPv4 문자 릴레이 배포 준비

대상은 [기존 단일 프로세스](../stage34/relay.mjs)와 전용 Linux 서버다. 운영 연결은 아래 검사가 끝날 때까지 꺼 둔다. 서버·회선·문자 비용 및 쇼핑몰 호스팅의 상업 이용 조건은 별도 확인한다.

## 1. 오프라인 패키지

저장소 루트에서 Node 24.12 이상 24.x로 실행한다. 시험용 인증서는 Windows의 PowerShell 7 또는 Linux의 OpenSSL로 임시 생성한다. 시험은 외부 발송 없이 진행한다.

```sh
node --test docs/stage36/verify.test.mjs tests/alert-sms.test.mjs
node docs/stage36/prepare.mjs sms-release
```

새 경로만 허용한다. 출력한 SHA256SUMS 지문을 별도 신뢰 경로로 전달한다. 기존 릴레이 본문이 바뀌면 검토 후 고정 지문을 갱신한다. 서버에는 생성한 네 파일만 안전하게 전송한다. 소스 저장소, 사이트 환경 파일, 회원 DB는 복사하지 않는다.

## 2. 서버 조건과 설치

- 전용 Linux, systemd 252 이상, cgroup v2와 BPF 바인딩 제한 지원, 시간 동기화, 보안 패치된 Node 24.12 이상 24.x가 /usr/bin/node에 필요하다. 루트 소유 실행 파일과 일반 디렉터리만 사용한다. [systemd 자격 증명](https://man7.org/linux/man-pages/man5/systemd.exec.5.html)과 [소켓 바인딩 제한](https://man7.org/linux/man-pages/man5/systemd.resource-control.5.html)을 지원하지 않으면 중단한다.
- 인프라에서 SOLAPI로 나가는 국내 고정 공인 IPv4를 확인해 해당 주소만 발송 키에 허용한다. DNS의 IPv4 우선 설정만으로 고정 출구가 보장되지 않는다. 외부 IPv6 우회 출구를 막고 DNS·시각 동기화와 필요한 HTTPS 통신만 허용한다.
- 전용 도메인에서 외부 TCP 443만 내부 TLS 8443으로 전달한다. 8443 직접 접근은 차단한다. 본문·서명·요청 헤더 기록을 끄고 네트워크에서 요청량을 제한한다. 시크릿이나 전화번호를 로그, 명령줄, 유닛에 넣지 않는다.

서버의 신뢰된 릴리스 디렉터리에서 첫 설치 시 아래 단계를 나누어 실행한다. SHA256SUMS 자체를 별도 전달받은 지문과 확인한 후에만 계속한다. 오류·경고·기존 계정 충돌이 있으면 중단한다.

```sh
sha256sum SHA256SUMS
sha256sum --check --strict SHA256SUMS
/usr/bin/node -v
systemctl --version
sudo groupadd --system tony-sms
sudo useradd --system --gid tony-sms --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin tony-sms
sudo install -d -o root -g root -m 0755 /opt/tony-sms
sudo install -m 0644 -o root -g root relay.mjs runtime.mjs /opt/tony-sms/
sudo install -m 0644 -o root -g root tony-sms.service /etc/systemd/system/
sudo install -d -o root -g root -m 0700 /etc/tony-sms
sudo install -d -o tony-sms -g tony-sms -m 0700 /var/lib/tony-sms
sudo systemd-analyze verify /etc/systemd/system/tony-sms.service
```

비밀 관리 도구로 /etc/tony-sms 아래에 root 전용 0600 일반 파일 3개를 배치한다. 연결된 파일이나 심볼릭 링크는 사용하지 않는다.

- `chain.pem`은 전용 도메인 SAN을 포함한 공개 신뢰 서버 인증서와 중간 인증서 순서, `key.pem`은 이에 대응하는 비대화식 개인키다.
- `config.json`은 UTF-8 BOM 없는 JSON 객체다. 문자열 6개만 허용한다. `RELAY_HOST`는 소문자 도메인만, `SMS_RELAY_TOKEN`은 전용 난수 32바이트를 소문자 hex 64자로 변환한 값이다. `SOLAPI_API_KEY`와 `SOLAPI_API_SECRET`은 문자 발송 전용, `SOLAPI_SENDER`는 등록한 발신번호 숫자, `ALERT_PHONE`은 소유자 수신번호 한 개(+8210 뒤 숫자 8자리)다.

영구 디스크가 정상 마운트되고 과거 발송 이력이 **전혀 없는 최초 설치에서만** 아래 초기화를 한 번 실행한다. 재설치·장애 복구 시 이전 claims.sqlite와 관련 파일을 복구하고 초기화를 생략한다.

```sh
sudo -u tony-sms /usr/bin/node /opt/tony-sms/runtime.mjs --init
```

## 3. 발송 없는 기동 검증

```sh
sudo systemctl daemon-reload
sudo systemctl start tony-sms.service
sudo systemctl is-active tony-sms.service
sudo systemd-analyze security tony-sms.service
```

ExecStartPre가 서비스 계정으로 권한, 인증서와 키 일치, 호스트명, 유효기간, 설정, SQLite 무결성과 스키마를 검사한다. 실패 시 권한을 넓히거나 DB를 지우지 말고 원인을 확인한다. 별도 외부 환경에서 아래 예시 도메인을 실제 호스트로 교체하여 인증서 체인과 응답을 확인한다. 서명 없는 요청은 발송 선점 전에 403으로 끝나야 한다. 인증서 검사 생략이나 리디렉션 추적은 금지한다.

```sh
curl --max-time 10 -sS -o /dev/null -w '%{http_code}\n' -H 'Content-Type: application/json' --data-binary '{}' https://sms.example.org/v1/sms
```

직접 8443 접근 차단, 403 및 서비스 유지 확인 후 `sudo systemctl enable tony-sms.service`로 부팅 시 시작을 설정한다. 이 검사는 SOLAPI 인증·접수·휴대전화 수신을 검증하지 않는다.

## 4. 연결과 복구

1. 관리자 SMS 설정을 끄고 대기·처리 중인 작업을 확인한다. Production에만 `SMS_RELAY_URL`(https://전용도메인/v1/sms 형식)과 동일한 `SMS_RELAY_TOKEN`을 적용한 뒤 재배포한다. 쇼핑몰에 SOLAPI 직접 발송용 키와 수신번호를 두지 않는다. 직접 발송 설정이 남은 상태로 릴레이 두 값을 모두 제거하면 직접 발송이 선택될 수 있다.
2. 비용과 실제 수신 확인을 승인받은 경우만 관리자에서 SMS를 켜고 시험 1건을 보낸다. 활성화 중 실제 구매 요청도 발송 대상이다. 관리자 상태, SOLAPI 처리 결과, 단말 수신을 각각 확인한다. 불명확한 요청은 재전송하지 않는다. 기존 제한은 시간당 60건, 시험은 5분당 1건이다.
3. 갱신·복구 전 SMS를 끄고 대기열과 처리 중 작업을 대조한다. 서비스를 중지한 상태에서 /var/lib/tony-sms 전체를 부속 파일까지 암호화 백업한다. 이전 실행 파일·유닛·자격 증명 버전과 최신 선점 기록을 유지한다. 인증서 교체 후에도 재시작과 외부 검증이 필요하다.
4. 장애 시 단일 인스턴스만 유지한다. 이전 검증본과 설정을 복구하고 daemon-reload 후 3단계를 반복한다. DB 유실·오래된 백업·시간 초과는 SOLAPI 이력과 작업 ID를 대조하기 전까지 발송을 중단한다. 빈 DB로 교체하거나 선점 기록을 삭제하지 않는다.
