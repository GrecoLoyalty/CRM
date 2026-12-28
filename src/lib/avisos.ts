// Adónde lleva cada aviso al tocarlo. Lo usan la campanita, las tarjetas
// emergentes y los avisos del dispositivo, para que siempre coincidan.
export interface Aviso {
  id: string;
  tipo: string;
  titulo: string;
  mensaje: string | null;
  cliente_id: string | null;
  leida: boolean;
  created_at: string;
}

export function rutaDeAviso(tipo: string, clienteId?: string | null): string {
  switch (tipo) {
    case "tarea_asignada":
      return "/dashboard/mis-tareas";
    case "tarea_sin_responsable":
      return clienteId ? `/dashboard/cliente/${clienteId}#tareas` : "/dashboard/ceo/tareas";
    case "cliente_transferido":
      return "/dashboard/analisis";
    case "tarea_respuesta":
      return "/dashboard/ceo/tareas";
    case "ticket":
      return "/dashboard/tickets";
    case "evento_calendario":
      return "/dashboard/calendario";
    case "publicacion":
      return "/dashboard/marketing/para-publicar";
    case "chat_equipo":
      return "/dashboard/mensajes";
    case "chat_cliente":
      return clienteId ? `/dashboard/cliente/${clienteId}?chat=1` : "/dashboard";
    default:
      return clienteId ? `/dashboard/cliente/${clienteId}` : "/dashboard";
  }
}

export function iconoDeAviso(tipo: string): string {
  if (tipo.startsWith("chat")) return "💬";
  if (tipo === "tarea_sin_responsable") return "⚠️";
  if (tipo.startsWith("tarea")) return "✅";
  if (tipo.startsWith("cliente")) return "🏢";
  if (tipo === "publicacion") return "🎬";
  if (tipo === "ticket") return "🎫";
  if (tipo === "evento_calendario") return "📅";
  return "🔔";
}
