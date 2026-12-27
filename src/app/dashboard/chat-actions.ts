"use server";

import { createClient, createServiceClient } from "@/lib/supabase/server";
import { notificarPerfilesCRM } from "@/lib/notificaciones";

function validarContenido(contenido: string) {
  const texto = contenido.trim();
  if (!texto) throw new Error("Escribe un mensaje antes de enviarlo.");
  if (texto.length > 5000) throw new Error("El mensaje no puede superar 5,000 caracteres.");
  return texto;
}

export async function enviarMensajeChatCliente(clienteId: string, contenido: string) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const texto = validarContenido(contenido);
  const [{ data: perfil }, { data: cliente }] = await Promise.all([
    supabase.from("perfiles").select("role, nombre_completo").eq("id", user.id).single(),
    supabase.from("clientes").select("id, nombre_empresa, vendedor_id, analista_id").eq("id", clienteId).single(),
  ]);
  if (!perfil || !cliente) throw new Error("No se encontró el cliente o tu perfil.");

  const { error } = await supabase.from("chat_mensajes").insert({
    cliente_id: clienteId,
    autor_id: user.id,
    es_ceo: perfil.role === "ceo" || perfil.role === "root",
    contenido: texto,
  });
  if (error) throw new Error(error.message);

  const admin = createServiceClient();
  const [{ data: tareas }, { data: lideres }] = await Promise.all([
    admin.from("tareas").select("asignado_a").eq("cliente_id", clienteId).not("asignado_a", "is", null),
    admin.from("perfiles").select("id").in("role", ["root", "ceo"]).eq("activo", true),
  ]);
  const destinatarios = [
    cliente.vendedor_id,
    cliente.analista_id,
    ...(tareas || []).map((tarea) => tarea.asignado_a),
    ...(lideres || []).map((lider) => lider.id),
  ].filter((id): id is string => !!id && id !== user.id);

  await notificarPerfilesCRM({
    perfilIds: destinatarios,
    remitenteId: user.id,
    tipo: "chat_cliente",
    titulo: `Nuevo mensaje: ${cliente.nombre_empresa}`,
    mensaje: `${perfil.nombre_completo}: ${texto.slice(0, 200)}`,
    detalle: texto,
    clienteId,
    etiqueta: `cliente-${clienteId}`,
    correoSoloSinPush: true,
  });
}

export interface ArchivoChat {
  path: string;
  nombre: string;
  tipo: string;
  tamano: number;
}

// Devuelve el error en lugar de lanzarlo: en producción Next oculta el texto
// de las excepciones y la persona no sabría por qué no salió su mensaje.
export async function enviarMensajeChatEquipo(input: {
  id: string;
  conversacionId: string;
  contenido: string;
  archivo?: ArchivoChat | null;
  respondeA?: string | null;
}): Promise<{ error: string | null }> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión terminó. Vuelve a entrar." };

  const texto = input.contenido.trim();
  if (!texto && !input.archivo) return { error: "Escribe un mensaje antes de enviarlo." };
  if (texto.length > 5000) return { error: "El mensaje no puede superar 5,000 caracteres." };

  // El id lo genera el navegador: si se reintenta, no se duplica el mensaje.
  const { error } = await supabase.from("mensajes_generales").insert({
    id: input.id,
    conversacion_id: input.conversacionId,
    autor_id: user.id,
    contenido: texto,
    archivo_path: input.archivo?.path ?? null,
    archivo_nombre: input.archivo?.nombre ?? null,
    archivo_tipo: input.archivo?.tipo ?? null,
    archivo_tamano: input.archivo?.tamano ?? null,
    responde_a: input.respondeA ?? null,
  });
  if (error?.code === "23505") return { error: null };
  if (error) {
    console.error("[chat] No se guardó el mensaje:", error.message);
    return { error: "No se pudo enviar el mensaje." };
  }

  try {
    const admin = createServiceClient();
    const [{ data: participantes }, { data: conversacion }, { data: perfil }] = await Promise.all([
      admin.from("conversacion_participantes").select("usuario_id").eq("conversacion_id", input.conversacionId),
      admin.from("conversaciones").select("tipo, nombre").eq("id", input.conversacionId).maybeSingle(),
      supabase.from("perfiles").select("nombre_completo").eq("id", user.id).single(),
    ]);
    const autor = perfil?.nombre_completo || "Un compañero";
    const esGrupo = conversacion?.tipo === "grupo";
    const resumen = texto || `📎 ${input.archivo?.nombre}`;

    await notificarPerfilesCRM({
      perfilIds: (participantes || []).map((p) => p.usuario_id),
      remitenteId: user.id,
      tipo: "chat_equipo",
      titulo: esGrupo ? conversacion?.nombre || "Grupo" : autor,
      mensaje: esGrupo ? `${autor}: ${resumen}` : resumen,
      url: `/dashboard/mensajes?c=${input.conversacionId}`,
      etiqueta: `chat-${input.conversacionId}`,
      guardarEnCampana: false,
      correoSoloSinPush: true,
    });
  } catch (err) {
    console.error("[chat] El mensaje se guardó, pero falló el aviso:", err);
  }
  return { error: null };
}
