import { merchant } from "@/components/sections/Footer/merchant";
import { getLanguage } from "@/lib/languageServer";
import styles from "../policy.module.css";

export async function generateMetadata() {
  return { title: (await getLanguage()) === "ko" ? "개인정보처리방침" : "Privacy Policy" };
}

export default async function PrivacyPage() {
  if ((await getLanguage()) === "en") return (
    <article className={styles.article} lang="en">
      <h1>Privacy Policy</h1>
      <p className={styles.note}>This notice covers TONYWANG member services and the ordering features we are preparing to launch. We are still confirming details of outsourced payment and delivery processing and international data transfers.</p>
      <nav aria-label="On this page">
        <a href="#collection">Information we use</a>
        <a href="#storage">Cookies and visits</a>
        <a href="#retention">Retention and deletion</a>
        <a href="#providers">External services</a>
        <a href="#rights">Your rights</a>
      </nav>
      <section id="collection">
        <h2>1. What information do we use and why?</h2>
        <ul>
          <li>Registration requires a login ID, password and mobile number. SOLAPI sends a verification code to your mobile number when you register, change your number, recover your login ID, or reset or change your password. We check for duplicate accounts using the ID and phone number. An internal identifier derived from your login ID and your password are used for sign-in and identity verification.</li>
          <li>We use the name, contact email, postal code and address you optionally provide to manage your profile and fill in order details. Your contact email is separate from your login ID.</li>
          <li>We use board posts, ratings, timestamps and author identifiers to publish reviews and answer inquiries. Other visitors can read public reviews. Inquiries about previous orders link to the order number you select.</li>
        </ul>
        <h3>Orders and delivery</h3>
        <ul>
          <li>Orders require the buyer’s phone number and the recipient’s name, phone number, email, postal code and address. We use the buyer’s name and email and additional address details if provided. Make sure you have permission to provide another person’s delivery information.</li>
          <li>We use order numbers, products, quantities, payment methods, amounts, transaction identifiers, tracking details and records of cancellations, returns and refunds to fulfill and verify orders. Profile updates do not automatically change information on earlier orders.</li>
        </ul>
        <p>Without the required information, you may be unable to use the relevant account or purchase features. You can browse products without supplying optional details.</p>
      </section>
      <section id="storage">
        <h2>2. Cookies and visits</h2>
        <p>Additional traffic statistics count page and product views by day, referring channel, campaign medium, approximate country and device class. These counters do not store full URLs, IP addresses, advertising IDs or browser identifiers.</p>
        <p>Optional traffic attribution uses <code>tonytony_source_v1</code> for 30 minutes to remember a channel category. If you agree, we count sign-ups by channel and associate the category with an order reference to measure approvals and refunds. The association is kept with the order record. Declining does not affect shopping. Use the setting below the footer to stop future attribution. You may contact us about earlier associations.</p>
        <p>We use authentication cookies to keep you signed in and a separate cookie for visit statistics. Visit records include the date, time, sign-in status and either a member identifier when signed in or a visitor identifier when signed out.</p>
        <p>When you switch languages, the <code>store_language</code> cookie remembers your English or Korean preference for up to 365 days.</p>
        <p>The statistics cookie, <code>tonytony_visitor_token</code>, lasts up to 400 days from issue. This duration applies only to the browser cookie. We are still confirming how long the server retains visit records.</p>
        <p>To prevent duplicate orders, we store a request identifier for each product in the browser tab’s session storage. We remove the identifier when the site confirms the order number.</p>
        <p>You can block or delete cookies and site data in your browser’s privacy settings. Blocking authentication cookies may prevent you from staying signed in. If you clear stored data while ordering, check My Page to see whether your order went through.</p>
      </section>
      <section id="retention">
        <h2>3. Retention and deletion</h2>
        <p>When you close your account on My Page, we disable sign-in, remove your profile and contact details from your membership record and replace your login ID. If sign-out or the reset of authentication details does not complete, we check the result and retry outstanding credential cleanup. The internal account reference remains linked to existing records.</p>
        <p>Closing an account does not automatically delete orders, payment and delivery records, reviews, inquiries or audit logs. If a post contains personal information, you can ask customer support for help with deletion before closing your account.</p>
        <p>Under <a href="https://www.law.go.kr/lsLawLinkInfo.do?chrClsCd=010202&lsJoLnkSeq=1020398651">Article 21 of the Personal Information Protection Act</a>, information no longer needed for its intended purpose must be destroyed without delay. After account closure, transaction records required by law and information needed to identify the parties must be stored separately from other information. Retention periods for other account and support records and the actual destruction procedures are still being confirmed.</p>
        <p><a href="https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1018638379">Record retention periods under the Enforcement Decree of Korea’s e-commerce law</a></p>
        <ul>
          <li>Contracts and withdrawals, payments and supply of goods — 5 years each</li>
          <li>Consumer complaints and dispute resolution — 3 years</li>
          <li>Product representations and advertising — 6 months</li>
        </ul>
        <p>Electronic records must be deleted irreversibly. Paper records, if any, must be shredded or incinerated.</p>
      </section>
      <section id="providers">
        <h2>4. External services and data processing</h2>
        <ul>
          <li>We use Vercel for hosting and server requests, and Supabase for member authentication and data storage.</li>
          <li>Our relay on AWS in Seoul passes your mobile number and code to SOLAPI for SMS delivery. Codes expire after 3 minutes. Every 5 minutes, a cleanup job removes delivery queue records older than 1 minute and verification request records older than 24 hours. The relay checks for duplicate requests using delivery IDs and timestamps for 24 hours.</li>
          <li>Your browser may connect directly to Google Fonts and jsDelivr to load fonts.</li>
          <li>Choosing postal code lookup at checkout or in your profile opens Kakao’s postcode service, formerly Daum Postcode, in a new window. That service processes the search terms. You enter additional address details on this site.</li>
          <li>The card payment feature under preparation is configured to send the order number, order name, amount and customer identifier to the Toss Payments checkout window.</li>
        </ul>
        <p>The recipients and scope of payment and delivery processing must be confirmed against the contracts and actual processing environment. The same applies to whether data is processed abroad and, if so, the destination countries, timing, methods and retention periods. Sharing personal information with third parties requires a legal basis such as consent.</p>
      </section>
      <section>
        <h2>5. Safeguards</h2>
        <p>We verify your identity again using your current password when you edit your profile. Only you and authorized staff can access your orders and private inquiries. Sign out after using a shared device.</p>
      </section>
      <section id="rights">
        <h2>6. Your rights and complaints</h2>
        <p>View and edit your details on My Page. You, your legal representative or an authorized agent may request access, correction, deletion, suspension of processing, withdrawal of consent or account closure. We must verify identity or authority to act. Legal retention requirements may limit deletion.</p>
        <p>Privacy officer · <a href={"mailto:" + merchant.privacyEmail}>{merchant.privacyEmail}</a></p>
        <details><summary>Privacy officer’s name in Korean</summary><p lang="ko">{merchant.privacyOfficer}</p></details>
        <p>Customer support <a href={"tel:" + merchant.phone}>{merchant.phone}</a> · <a href={"mailto:" + merchant.support}>{merchant.support}</a></p>
      </section>
    </article>
  );
  return (
    <article className={styles.article} lang="ko">
      <h1>개인정보처리방침</h1>
      <p className={styles.note}>{merchant.name}의 회원 서비스와 판매 준비 중인 주문 기능에 대한 안내입니다. 결제·배송 위탁과 국외 이전에 관한 세부 조건은 확인 중입니다.</p>
      <nav aria-label="개인정보처리방침 바로가기">
        <a href="#collection">처리 항목</a>
        <a href="#storage">쿠키와 방문 기록</a>
        <a href="#retention">보관과 파기</a>
        <a href="#providers">외부 서비스</a>
        <a href="#rights">권리 행사</a>
      </nav>
      <section id="collection">
        <h2>1. 어떤 정보를 왜 사용하나요?</h2>
        <ul>
          <li>가입에 필요한 항목은 아이디, 비밀번호, 휴대전화번호입니다. 회원가입, 휴대전화번호 변경, 아이디 찾기, 비밀번호 재설정 및 변경 시 솔라피를 통해 해당 번호로 인증 문자를 보냅니다. 아이디와 전화번호로 중복 가입을 확인합니다. 아이디를 변환한 내부 인증용 식별자와 비밀번호로 로그인과 본인 확인을 처리합니다.</li>
          <li>회원이 추가로 입력한 이름, 연락 이메일, 우편번호와 주소는 회원정보 관리 및 주문 정보 입력에 사용합니다. 연락 이메일은 로그인 아이디와 별개입니다.</li>
          <li>게시판에 입력한 내용, 평점, 작성 일시와 작성자 식별정보를 후기 게시 및 문의 답변에 사용합니다. 공개로 작성한 후기는 다른 방문자도 읽을 수 있습니다. 이전 주문에 대한 문의에는 선택한 주문번호가 연결됩니다.</li>
        </ul>
        <h3>상품 주문과 배송에 사용하는 정보</h3>
        <ul>
          <li>주문 시 주문자 전화번호, 수령인의 이름·전화번호·이메일과 우편번호·주소가 필요합니다. 주문자 이름과 이메일, 상세주소는 입력한 경우에 사용합니다. 다른 사람의 수령 정보를 입력할 때는 제공 권한을 확인해 주세요.</li>
          <li>주문번호, 상품, 수량, 결제수단·금액·거래 식별정보, 운송장 정보, 취소·반품·환급 내역은 주문 이행과 거래 확인에 사용합니다. 회원정보를 바꿔도 이전 주문에 기록된 정보는 자동 변경되지 않습니다.</li>
        </ul>
        <p>회원 서비스와 구매에 필요한 정보를 제공하지 않으면 해당 기능을 이용하기 어렵습니다. 선택 정보를 입력하지 않아도 상품을 둘러볼 수 있습니다.</p>
      </section>
      <section id="storage">
        <h2>2. 쿠키와 방문 기록</h2>
        <p>추가 유입 통계는 날짜, 유입 채널, 캠페인 유형, 추정 국가와 기기 유형별로 화면·상품 조회수를 집계합니다. 이 집계표에는 전체 주소, IP 주소, 광고 식별자나 브라우저 식별자를 저장하지 않습니다.</p>
        <p>선택 사항인 유입 경로 분석에 동의하면 <code>tonytony_source_v1</code> 쿠키에 채널 분류를 30분간 저장합니다. 가입은 채널별 건수만 세고, 주문은 승인액과 환불액 분석을 위해 주문 식별값에 채널을 연결해 해당 주문 기록과 함께 보관합니다. 거절해도 구매할 수 있으며 하단의 유입 경로 분석 설정에서 이후 연결을 중단할 수 있습니다. 이전 연결 정보는 개인정보 담당자에게 문의해 주세요.</p>
        <p>로그인 유지를 위한 인증 쿠키와 방문 통계를 위한 별도의 쿠키를 사용합니다. 방문 기록에는 날짜와 시각, 로그인 여부, 로그인한 경우 회원 식별값, 비로그인 상태에서는 방문 식별값이 사용됩니다.</p>
        <p>언어를 전환하면 <code>store_language</code> 쿠키에 선택한 한국어 또는 영어 설정을 최대 365일 동안 저장합니다.</p>
        <p>방문 통계 쿠키의 이름은 <code>tonytony_visitor_token</code>이며 유효기간은 발급일부터 최대 400일입니다. 이 기간은 브라우저의 쿠키에만 적용됩니다. 방문 기록의 서버 보관기간은 확인 중입니다.</p>
        <p>주문 접수의 중복을 방지하기 위해 상품별 요청 식별값을 브라우저 탭의 세션 저장소에 보관합니다. 사이트에서 주문번호를 확인하면 해당 식별값을 삭제합니다.</p>
        <p>브라우저의 개인정보 설정에서 쿠키와 사이트 데이터를 차단하거나 삭제할 수 있습니다. 인증 쿠키가 차단되면 로그인이 유지되지 않을 수 있습니다. 주문 중에 저장 데이터를 지운 경우에는 마이페이지에서 접수 여부를 확인하세요.</p>
      </section>
      <section id="retention">
        <h2>3. 보관과 파기</h2>
        <p>마이페이지에서 탈퇴하면 로그인을 차단하고 회원 프로필과 회원정보에 등록한 연락처를 삭제하며 로그인 아이디를 임의 식별값으로 변경합니다. 로그아웃과 인증 정보 변경 결과를 확인하고 인증 정리가 끝나지 않은 건은 재처리합니다. 기존 기록을 연결하는 내부 계정 식별값은 남습니다.</p>
        <p>탈퇴만으로 주문·결제·배송 기록, 후기·문의, 감사 기록이 자동 삭제되지는 않습니다. 게시글에 개인정보가 포함된 경우 탈퇴 전 고객센터에 삭제를 요청할 수 있습니다.</p>
        <p>처리 목적을 달성해 불필요해진 정보는 <a href="https://www.law.go.kr/lsLawLinkInfo.do?chrClsCd=010202&lsJoLnkSeq=1020398651">개인정보 보호법 제21조</a>에 따라 지체 없이 파기해야 합니다. 탈퇴하더라도 법령에 따라 보존할 거래기록과 거래 당사자 식별에 필요한 정보는 다른 정보와 분리해 보관해야 합니다. 법정 보존 대상 외의 회원·상담 정보 보관기간과 실제 파기 절차는 확인 중입니다.</p>
        <p><a href="https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1018638379">전자상거래법 시행령에 따른 거래기록 보존기간</a></p>
        <ul>
          <li>계약·청약철회, 대금결제·상품 공급 기록은 각각 5년</li>
          <li>소비자 불만·분쟁 처리 기록은 3년</li>
          <li>표시·광고 기록은 6개월</li>
        </ul>
        <p>전자 자료는 복원할 수 없는 방법으로 삭제하고, 종이 자료가 있으면 파쇄 또는 소각하는 것이 파기 기준입니다.</p>
      </section>
      <section id="providers">
        <h2>4. 외부 서비스와 정보 처리</h2>
        <ul>
          <li>Vercel은 사이트 호스팅과 서버 요청 처리에, Supabase는 회원 인증과 데이터 저장에 사용합니다.</li>
          <li>AWS 서울 리전의 중계 서버를 통해 휴대전화번호와 인증번호를 솔라피에 전달하여 문자를 발송합니다. 인증번호는 3분간 유효합니다. 5분마다 발송 대기열에서 생성 후 1분이 지난 기록을, 인증 요청 목록에서 24시간이 지난 기록을 삭제합니다. 중계 서버에서는 발송 식별값과 시각으로 24시간 동안 중복 요청을 확인합니다.</li>
          <li>사이트 글꼴을 불러오는 과정에서 브라우저가 Google Fonts와 jsDelivr에 직접 연결될 수 있습니다.</li>
          <li>주문서나 회원정보에서 우편번호 찾기를 선택하면 카카오 우편번호 서비스(기존 다음 우편번호)가 새 창에서 열립니다. 검색어는 해당 서비스에서 처리하며 상세주소는 쇼핑몰에서 입력합니다.</li>
          <li>판매 준비 중인 카드 결제 기능은 토스페이먼츠 결제창에 주문번호, 주문명, 금액, 고객 식별값을 전달하도록 구성되어 있습니다.</li>
        </ul>
        <p>결제·배송에 필요한 정보의 수신자와 처리 범위, 국외 처리 여부 및 해당 시 이전 국가·시점·방법·보관기간은 계약 및 실제 처리 환경을 기준으로 확인해야 합니다. 개인정보의 제3자 제공에는 동의 등 법령상 근거가 필요합니다.</p>
      </section>
      <section>
        <h2>5. 보호 조치</h2>
        <p>회원정보를 수정할 때 현재 비밀번호로 본인을 다시 확인합니다. 주문과 개인 문의는 본인과 권한이 있는 담당자가 조회할 수 있도록 접근을 제한합니다. 공용 기기에서는 사용 후 로그아웃해 주세요.</p>
      </section>
      <section id="rights">
        <h2>6. 권리 행사와 고충 접수</h2>
        <p>마이페이지에서 회원정보를 확인하고 수정할 수 있습니다. 본인, 법정대리인 또는 정당한 대리인은 개인정보 열람·정정·삭제, 처리정지, 동의 철회 및 회원 탈퇴를 요청할 수 있습니다. 본인이나 대리 권한 확인이 필요하며 법정 보관 대상 정보의 삭제는 제한될 수 있습니다.</p>
        <p>개인정보 보호책임자 {merchant.privacyOfficer} · <a href={"mailto:" + merchant.privacyEmail}>{merchant.privacyEmail}</a></p>
        <p>고객센터 <a href={"tel:" + merchant.phone}>{merchant.phone}</a> · <a href={"mailto:" + merchant.support}>{merchant.support}</a></p>
      </section>
    </article>
  );
}
