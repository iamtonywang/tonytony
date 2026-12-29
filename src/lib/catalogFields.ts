export const skuPattern = /^(nigajun-(00|11|22|44|55|77|88|99)|item-[a-z0-9][a-z0-9-]{0,47})$/;
export const imagePattern = /^\/(?!\/)[a-zA-Z0-9_/-]+\.(webp|png|jpg|jpeg|avif)$/;
export const descriptions = {
  package: "용량 및 포장 단위", maker: "제조업자", seller: "책임판매업자",
  classification: "품목 및 기능성 심사·보고 여부", expiry: "사용기한 및 개봉 후 기간",
  instructions: "사용 방법 및 주의사항", image: "상품 이미지 경로", source: "확인 자료와 기준일 (내부 전용)",
  delivery: "출고 일정 및 배송 조건", returns: "교환·반품 기간과 비용 부담 기준", returnAddress: "회수지 주소",
};
export const charges = { shipping: "기본 배송비", freeAt: "무료배송 기준액", returnFee: "반품비", exchangeFee: "교환비" };
export const descriptionsEn: typeof descriptions = {
  package: "Size and packaging", maker: "Manufacturer", seller: "Responsible distributor",
  classification: "Category and functional cosmetic review or notification", expiry: "Expiration and period after opening",
  instructions: "Directions and precautions", image: "Product image path", source: "Source and verification date (internal)",
  delivery: "Dispatch schedule and shipping terms", returns: "Exchange and return periods and costs", returnAddress: "Return address",
};
export const chargesEn: typeof charges = {
  shipping: "Standard shipping", freeAt: "Free shipping threshold", returnFee: "Return fee", exchangeFee: "Exchange fee",
};
export const checksEn: Record<string,string> = {
  ...descriptionsEn, operations: "Shipping, cancellation and refund readiness", fees: "Shipping, collection and regional rates",
  stock: "Available stock", price: "Valid KRW price", status: "Sale eligibility", payment: "Payment and refund integration",
};
export const checks: Record<string,string> = {
  ...descriptions, operations:"배송·취소·환불 처리 가능 여부", fees: "배송·회수 요금 및 지역 설정", stock: "가용 재고", price: "유효한 원화 가격",
  status: "판매 가능한 상품 상태", payment: "결제 및 환불 연동"
};
export type Terms = Record<string, string | number | Record<string, number>>;
export const policyFields = ["shipping","freeAt","regions","returnFee","exchangeFee","returnAddress","delivery","returns"];
// Populate only from confirmed final packaging and published product assets.
// Never put private evidence or credentials in client-visible content.
export const productLabels: Readonly<Record<string,Readonly<Partial<Record<"package"|"maker"|"seller"|"classification"|"expiry"|"instructions"|"image"|"source",string>>>>> = {
  "nigajun-44": {package:"50mL"},
};
export function matchesLabel(sku:string,data:Terms) {
  const label:Record<string,string|undefined> = productLabels[sku]??{};
  return Object.keys(descriptions).filter(k=>!policyFields.includes(k)).every(k=>label[k]?.trim() && data[k]===label[k]);
}
export function readTerms(form: FormData, language: "en" | "ko" = "ko") {
  const ko = language === "ko";
  const data: Terms = {};
  for (const k of Object.keys(descriptions)) {
    const value = String(form.get(k) ?? "").trim();
    if (value) data[k] = value;
  }
  if (data.image && !imagePattern.test(String(data.image))) throw Error(ko ? "이미지는 /로 시작하는 사이트 내 이미지 경로를 입력하세요." : "Enter a local image path beginning with /.");
  for (const k of Object.keys(charges)) {
    const text = String(form.get(k) ?? "").trim();
    if (!text) continue;
    if (!/^(0|[1-9]\d{0,9})$/.test(text)) throw Error(ko ? "금액은 원 단위 정수로 입력하세요." : "Enter a whole amount in KRW.");
    data[k] = Number(text);
  }
  const regions: Record<string,number> = {};
  for (const row of String(form.get("regions") ?? "").split(/\r?\n/)) {
    if (!row.trim()) continue;
    const found = /^(\d{5})\s+(0|[1-9]\d{0,9})$/.exec(row.trim());
    if (!found || Object.hasOwn(regions,found[1])) throw Error(ko ? "지역별로 중복 없이 우편번호 5자리와 추가비를 공백으로 구분하세요." : "Enter a unique five-digit postal code and a fee separated by a space.");
    regions[found[1]] = Number(found[2]);
  }
  if (Object.keys(regions).length || form.has("noRegions")) data.regions = regions;
  if (Object.keys(regions).length && form.has("noRegions")) throw Error(ko ? "지역 추가비 없음 표시를 해제하세요." : "Clear the no regional charges checkbox.");
  return data;
}
