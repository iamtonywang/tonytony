// Only official input forms. Never send a waybill, address or referrer.
const directory = [
  { aliases:["cj대한통운","대한통운","cj택배","cjlogistics"], url:"https://www.cjlogistics.com/ko/tool/parcel/tracking" },
  { aliases:["한진","한진택배","hanjin"], url:"https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillSch.do?mCode=MN038" },
  { aliases:["우체국","우체국택배","우체국소포","우체국등기","epost"], url:"https://trace.epost.go.kr/xtts/servlet/kpl.tts.common.svl.SttSVL" },
  { aliases:["일양","일양로지스","일양택배"], url:"https://www.ilyanglogis.com/m/m_track.asp" },
];

export function carrierPage(carrier:string|null) {
  const key=carrier?.toLowerCase().replace(/\s+/g,"");
  return key ? directory.find(entry=>entry.aliases.includes(key))?.url : undefined;
}
