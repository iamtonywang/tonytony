// Push-only worker. Activate fixes even if an admin page stays open.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));

async function reportTest(ticket) {
  if (typeof ticket !== "string" || !ticket || ticket.length > 128) return;
  // Retry only the same signed receipt, never the notification itself.
  for (let attempt=0; attempt<2; attempt++) {
    try {
      const response=await fetch("/api/alerts/push-receipt", {
        method:"POST", headers:{"Content-Type":"text/plain"}, body:ticket,
        credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store",
        redirect:"error", signal:AbortSignal.timeout(5000)
      });
      if (response.status<500) return;
    } catch { /* No dependency on connectivity for display. */ }
  }
}

self.addEventListener("push", event => {
  let msg;
  try { msg=event.data.json(); } catch { return; }
  const options = {body: msg.body, tag:"store-"+msg.id, icon:"/owner-192.png", badge:"/owner-192.png"};
  if (msg.receipts) options.data = { clicked:msg.receipts.clicked };
  const shown = Promise.resolve().then(() => self.registration.showNotification(msg.title || "TONYWANG", options));
  if (!msg.receipts) {
    event.waitUntil(shown);
    return;
  }
  event.waitUntil(Promise.all([
    reportTest(msg.receipts.received),
    shown.then(() => reportTest(msg.receipts.shown), async error => {
      await reportTest(msg.receipts.failed);
      throw error;
    })
  ]));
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
