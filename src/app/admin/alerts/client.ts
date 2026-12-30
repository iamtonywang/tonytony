export async function action<T>(action:string, args:object={}) {
  const res=await fetch("/api/admin/alerts",{method:"POST",cache:"no-store",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...args}),
    signal:AbortSignal.timeout(12000)});
  if(!res.ok) throw new Error(res.status===429?"rate-limit":"Request failed");
  return await res.json() as T;
}
export const changed = "store-alert-count";
