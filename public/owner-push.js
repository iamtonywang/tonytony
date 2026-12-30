async function reportTest(ticket) {
  if (typeof ticket !== "string" || !ticket || ticket.length > 128) return;
  try {
    await fetch("/api/alerts/push-receipt", {
      method:"POST", headers:{"Content-Type":"text/plain"}, body:ticket,
      credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store",
      redirect:"error", signal:AbortSignal.timeout(3000)
    });
  } catch { /* Diagnostics must never interfere with a notification. */ }
}

self.addEventListener("push", event => {
  let msg;
  try { msg=event.data.json(); } catch { return; }
  const options = {body: msg.body, tag:"store-"+msg.id, icon:"/owner-192.png", badge:"/owner-192.png"};
  if (msg.receipts) options.data = { clicked:msg.receipts.clicked };
  const shown = self.registration.showNotification(msg.title || "TONYWANG", options);
  event.waitUntil(msg.receipts ? shown.then(() => reportTest(msg.receipts.shown)) : shown);
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url=new URL("/admin/alerts",self.location.origin).href;
  const open = self.clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    const inbox=list.find(c=>c.url===url);
    return inbox ? inbox.focus() : self.clients.openWindow(url);
  });
  const ticket = event.notification.data?.clicked;
  event.waitUntil(ticket ? Promise.all([open,reportTest(ticket)]) : open);
});
