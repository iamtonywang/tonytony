// Single-operator mode has no online staff assignment endpoint.
export function POST() {
  return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
}
