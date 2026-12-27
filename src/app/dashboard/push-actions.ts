"use server";

import { createClient, createServiceClient } from "@/lib/supabase/server";

async function usuarioActual() {
  const {
    data: { user },
  } = await createClient().auth.getUser();
  return user;
}

// Solo se aceptan los servicios de avisos de los navegadores: el servidor
// hace peticiones a esta dirección y no debe poder apuntarse a otro lado.
const SERVICIOS_PUSH = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
];

function endpointValido(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && SERVICIOS_PUSH.some((s) => url.hostname === s || url.hostname.endsWith("." + s));
  } catch {
    return false;
  }
}

export async function guardarSuscripcionPush(s: { endpoint: string; p256dh: string; auth: string }) {
  const user = await usuarioActual();
  if (!user || !s.p256dh || !s.auth || !endpointValido(s.endpoint)) return { ok: false };
  // Si otra persona usaba este mismo navegador, el dispositivo pasa a la actual.
  const { error } = await createServiceClient()
    .from("push_suscripciones")
    .upsert({ endpoint: s.endpoint, perfil_id: user.id, p256dh: s.p256dh, auth: s.auth });
  if (error) console.error("[push] No se guardó el dispositivo:", error.message);
  return { ok: !error };
}

export async function quitarSuscripcionPush(endpoint: string) {
  const user = await usuarioActual();
  if (!user) return;
  await createServiceClient().from("push_suscripciones").delete().eq("endpoint", endpoint).eq("perfil_id", user.id);
}
