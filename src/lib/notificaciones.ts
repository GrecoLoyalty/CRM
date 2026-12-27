import { createServiceClient } from "@/lib/supabase/server";
import { enviarEmail } from "@/lib/email";
import { enviarPush } from "@/lib/push";
import { rutaDeAviso } from "@/lib/avisos";

interface NotificacionCRMInput {
  perfilIds: string[];
  remitenteId?: string | null;
  tipo: string;
  titulo: string;
  mensaje?: string | null;
  detalle?: string | null;
  clienteId?: string | null;
  /** Adónde lleva el aviso del dispositivo. Por defecto se deduce del tipo. */
  url?: string;
  /** Avisos con la misma etiqueta se reemplazan en el dispositivo. */
  etiqueta?: string;
  /** false: no lo guarda en la campanita (el chat de equipo lleva su propio contador). */
  guardarEnCampana?: boolean;
  /** true: solo manda correo a quien no recibió el aviso en su dispositivo. */
  correoSoloSinPush?: boolean;
}

function escaparHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function notificarPerfilesCRM(input: NotificacionCRMInput) {
  try {
    const perfilIds = [...new Set(input.perfilIds)].filter((id) => id && id !== input.remitenteId);
    if (perfilIds.length === 0) return;

    const admin = createServiceClient();
    if (input.guardarEnCampana !== false) {
      const { error } = await admin.from("notificaciones").insert(
        perfilIds.map((destinatarioId) => ({
          destinatario_id: destinatarioId,
          tipo: input.tipo,
          titulo: input.titulo,
          mensaje: input.mensaje || null,
          cliente_id: input.clienteId || null,
        }))
      );
      if (error) console.error("[notificaciones] No se pudieron guardar avisos in-app:", error.message);
    }

    const conPush = await enviarPush(perfilIds, {
      titulo: input.titulo,
      cuerpo: input.mensaje,
      url: input.url || rutaDeAviso(input.tipo, input.clienteId),
      etiqueta: input.etiqueta || `${input.tipo}-${Date.now()}`,
    });
    const paraCorreo = input.correoSoloSinPush ? perfilIds.filter((id) => !conPush.has(id)) : perfilIds;
    if (paraCorreo.length === 0 || !process.env.RESEND_API_KEY) return;

    const mensajeHtml = input.mensaje ? `<p>${escaparHtml(input.mensaje)}</p>` : "";
    const detalleHtml = input.detalle
      ? `<div style="white-space:pre-wrap;background:#f4f4f5;padding:12px;border-radius:6px">${escaparHtml(input.detalle)}</div>`
      : "";
    const html = `
      <div style="font-family:Arial,sans-serif;color:#18181b;line-height:1.5;max-width:600px">
        <p style="font-size:12px;color:#71717a;text-transform:uppercase">GRESANOVA OS · Notificación</p>
        <h2 style="font-size:20px;margin:12px 0">${escaparHtml(input.titulo)}</h2>
        ${mensajeHtml}
        ${detalleHtml}
        <p style="font-size:12px;color:#71717a;margin-top:24px">Entra al CRM para ver el contexto y responder.</p>
      </div>
    `;
    const asunto = input.titulo.replace(/[\r\n]+/g, " ").trim().slice(0, 250);

    await Promise.all(
      paraCorreo.map(async (perfilId) => {
        const { data, error: errorUsuario } = await admin.auth.admin.getUserById(perfilId);
        if (errorUsuario) {
          console.error("[notificaciones] No se pudo obtener el correo del perfil:", perfilId, errorUsuario.message);
          return;
        }
        if (data.user.email) await enviarEmail({ to: [data.user.email], subject: asunto, html });
      })
    );
  } catch (err) {
    console.error("[notificaciones] Falló el envío, se ignora para no interrumpir el flujo:", err);
  }
}

// Los avisos que crea la propia base de datos (tarea siguiente de la cadena,
// cambio de etapa, venta cerrada) también deben llegar al dispositivo. Se
// llama justo después de la acción que los provocó.
export async function enviarAvisosDelFlujo(clienteId: string | null | undefined, desde: Date) {
  if (!clienteId) return;
  try {
    const { data } = await createServiceClient()
      .from("notificaciones")
      .select("id, destinatario_id, tipo, titulo, mensaje, cliente_id")
      .eq("cliente_id", clienteId)
      .gte("created_at", new Date(desde.getTime() - 5_000).toISOString())
      .limit(50);
    await Promise.all(
      (data || []).map((n) =>
        enviarPush([n.destinatario_id], {
          titulo: n.titulo,
          cuerpo: n.mensaje,
          url: rutaDeAviso(n.tipo, n.cliente_id),
          etiqueta: `aviso-${n.id}`,
        })
      )
    );
  } catch (err) {
    console.error("[notificaciones] No se enviaron los avisos del flujo:", err);
  }
}
