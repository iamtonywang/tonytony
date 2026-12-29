import Link from "next/link";
import { getLanguage } from "@/lib/languageServer";
import { merchant } from "@/components/sections/Footer/merchant";
import styles from "../policy.module.css";

export async function generateMetadata() {
  return { title: (await getLanguage()) === "ko" ? "이용약관" : "Terms of Use" };
}

export default async function TermsPage() {
  if ((await getLanguage()) === "en") return (
    <article className={styles.article} lang="en">
      <h1>Terms of Use</h1>
      <p className={styles.note}>The store is preparing to open. Delivery schedules, shipping fees and return costs for each product have yet to be confirmed. The ordering and payment terms below apply once a product goes on sale.</p>
      <nav aria-label="On this page">
        <a href="#payment">Orders and payment</a>
        <a href="#returns">Cancellations, returns and refunds</a>
        <a href="#support">Support and disputes</a>
      </nav>
      <section>
        <h2>1. Services and accounts</h2>
        <p>TONYWANG operates this online store directly. You can browse products without signing in. To place or view orders, sign in with your own account.</p>
        <p>To create an account, enter a login ID, password and mobile number. You can update your contact details and default shipping address on <Link href="/mypage">My Page</Link> after confirming your current password.</p>
        <p>Provide accurate information and keep your account and password private. Once all pending transactions are complete, you can close your account on My Page by confirming your current password. Contact customer support if you suspect unauthorized access or need help closing your account.</p>
      </section>
      <section id="payment">
        <h2>2. Orders and payment</h2>
        <ol>
          <li>Select an available item on its product page. Enter the buyer and recipient details, shipping address and quantity.</li>
          <li>Choose a payment method and read the terms and privacy notice. Check the product name, quantity, discount, shipping fee and total. Make any changes before submitting your order.</li>
          <li>Once you receive an order number, proceed to card payment. The order number alone does not confirm card approval.</li>
        </ol>
        <p>If the connection drops while you submit an order, check the result in the same tab first. If the payment window closes, check your <Link href="/mypage?tab=orders">order history</Link>. Do not pay again while confirmation is pending. Contact customer support if the status differs from your card issuer’s records.</p>
      </section>
      <section>
        <h2>3. Delivery and order changes</h2>
        <p>Before ordering, check the product page for dispatch timing, standard shipping, the free shipping threshold and return and exchange fees. Check your postcode surcharge and total at checkout. Regional surcharges may apply even when standard shipping is free.</p>
        <p>We ship to the recipient and address you enter at checkout. Updating your profile does not change the address on an existing order. Include your order number when asking about an address change or delivery delay.</p>
      </section>
      <section id="returns">
        <h2>4. Cancellations and withdrawal from a purchase</h2>
        <p>Open the order on My Page and select an available cancellation or return option. You can also notify customer support by phone or email that you wish to withdraw, including when there is no button or you wish to return only some items.</p>
        <ul>
          <li>You can generally withdraw within 7 days of receiving the written contract terms. If the goods arrive later, the period starts when you receive them.</li>
          <li>If the goods differ from the description, advertising or contract, you can withdraw within 3 months of receiving them and within 30 days of when you knew or could have known of the discrepancy. Both deadlines apply.</li>
          <li>Legal restrictions may apply if, for example, you are responsible for damage to the goods or your use has substantially reduced their value. Damage to packaging solely to inspect the contents does not restrict withdrawal.</li>
        </ul>
      </section>
      <section>
        <h2>5. Return costs and refunds</h2>
        <p>For an exchange, open the order on My Page and send a private exchange inquiry. Check the reply for eligibility, collection instructions and any costs before sending the goods. You can follow collection and replacement or return delivery in the order history. An exchange inquiry does not automatically request a refund or charge a fee. To withdraw from the purchase, tell us directly or use the cancellation or return option.</p>
        <p>You generally pay return costs if you change your mind. The seller pays if the goods differ from the description, advertising or contract. Confirm the collection procedure and return address with customer support before shipping anything. Do not send returns directly to our business address or laboratories.</p>
        <p>Refunds following withdrawal are due within 3 business days of our receiving the returned goods. If the goods have not been supplied, the deadline is 3 business days from withdrawal. The date a refund appears on your statement depends on your card issuer.</p>
        <p>Your <a href="https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1031805835">right of withdrawal under Korean e-commerce law</a> and other statutory rights apply regardless of which actions the site can process automatically.</p>
      </section>
      <section>
        <h2>6. Reviews and inquiries</h2>
        <p>Check the visibility setting before posting a purchase review on the <Link href="/board">Board</Link>. Customer inquiries are private. For an earlier order, select the order number in My Inquiries. Do not post passwords, card numbers or other people’s personal information. We may restrict the visibility of posts that infringe others’ rights or are unrelated to the service.</p>
      </section>
      <section id="support">
        <h2>7. Support and dispute resolution</h2>
        <p>For orders, deliveries or refunds, use <Link href="/board?tab=inquiry">My Inquiries</Link> or contact customer support at <a href={"tel:" + merchant.phone}>{merchant.phone}</a> or <a href={"mailto:" + merchant.support}>{merchant.support}</a>. If a dispute remains unresolved, you can pursue statutory remedies such as consumer dispute mediation.</p>
        <p>Our <Link href="/privacy">Privacy Policy</Link> explains how we use account and order information.</p>
      </section>
    </article>
  );
  return (
    <article className={styles.article} lang="ko">
      <h1>이용약관</h1>
      <p className={styles.note}>현재 판매 준비 중입니다. 상품별 배송 일정과 배송비·반품비는 아직 확정되지 않았습니다. 아래 주문·결제 안내는 판매가 시작된 상품에 적용됩니다.</p>
      <nav aria-label="약관 바로가기">
        <a href="#payment">주문·결제</a>
        <a href="#returns">취소·반품·환불</a>
        <a href="#support">문의와 분쟁 해결</a>
      </nav>
      <section>
        <h2>1. 서비스와 회원 계정</h2>
        <p>{merchant.name}이 직접 운영하는 온라인 쇼핑몰입니다. 상품 정보는 로그인 없이 볼 수 있습니다. 상품 주문과 주문 내역 조회에는 본인 회원 계정이 필요합니다.</p>
        <p>가입할 때 아이디와 비밀번호, 휴대전화번호를 입력합니다. 연락처와 기본 배송지는 <Link href="/mypage">마이페이지</Link>에서 현재 비밀번호를 확인한 뒤 수정할 수 있습니다.</p>
        <p>본인 정보를 정확하게 입력하고 다른 사람에게 계정이나 비밀번호를 알려주지 마세요. 진행 중인 거래가 끝나면 마이페이지에서 현재 비밀번호를 확인하고 탈퇴할 수 있습니다. 계정 도용이 의심되거나 직접 탈퇴하기 어려우시면 고객센터로 연락해 주세요.</p>
      </section>
      <section id="payment">
        <h2>2. 주문과 결제</h2>
        <ol style={{ paddingLeft: "1.35em" }}>
          <li>상품 상세 화면에서 판매 중인 상품을 선택하고 주문자와 수령인 정보, 배송지, 수량을 입력합니다.</li>
          <li>결제수단을 선택하고 약관과 개인정보 안내를 읽어 주세요. 상품명, 수량, 할인액, 배송비, 총 결제금액을 확인한 뒤 내용을 변경하거나 주문을 접수합니다.</li>
          <li>주문번호가 발급되면 카드 결제를 진행합니다. 주문번호만으로는 카드 승인 여부를 알 수 없습니다.</li>
        </ol>
        <p>주문 접수 중 응답이 끊기면 같은 탭에서 접수 결과를 먼저 확인하세요. 결제창이 닫히면 <Link href="/mypage?tab=orders">주문 내역</Link>에서 상태를 확인하세요. 결제 확인 중에는 다시 결제하지 마세요. 카드 승인 내역과 다르면 고객센터로 문의해 주세요.</p>
      </section>
      <section>
        <h2>3. 배송과 주문 변경</h2>
        <p>주문 전에 상품 상세에서 출고 일정, 기본 배송비, 무료배송 기준과 반품비·교환비를 확인하세요. 우편번호에 따른 추가 배송비와 최종 금액은 주문서에서 확인하세요. 기본 배송비가 무료여도 지역 추가비가 적용될 수 있습니다.</p>
        <p>배송은 주문 시 입력한 수령인과 배송지 정보를 기준으로 합니다. 회원정보를 바꿔도 이미 접수된 주문의 배송지는 바뀌지 않습니다. 배송지 수정이나 배송 지연에 관한 문의는 주문번호와 함께 접수해 주세요.</p>
      </section>
      <section id="returns">
        <h2>4. 주문 취소와 청약철회</h2>
        <p>마이페이지의 해당 주문에서 가능한 취소 또는 반품 절차를 선택하세요. 해당 버튼이 없거나 일부 상품만 반품하려는 경우에도 고객센터나 이메일로 청약철회 의사를 알릴 수 있습니다.</p>
        <ul>
          <li>통상 계약 내용을 담은 서면을 받은 날부터 7일 이내에 청약철회할 수 있습니다. 상품이 더 늦게 도착하면 수령일부터 계산합니다.</li>
          <li>표시·광고 또는 계약 내용과 다른 상품을 받았다면 수령일부터 3개월 이내이면서 그 사실을 알았거나 알 수 있었던 날부터 30일 이내에 청약철회할 수 있습니다.</li>
          <li>소비자 책임으로 상품이 훼손되거나 사용으로 가치가 현저히 감소한 경우 등에는 법에서 정한 요건에 따라 제한될 수 있습니다. 내용 확인을 위한 포장 훼손만으로 철회가 제한되지는 않습니다.</li>
        </ul>
      </section>
      <section>
        <h2>5. 반환 비용과 환급</h2>
        <p>교환은 마이페이지 주문 내역에서 해당 주문을 열어 비공개 교환 문의로 접수하세요. 상품을 보내기 전에 답변에서 교환 가능 여부와 회수 절차, 비용 부담을 확인하세요. 회수와 교환품 발송 또는 원상품 반송 진행 상황은 주문 내역에서 확인할 수 있습니다. 교환 문의만으로 환불이 신청되거나 비용이 자동 청구되지는 않습니다. 청약철회를 원하시면 고객센터에 직접 알리거나 취소·반품 기능을 이용하세요.</p>
        <p>단순 변심에 따른 반환 비용은 원칙적으로 소비자가 부담합니다. 상품이 표시·광고 또는 계약 내용과 다르면 판매자가 부담합니다. 사업장 주소나 연구소로 임의 발송하지 마시고 고객센터에서 회수 방법과 반품지를 확인해 주세요.</p>
        <p>청약철회에 따른 환급 기한은 상품을 돌려받은 날부터 3영업일 이내입니다. 상품을 공급하지 않은 경우에는 청약철회일부터 3영업일 이내입니다. 실제 카드 명세 반영 시점은 카드사에 따라 다를 수 있습니다.</p>
        <p>사이트의 자동 처리 범위와 관계없이 <a href="https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1031805835">전자상거래법상 청약철회 권리</a>와 그 밖의 법정 권리는 보장됩니다.</p>
      </section>
      <section>
        <h2>6. 후기와 문의</h2>
        <p><Link href="/board">통합 게시판</Link>에서 구매 후기를 작성할 때는 공개 여부를 확인하세요. 고객 문의는 비공개입니다. 이전 주문에 관한 문의는 ‘내 문의’에서 해당 주문번호를 선택하세요. 게시물에 비밀번호, 카드번호, 다른 사람의 개인정보를 적지 마세요. 타인의 권리를 침해하거나 서비스와 무관한 게시물은 노출이 제한될 수 있습니다.</p>
      </section>
      <section id="support">
        <h2>7. 문의와 분쟁 해결</h2>
        <p>주문, 배송, 환급에 관한 불편 사항은 <Link href="/board?tab=inquiry">내 문의</Link> 또는 고객센터 <a href={"tel:" + merchant.phone}>{merchant.phone}</a> · <a href={"mailto:" + merchant.support}>{merchant.support}</a>로 접수해 주세요. 해결되지 않은 분쟁은 소비자분쟁조정 등 법정 구제 절차를 이용할 수 있습니다.</p>
        <p>계정과 주문에 사용하는 정보는 <Link href="/privacy">개인정보처리방침</Link>에서 확인하세요.</p>
      </section>
    </article>
  );
}
