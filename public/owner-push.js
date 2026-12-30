self.addEventListener("push", event => {
  let msg;
  try { msg=event.data.json(); } catch { return; }
  event.waitUntil(self.registration.showNotification(msg.title || "TONYWANG", {
    body: msg.body, tag:"store-"+msg.id, icon:"/owner-192.png", badge:"/owner-192.png"
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url=new URL("/admin/alerts",self.location.origin).href;
  event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    const inbox=list.find(c=>c.url===url);
    return inbox ? inbox.focus() : self.clients.openWindow(url);
  }));
});
