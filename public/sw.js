// Shows alerts for new orders on the owner's and staff's computers. It does not store or change any pages.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let n = {};
  try { n = e.data.json(); } catch { /* shown without details */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(n.title || "Kashmir Expertise", { body: n.body || "", tag: `notice-${n.id}`, data: { link: n.link || "/admin" } }),
    self.clients.matchAll({ type: "window" }).then((all) => all.forEach((c) => c.postMessage("notice"))),
  ]));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.link, self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(async (all) => {
    const tab = all.find((c) => new URL(c.url).pathname.startsWith("/admin"));
    if (tab) try { await tab.focus(); return await tab.navigate(url.href); } catch { /* open a new tab instead */ }
    return self.clients.openWindow(url.href);
  }));
});
