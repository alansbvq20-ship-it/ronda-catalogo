// Service worker del panel. Lo mínimo para que el panel se instale como app:
// - sirve el panel aunque no haya conexión momentánea (muestra la última versión)
// - al tocar una notificación de pedido nuevo, abre ese pedido.

const CACHE = "ronda-panel-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Navegación dentro del panel: primero la red; si no hay, la última copia guardada.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.mode !== "navigate") return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put("/admin", copy));
        return res;
      })
      .catch(() => caches.match("/admin")),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? "/admin/pedidos";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.includes("/admin"));
      if (open) {
        open.navigate(url);
        return open.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
