export type UserRole = "root" | "ceo" | "marketing" | "analista" | "vendedor" | "produccion";
export type ProduccionSubrol = "camarografo" | "editor" | "community_manager" | "fullstack" | "ia_ml" | "qa";
export type Depto = "ventas" | "analisis" | "estetica" | "desarrollo";

export type EstadoCliente =
  | "PROSPECTO"
  | "TRANSFERIDO"
  | "EN_ANALISIS"
  | "EN_PRODUCCION"
  | "EN_SUPERVISION"
  | "ENTREGADO"
  | "HISTORICO";

export type EstadoTarea =
  | "PENDIENTE"
  | "EN_PROGRESO"
  | "BLOQUEADA"
  | "GRABADO"
  | "EDICION_LISTA"
  | "PUBLICADO"
  | "COMPLETADA";

export type NivelUrgencia = "informativo" | "importante" | "urgente";

export interface Perfil {
  id: string;
  nombre_completo: string;
  role: UserRole;
  subrol: ProduccionSubrol | null;
  depto: Depto | null; // departamento principal (compatibilidad)
  activo: boolean;
  nota_solicitud?: string | null;
  dado_de_baja_at?: string | null;
  avatar_url: string | null;
  sonido_notificaciones?: boolean;
  color_calendario?: string | null;
}

// ---------------------------------------------------------------------
// Calendario compartido
// ---------------------------------------------------------------------
export type RespuestaInvitacion = "pendiente" | "acepta" | "rechaza";

export interface EventoCalendario {
  id: string;
  titulo: string;
  descripcion: string | null;
  fecha_inicio: string;
  fecha_fin: string;
  todo_el_dia: boolean;
  ubicacion: string | null;
  cliente_id: string | null;
  visible_portal: boolean;
  creado_por: string;
  google_calendar_id?: string | null;
  link_publico_token: string;
  created_at: string;
  updated_at: string;
}

export interface EventoInvitado {
  evento_id: string;
  perfil_id: string;
  respuesta: RespuestaInvitacion;
}

export type EstadoAgendaPersonal = "ocupado" | "disponible";

export type EstadoBloqueAgenda = "pendiente" | "listo";

export interface AgendaPersonal {
  id: string;
  perfil_id: string;
  titulo: string;
  fecha_inicio: string;
  fecha_fin: string;
  estado: EstadoAgendaPersonal;
  estado_bloque?: EstadoBloqueAgenda | null;
  notas?: string | null;
  ubicacion?: string | null;
  alguien_ira_conmigo?: string | null;
  recordatorio?: string | null;
  google_event_id?: string | null;
  created_at: string;
  updated_at: string;
}

// ---------------------------------------------------------------------
// Tickets internos (departamento o personas puntuales)
// ---------------------------------------------------------------------
export type PrioridadTicket = "baja" | "media" | "alta" | "urgente";
export type EstadoTicket = "abierto" | "en_progreso" | "resuelto" | "cerrado";

export interface Ticket {
  id: string;
  titulo: string;
  descripcion: string | null;
  prioridad: PrioridadTicket;
  estado: EstadoTicket;
  cliente_id: string | null;
  depto_destino: Depto | null;
  asignado_a: string | null;
  creado_por: string;
  resuelto_por: string | null;
  resuelto_en: string | null;
  created_at: string;
  updated_at: string;
}

export interface TicketComentario {
  id: string;
  ticket_id: string;
  autor_id: string;
  mensaje: string;
  created_at: string;
}

export const PRIORIDAD_LABEL: Record<PrioridadTicket, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  urgente: "Urgente",
};

export const PRIORIDAD_COLOR: Record<PrioridadTicket, string> = {
  baja: "bg-base-600 text-gray-400",
  media: "bg-signal-info/15 text-signal-info",
  alta: "bg-signal-warn/15 text-signal-warn",
  urgente: "bg-signal-urgent/15 text-signal-urgent",
};

export const ESTADO_TICKET_LABEL: Record<EstadoTicket, string> = {
  abierto: "Abierto",
  en_progreso: "En progreso",
  resuelto: "Resuelto",
  cerrado: "Cerrado",
};

export const ESTADO_TICKET_COLOR: Record<EstadoTicket, string> = {
  abierto: "bg-signal-warn/15 text-signal-warn",
  en_progreso: "bg-signal-info/15 text-signal-info",
  resuelto: "bg-accent/15 text-accent-soft",
  cerrado: "bg-base-600 text-gray-400",
};

export interface PortalAviso {
  id: string;
  cliente_id: string;
  mensaje: string;
  nivel: NivelUrgencia;
  activo: boolean;
  creado_por: string | null;
  created_at: string;
  expira_at: string | null;
}

