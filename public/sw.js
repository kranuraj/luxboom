// LuxBoom service worker: makes the site installable as an app. It doesn't cache anything; pages
// always come fresh from the network, and only a page opened with no connection gets a short note.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>LuxBoom</title><body style="font:16px system-ui;padding:40px 24px;color:#0d0f12"><h1 style="font-size:20px">You\'re offline</h1><p>LuxBoom needs a connection. Check it and try again.</p></body>',
          { headers: { "Content-Type": "text/html; charset=utf-8" } },
        ),
    ),
  );
});

// Alert notifications: a tap opens (or focuses) the stock's chart.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => "focus" in c);
      if (open) return open.navigate(url).then((c) => (c || open).focus());
      return self.clients.openWindow(url);
    }),
  );
});

// Alerts sent while the site or app is closed (Web Push from the alert check).
self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(d.title || "LuxBoom alert", {
      body: d.body || "An alert went off.",
      tag: d.tag,
      icon: "/app-icons/icon-192-bw.png",
      data: { url: d.url || "/" },
    }),
  );
});
