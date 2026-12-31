import Recovery from "./Recovery";
export default async function Page({searchParams}:{searchParams:Promise<{change?:string}>}){
  return <Recovery change={(await searchParams).change==="1"}/>;
}