// ---------------------------------------------------------------------
// Materiales del cliente (documentos, fotos, etc.)
// ---------------------------------------------------------------------
export interface MaterialCliente {
  id: string;
  cliente_id: string;
  storage_path: string | null;
  link_url: string | null;
  tarea_id: string | null;
  nombre_archivo: string;
  tipo_mime: string | null;
  tamano_bytes: number | null;
  descripcion: string | null;
  subido_por: string | null;
  visible_portal: boolean;
  created_at: string;
}

// Fila de perfiles_departamentos: un departamento adicional de una persona.
export interface PerfilDepartamento {
  perfil_id: string;
  depto: Depto;
}

// Fila de cliente_equipo: una persona asignada a un cliente dentro de un departamento.
// Un mismo cliente puede tener varias filas por el mismo depto (varias personas)
// y varias filas de distintos deptos (varios departamentos atendiendo al mismo cliente).
export interface MiembroEquipoCliente {
  id: string;
  cliente_id: string;
  depto: Depto;
  perfil_id: string;
  perfil?: { nombre_completo: string; avatar_url: string | null } | null;
}

export const DEPTO_LABEL: Record<Depto, string> = {
  ventas: "Ventas",
  analisis: "Análisis",
  estetica: "Estética",
  desarrollo: "Desarrollo",
};

export const DEPTO_COLOR: Record<Depto, string> = {
  ventas: "bg-signal-info/15 text-signal-info",
  analisis: "bg-accent/15 text-accent-soft",
  estetica: "bg-signal-warn/15 text-signal-warn",
  desarrollo: "bg-purple-500/15 text-purple-300",
};

export interface Cliente {
  id: string;
  cliente_codigo: string;
  nombre_contacto: string;
  nombre_empresa: string;
  giro_id: string | null;
  telefono: string;
  email: string | null;
  necesidad_detectada: string;
  fuente_lead: string | null;
  presupuesto_estimado: string | null;
  foto_url: string | null;
  estado: EstadoCliente;
  vendedor_id: string | null;
  analista_id: string | null;
  briefing_texto: string | null;
  briefing_archivo_url: string | null;
  ruta_visual: boolean;
  ruta_software: boolean;
  portal_token: string;
  form_profundidad_token: string | null;
  fecha_entrega_estimada: string | null;
  notas_internas: string | null;
  seguimiento: Seguimiento;
  prioridad: "alta" | "media" | "baja";
  zona: string | null;
  direccion: string | null;
  origen_base: string | null;
  proximo_contacto: string | null;
  ultimo_contacto_at: string | null;
  intentos: number;
  created_at: string;
  updated_at: string;
}

// Semáforo de prospección (columna clientes.seguimiento)
export type Seguimiento =
  | "pendiente"
  | "no_contesto"
  | "contesto"
  | "en_proceso"
  | "ganado"
  | "no_interesado"
  | "ya_no_contesto";

// Lo que todo el equipo puede ver de cada cliente (fn_resumen_clientes)
export interface ResumenCliente {
  id: string;
  nombre_empresa: string;
  estado: EstadoCliente;
  ruta_visual: boolean;
  ruta_software: boolean;
  fecha_entrega_estimada: string | null;
  tiene_briefing: boolean;
  vendedor: string | null;
  analista: string | null;
  fecha_cierre: string | null;
  updated_at: string;
  puede_abrir: boolean;
}

export type RespuestaTarea = "sin_responder" | "visto" | "confirmado" | "en_proceso" | "finalizado";

export const RESPUESTA_TAREA_LABEL: Record<RespuestaTarea, string> = {
  sin_responder: "Sin responder",
  visto: "Visto",
  confirmado: "Confirmado",
  en_proceso: "En proceso",
  finalizado: "Finalizado",
};

export const RESPUESTA_TAREA_COLOR: Record<RespuestaTarea, string> = {
  sin_responder: "bg-base-600 text-gray-400",
  visto: "bg-signal-info/15 text-signal-info",
  confirmado: "bg-accent/15 text-accent-soft",
  en_proceso: "bg-signal-warn/15 text-signal-warn",
  finalizado: "bg-green-500/15 text-green-400",
};

export interface TareaRespuestaHistorial {
  id: string;
  tarea_id: string;
  perfil_id: string;
  respuesta_estado: RespuestaTarea;
  comentario: string | null;
  link_entregable: string | null;
  created_at: string;
}

export interface Tarea {
  id: string;
  cliente_id: string | null; // null = tarea interna/secundaria, no ligada a ningún cliente
  depto: Depto;
  subrol_requerido: ProduccionSubrol | null;
  titulo: string;
  descripcion: string | null;
  estado: EstadoTarea;
  respuesta_estado: RespuestaTarea;
  asignado_a: string | null;
  creado_por: string | null;
  fecha_pactada_entrega: string | null;
  link_entregable: string | null;
  progreso_pct: number;
  tiempo_activo_real_seg: number;
  origen: "automatico" | "manual";
  created_at: string;
}

