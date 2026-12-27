import { guardarSuscripcionPush, quitarSuscripcionPush } from "@/app/dashboard/push-actions";

export type EstadoAvisos = "no_soportado" | "instalar_ios" | "pedir" | "bloqueado" | "listo";

export function estadoAvisos(): EstadoAvisos {
  const esIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const instalada = window.matchMedia("(display-mode: standalone)").matches;
  if (esIos && !instalada) return "instalar_ios";
  if (!("Notification" in window) || !("serviceWorker" in navigator)) return "no_soportado";
  if (Notification.permission === "denied") return "bloqueado";
  return Notification.permission === "granted" ? "listo" : "pedir";
}

function claveABytes(base64: string) {
  const limpia = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(limpia), (c) => c.charCodeAt(0));
}

// Registra este dispositivo. Sin clave VAPID solo habrá avisos con el CRM abierto.
export async function conectarDispositivo(): Promise<boolean> {
  try {
    if (estadoAvisos() !== "listo") return false;
    const registro = await navigator.serviceWorker.ready;
    const clave = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!clave || !registro.pushManager) return false;

    const bytes = claveABytes(clave);
    let suscripcion = await registro.pushManager.getSubscription();
    const usada = suscripcion?.options.applicationServerKey;
    if (suscripcion && usada && new Uint8Array(usada).toString() !== bytes.toString()) {
      await suscripcion.unsubscribe();
      suscripcion = null;
    }
    suscripcion ??= await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });

    const { endpoint, keys } = suscripcion.toJSON();
    const { ok } = await guardarSuscripcionPush({
      endpoint: endpoint || "",
      p256dh: keys?.p256dh || "",
      auth: keys?.auth || "",
    });
    return ok;
  } catch (err) {
    console.warn("[avisos] No se pudo conectar este dispositivo:", err);
    return false;
  }
}

export async function olvidarDispositivo() {
  try {
    const registro = await navigator.serviceWorker?.getRegistration();
    const suscripcion = await registro?.pushManager?.getSubscription();
    if (!suscripcion) return;
    await quitarSuscripcionPush(suscripcion.endpoint);
    await suscripcion.unsubscribe();
  } catch {
    // Cerrar sesión nunca debe fallar por esto.
  }
}
