import {redirect} from "next/navigation";
import {getAdminSession} from "../_server/getAdminSession";
import InboxView from "./InboxView";

export const metadata = {manifest:"/owner.webmanifest", appleWebApp:{capable:true,title:"TONYWANG"}};
export default async function Alerts(){
  if(!(await getAdminSession()).isAdmin) redirect("/");
  return <InboxView/>;
}
