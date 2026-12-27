// Service worker mínimo: hace que el sitio se pueda instalar como app y abra aunque no haya señal.
// Nunca guarda datos de la base ni de pagos: solo la cáscara del sitio (páginas y archivos propios).
const CACHE = "clau-juli-v1";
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
