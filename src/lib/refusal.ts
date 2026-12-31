export const refusalLabels={
  window:["Request period passed","신청 기간 경과"],
  evidence:["Additional information needed","추가 자료 필요"],
  condition:["Return conditions not met","반품 조건 미충족"],
  support:["Contact customer support","고객지원 문의 필요"]
};
export function refusalText(value:string,ko:boolean){
  const match=/^\[customer:(window|evidence|condition|support)\]([\s\S]*)$/.exec(value);
  return match?refusalLabels[match[1] as keyof typeof refusalLabels][ko?1:0]+match[2]:value;
}
