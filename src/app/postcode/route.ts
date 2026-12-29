// Separate browsing context so the provider never needs a handle to the order or password form.
const page = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>우편번호 찾기 · TONY WANG</title>
<style>body{margin:0;font:16px/1.5 system-ui;color:#222}main{display:flex;flex-direction:column;height:100vh;height:100dvh}p{margin:12px}#mount{flex:1;min-height:0}</style></head>
<body><main><p role="status" id="status">우편번호 검색을 준비하고 있습니다.</p><div id="mount"></div></main>
<script>
(() => {
  const status = document.getElementById("status");
  const token = location.hash.slice(1);
  history.replaceState(null, "", location.pathname);
  if (!/^[a-f0-9-]{36}$/.test(token) || !window.BroadcastChannel) {
    status.textContent = "주문서 또는 회원정보 화면에서 우편번호 찾기를 다시 선택하세요.";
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
    status.textContent = "검색창을 닫고 이전 화면을 확인해 주세요.";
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
      status.textContent = "도로명·지번·건물명을 검색하세요. 동·호수는 이전 화면에서 입력합니다.";
      new kakao.Postcode({
        width:"100%", height:"100%",
        oncomplete: ({zonecode,address}) => finish({type:"address",zonecode,address})
      }).embed(document.getElementById("mount"));
    } catch { finish({type:"error"}); }
  };
  document.head.appendChild(script);
})();
</script></body></html>`;

export function GET() {
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const policy = [
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
    "connect-src 'none'", "object-src 'none'", "worker-src 'none'",
    "script-src 'nonce-" + nonce + "' https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js",
    "frame-src https://postcode.map.kakao.com", "style-src 'unsafe-inline'", "upgrade-insecure-requests"
  ].join("; ");
  return new Response(page.replace("<script>", '<script nonce="' + nonce + '">'), {headers:{
    "Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-store",
    "Referrer-Policy":"no-referrer", "X-Robots-Tag":"noindex",
    "Content-Security-Policy":policy
  }});
}
