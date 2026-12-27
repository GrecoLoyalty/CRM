export interface Persona {
  id: string;
  nombre_completo: string;
  avatar_url: string | null;
  role?: string;
}

export interface Participante {
  usuario_id: string;
  nombre_completo: string;
  avatar_url: string | null;
  last_read_at: string | null;
}

export interface Mensaje {
  id: string;
  conversacion_id: string;
  autor_id: string | null;
  contenido: string;
  archivo_path: string | null;
  archivo_nombre: string | null;
  archivo_tipo: string | null;
  archivo_tamano: number | null;
  responde_a: string | null;
  eliminado_at: string | null;
  created_at: string;
  /** Solo en pantalla: mensajes propios que aún no confirma el servidor. */
  envio?: "enviando" | "error";
}

export interface Conversacion {
  id: string;
  tipo: "directo" | "grupo";
  nombre: string | null;
  creada_at: string;
  participantes: Participante[];
  ultimo: Pick<Mensaje, "id" | "contenido" | "autor_id" | "archivo_nombre" | "archivo_tipo" | "eliminado_at" | "created_at"> | null;
  no_leidos: number;
}

export function otraPersona(c: Conversacion, userId: string) {
  return c.participantes.find((p) => p.usuario_id !== userId);
}

export function nombreDeChat(c: Conversacion, userId: string) {
  if (c.tipo === "grupo") return c.nombre || "Grupo";
  return otraPersona(c, userId)?.nombre_completo || "Conversación";
}

export function resumenMensaje(m: Pick<Mensaje, "contenido" | "archivo_nombre" | "archivo_tipo" | "eliminado_at">) {
  if (m.eliminado_at) return "Mensaje eliminado";
  if (m.contenido) return m.contenido;
  if (m.archivo_tipo?.startsWith("image/")) return "📷 Foto";
  return m.archivo_nombre ? `📎 ${m.archivo_nombre}` : "";
}
