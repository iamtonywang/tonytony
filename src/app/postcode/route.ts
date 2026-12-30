// Separate browsing context so the provider never needs a handle to the order or password form.
function page(ko: boolean) { return `<!doctype html><html lang="${ko ? "ko" : "en"}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${ko ? "우편번호 찾기 · TONY WANG" : "Find postcode · TONY WANG"}</title>
<style>@font-face{font-family:'El Messiri';src:url('/fonts/el-messiri-latin-v25.woff2') format('woff2');font-weight:400 700;font-display:swap}body{margin:0;font:16px/1.5 'El Messiri',sans-serif;background:#5f5f5f;color:#fff}main{display:flex;flex-direction:column;height:100vh;height:100dvh}p{margin:12px}#mount{flex:1;min-height:0}</style></head>
<body><main><p role="status" id="status">${ko ? "우편번호 검색을 준비하고 있습니다." : "Preparing address search."}</p><div id="mount"></div></main>
<script>
(() => {
  const status = document.getElementById("status");
  const token = location.hash.slice(1);
  history.replaceState(null, "", location.pathname);
  if (!/^[a-f0-9-]{36}$/.test(token) || !window.BroadcastChannel) {
    status.textContent = "${ko ? "주문서 또는 회원정보 화면에서 우편번호 찾기를 다시 선택하세요." : "Reopen postcode search from checkout or your profile."}";
    return;
  }
  const channel = new BroadcastChannel("postcode-" + token);
  let done = false;
  function finish(value) {
    if (done) return;
    done = true;
    channel.postMessage(value);
    channel.close();
    window.close();
    status.textContent = "${ko ? "검색창을 닫고 이전 화면을 확인해 주세요." : "Close this window and return to the previous page."}";
    document.getElementById("mount").hidden = true;
  }
  channel.onmessage = () => finish({type:"cancel"});
  window.addEventListener("pagehide", () => finish({type:"cancel"}), {once:true});
  channel.postMessage({type:"ready"});
  const script = document.createElement("script");
  const timeout = setTimeout(() => finish({type:"error"}), 15000);
  script.src = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
  script.onerror = () => finish({type:"error"});
  script.onload = () => {
    if (done) return;
    clearTimeout(timeout);
    try {
      status.textContent = "${ko ? "도로명·지번·건물명을 검색하세요. 동·호수는 이전 화면에서 입력합니다." : "Search by street, lot number or building. Enter unit details on the previous page."}";
      new kakao.Postcode({
        width:"100%", height:"100%",
        oncomplete: ({zonecode,address}) => finish({type:"address",zonecode,address})
      }).embed(document.getElementById("mount"));
    } catch { finish({type:"error"}); }
  };
  document.head.appendChild(script);
})();
</script></body></html>`;

}

export function GET(request: Request) {
  const ko = /(?:^|;\s*)store_language=ko(?:;|$)/.test(request?.headers?.get("cookie") ?? "");
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const policy = [
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
    "font-src 'self'", "connect-src 'none'", "object-src 'none'", "worker-src 'none'",
    "script-src 'nonce-" + nonce + "' https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js",
    "frame-src https://postcode.map.kakao.com", "style-src 'unsafe-inline'", "upgrade-insecure-requests"
  ].join("; ");
  return new Response(page(ko).replace("<script>", '<script nonce="' + nonce + '">'), {headers:{
    "Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-store",
    "Referrer-Policy":"no-referrer", "X-Robots-Tag":"noindex",
    "Content-Security-Policy":policy
  }});
}
