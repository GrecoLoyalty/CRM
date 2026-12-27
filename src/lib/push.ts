import webpush from "web-push";
import { createServiceClient } from "@/lib/supabase/server";

export interface AvisoPush {
  titulo: string;
  cuerpo?: string | null;
  url: string;
  /** Avisos con la misma etiqueta se reemplazan en lugar de amontonarse. */
  etiqueta: string;
}

function configurar() {
  const publica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privada = process.env.VAPID_PRIVATE_KEY;
  if (!publica || !privada) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:avisos@gresanova.local", publica, privada);
  return true;
}

// Manda el aviso a todos los dispositivos de cada persona y devuelve quiénes
// lo recibieron en al menos uno. Nunca lanza: avisar es secundario.
export async function enviarPush(perfilIds: string[], aviso: AvisoPush): Promise<Set<string>> {
  const entregados = new Set<string>();
  try {
    if (perfilIds.length === 0 || !configurar()) return entregados;
    const admin = createServiceClient();
    const { data, error } = await admin
      .from("push_suscripciones")
      .select("endpoint, perfil_id, p256dh, auth")
      .in("perfil_id", perfilIds);
    if (error) throw new Error(error.message);

    const vencidos: string[] = [];
    await Promise.all(
      (data || []).map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ ...aviso, cuerpo: aviso.cuerpo?.slice(0, 300) || "" }),
            { TTL: 86_400, urgency: "high", timeout: 5_000 }
          );
          entregados.add(s.perfil_id);
        } catch (err: any) {
          // 404/410: la persona quitó el permiso o cambió de navegador.
          if (err?.statusCode === 404 || err?.statusCode === 410) vencidos.push(s.endpoint);
          else console.error("[push] No se pudo entregar:", err?.statusCode || err?.message);
        }
      })
    );
    if (vencidos.length > 0) await admin.from("push_suscripciones").delete().in("endpoint", vencidos);
  } catch (err: any) {
    console.error("[push] Falló el envío, se ignora:", err?.message || err);
  }
  return entregados;
}
