import { dispatch } from "@/lib/dispatchAlerts";
export const maxDuration = 40;
export async function POST(request:Request){return dispatch(request);}
