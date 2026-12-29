"use client";

import { useLanguage } from "@/lib/language";

import styles from "./PurchasePageClient.module.css";
import PostcodeLookup from "@/components/PostcodeLookup";

type Props = {
  zipcode: string;
  address1: string;
  address2: string;
  onDetail: (value: string) => void;
  onLookupResult: (zipcode: string, address1: string) => void;
  matched: boolean;
  disabled: boolean;
};

export default function AddressSection({ zipcode, address1, address2, onDetail, onLookupResult, matched, disabled }: Props) {
  const ko = useLanguage() === "ko";
  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{ko ? "배송지" : "Address"}</h2>
      <p style={{fontSize:14, lineHeight:1.6, marginBottom:12}}>
        {matched ? (ko ? "선택한 우편번호로 배송비가 계산됩니다." : "Shipping is based on the selected postal code.") :
          zipcode ? (ko ? "배송비 확인을 위해 우편번호 찾기에서 기본 배송지를 다시 선택하세요." : "Select your saved address again using postal code lookup to calculate shipping.") :
          (ko ? "우편번호 찾기에서 배송지를 선택하세요." : "Select a shipping address using postal code lookup.")}
      </p>
      <div className={styles.formRow}>
        <div className={styles.postalFields}>
          <label className={styles.field}>
            {ko ? "우편번호" : "Postal code"}
            <input value={zipcode} readOnly />
          </label>
          <div className={styles.fieldButtonWrap}>
            <PostcodeLookup onSelect={onLookupResult} disabled={disabled} />
          </div>
          <label className={styles.field}>
            {ko ? "기본 주소" : "Street address"}
            <textarea value={address1} readOnly className={styles.addressTextarea} rows={2} />
          </label>
        </div>
      </div>
      <div className={styles.formRow}>
        <label className={styles.centeredText}>
          {ko ? "상세 주소 (동·호수 등)" : "Apartment or unit"}
          <input value={address2} readOnly={!address1} autoComplete="address-line2" maxLength={250}
            onChange={(e) => onDetail(e.target.value)} />
        </label>
      </div>
    </section>
  );
}