export const ESTADO_LABEL: Record<EstadoCliente, string> = {
  PROSPECTO: "Prospección",
  TRANSFERIDO: "Análisis · nuevo",
  EN_ANALISIS: "Análisis",
  EN_PRODUCCION: "Producción",
  EN_SUPERVISION: "Supervisión",
  ENTREGADO: "Entregado",
  HISTORICO: "Histórico",
};

// Una tarea en cualquiera de estos estados ya terminó para quien la hizo.
export const TAREA_TERMINADA = "(GRABADO,EDICION_LISTA,PUBLICADO,COMPLETADA)";

export const ESTADO_COLOR: Record<EstadoCliente, string> = {
  PROSPECTO: "bg-signal-info/20 text-signal-info",
  TRANSFERIDO: "bg-accent/20 text-accent-soft",
  EN_ANALISIS: "bg-accent/20 text-accent-soft",
  EN_PRODUCCION: "bg-signal-warn/20 text-signal-warn",
  EN_SUPERVISION: "bg-purple-500/20 text-purple-300",
  ENTREGADO: "bg-green-500/20 text-green-400",
  HISTORICO: "bg-base-600 text-gray-400",
};

// ---------------------------------------------------------------------
// Finanzas: banner de ingresos/egresos y flujo de caja
// ---------------------------------------------------------------------
export type TipoMovimientoCaja = "ingreso" | "egreso";

export interface MovimientoCaja {
  id: string;
  tipo: TipoMovimientoCaja;
  categoria: string;
  concepto: string;
  monto: number;
  cliente_id: string | null;
  fecha: string; // YYYY-MM-DD
  registrado_por: string | null;
  created_at: string;
}

export const CATEGORIAS_INGRESO = ["venta", "otro"] as const;
export const CATEGORIAS_EGRESO = ["nomina", "proveedor", "gasto_operativo", "impuestos", "otro"] as const;

// ---------------------------------------------------------------------
// Tiempo de uso diario por persona (gráfica de barras del equipo)
// ---------------------------------------------------------------------
export interface TiempoUsoDiario {
  perfil_id: string;
  fecha: string;
  segundos_activos: number;
}

// ---------------------------------------------------------------------
// Preventas (división de venta de productos)
// ---------------------------------------------------------------------
export type EstadoPreventa = "activa" | "enviada" | "entregada" | "cancelada";
export type MetodoPagoPreventa = "efectivo" | "transferencia" | "otro";

export interface Preventa {
  id: string;
  folio: string;
  ticket_token: string;
  nombre_cliente: string;
  nombre_negocio: string;
  telefono: string;
  email: string;
  direccion: string;
  producto: string;
  cantidad: number;
  monto_total: number;
  monto_anticipo: number;
  notas: string | null;
  anticipo_pagado: boolean;
  pago_metodo: MetodoPagoPreventa | null;
  pago_fecha: string | null;
  pago_registrado_por: string | null;
  estado: EstadoPreventa;
  vendedor_id: string;
  created_at: string;
  updated_at: string;
}

export interface PreventasConfig {
  id: "principal";
  etapa_actual: number;
  fecha_estimada_envio: string | null;
  mensaje_general: string | null;
  banco: string | null;
  titular: string | null;
  clabe: string | null;
  numero_cuenta: string | null;
  instrucciones_pago: string | null;
  updated_at: string;
}

export interface PreventaCuenta {
  id: string;
  etiqueta: string | null;
  banco: string;
  titular: string;
  clabe: string | null;
  numero_cuenta: string | null;
  activa: boolean;
  orden: number;
}

export interface PreventaActualizacion {
  id: string;
  titulo: string;
  mensaje: string | null;
  publicada: boolean;
  created_at: string;
}

// Etapas globales: el avance es el MISMO para todos los clientes.
// Root mueve "etapa_actual" a mano desde el panel de Preventas.
export const ETAPAS_PREVENTA: { n: number; label: string; detalle: string }[] = [
  { n: 1, label: "Preventa registrada", detalle: "Tu pedido ya está en nuestro sistema." },
  { n: 2, label: "En preparación", detalle: "Estamos preparando los productos de esta tanda." },
  { n: 3, label: "Control de calidad", detalle: "Revisamos que todo esté en orden." },
  { n: 4, label: "Listo para envío", detalle: "Tu pedido está empacado y en cola de salida." },
  { n: 5, label: "Enviado", detalle: "Tu pedido va en camino." },
];

export const ESTADO_PREVENTA_LABEL: Record<EstadoPreventa, string> = {
  activa: "Activa",
  enviada: "Enviada",
  entregada: "Entregada",
  cancelada: "Cancelada",
};

export const ESTADO_PREVENTA_COLOR: Record<EstadoPreventa, string> = {
  activa: "bg-signal-info/15 text-signal-info",
  enviada: "bg-accent/15 text-accent-soft",
  entregada: "bg-green-500/15 text-green-400",
  cancelada: "bg-base-600 text-gray-400",
};

export function formatoMXN(valor: number | string | null | undefined) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(valor || 0));
}
