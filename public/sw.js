// Avisos del dispositivo. No guarda páginas en caché a propósito: el CRM
// siempre debe mostrar datos y versión actuales.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// Safari retira el permiso si un aviso llega y no se muestra, así que ahí
// siempre se enseña, aunque el CRM esté a la vista.
const ES_SAFARI = /safari/i.test(self.navigator.userAgent) && !/chrome|chromium|edg|android/i.test(self.navigator.userAgent);

self.addEventListener("push", (e) => {
  let aviso = {};
  try {
    aviso = e.data.json();
  } catch {
    aviso = { titulo: "GRESANOVA OS", cuerpo: "Tienes un aviso nuevo." };
  }
  e.waitUntil(
    (async () => {
      const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Con el CRM a la vista ya sale la tarjeta dentro de la página.
      if (!ES_SAFARI && ventanas.some((v) => v.visibilityState === "visible" && v.focused)) return;
      await self.registration.showNotification(aviso.titulo || "GRESANOVA OS", {
        body: aviso.cuerpo || "",
        icon: "/icono-192.png",
        tag: aviso.etiqueta,
        renotify: Boolean(aviso.etiqueta),
        vibrate: [200, 100, 200],
        data: { url: aviso.url || "/dashboard" },
      });
    })()
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/dashboard";
  e.waitUntil(
    (async () => {
      const ventanas = await self.clients.matchAll({ type: "window" });
      const crm = ventanas.find((v) => new URL(v.url).pathname.startsWith("/dashboard"));
      if (crm) {
        await crm.focus();
        crm.postMessage({ tipo: "abrir-aviso", url });
      } else {
        await self.clients.openWindow(url);
      }
    })()
  );
});
