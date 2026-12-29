// Service worker mínimo: hace que el sitio se pueda instalar como app y abra aunque no haya señal.
// Nunca guarda datos de la base ni de pagos: solo la cáscara del sitio (páginas y archivos propios).
const CACHE = "clau-juli-v5";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/"]))); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return; // Supabase, Mercado Pago, mapas, etc. van directo a la red
  e.respondWith(
    fetch(req).then((res) => { if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); } return res; })
      .catch(() => caches.match(req).then((r) => r || caches.match("/")))
  );
});

// Avisos push: llegan como notificación aunque la app esté cerrada.
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titulo: "Peluquería Clau&Juli", cuerpo: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => ws.forEach((c) => c.postMessage({ tipo: "push" }))));
  e.waitUntil(self.registration.showNotification(d.titulo || "Peluquería Clau&Juli", {
    body: d.cuerpo || "", icon: "/icono-aviso.png", badge: "/icono-badge.png", tag: d.tag || "turno", renotify: true, data: { url: d.url || "/#/admin" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = new URL((e.notification.data && e.notification.data.url) || "/#/admin", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
    for (const w of ws) { if (w.url.startsWith(self.location.origin) && "focus" in w) { w.navigate(destino).catch(() => undefined); return w.focus(); } }
    return self.clients.openWindow(destino);
  }));
});
