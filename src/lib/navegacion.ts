import type { IconName } from "@/components/ui/Icon";
import type { Perfil } from "@/lib/types";

export type Item = { href: string; label: string; icon: IconName; children?: Item[] };
export type Grupo = { titulo?: string; items: Item[] };

// El menú sigue el camino del cliente: se prospecta, se vuelve cliente, se
// analiza y se produce. Cada rol ve solo lo que usa, siempre en el mismo orden.
const DIARIO: Item[] = [
  { href: "/dashboard", label: "Inicio", icon: "inicio" },
  { href: "/dashboard/mensajes", label: "Mensajes", icon: "mensajes" },
  { href: "/dashboard/mis-tareas", label: "Mis tareas", icon: "tareas" },
  { href: "/dashboard/calendario", label: "Calendario", icon: "calendario" },
];

const PROSPECCION: Item = { href: "/dashboard/ventas", label: "Prospección", icon: "ventas" };
const CLIENTES: Item = { href: "/dashboard/clientes", label: "Clientes", icon: "clientes" };
const PREVENTAS: Item = { href: "/dashboard/preventas", label: "Preventas", icon: "paquete" };

const CONTENIDO: Item[] = [
  { href: "/dashboard/marketing/calendario", label: "Planificar y asignar", icon: "calendario" },
  { href: "/dashboard/marketing/guiones", label: "Guiones", icon: "analisis" },
  { href: "/dashboard/marketing/marcas", label: "Marcas", icon: "analisis" },
];
const ANALISIS: Item = { href: "/dashboard/analisis", label: "Análisis", icon: "analisis", children: CONTENIDO };
const PLAN_CONTENIDO: Item = { href: "/dashboard/marketing/calendario", label: "Contenido", icon: "analisis", children: CONTENIDO.slice(1) };
const ESTETICA: Item = { href: "/dashboard/estetica", label: "Estética Visual", icon: "estetica" };
const DESARROLLO: Item = { href: "/dashboard/desarrollo", label: "Desarrollo", icon: "desarrollo" };

const AGUILA: Item = { href: "/dashboard/ceo", label: "Vista de Águila", icon: "aguila" };

const EQUIPO: Item[] = [
  { href: "/dashboard/tickets", label: "Tickets", icon: "tickets" },
  { href: "/dashboard/marketing/para-publicar", label: "Para publicar", icon: "enviar" },
  { href: "/dashboard/pizarron", label: "Pizarrón", icon: "pizarron" },
];

const DIRECCION: Item[] = [
  AGUILA,
  { href: "/dashboard/ceo/tareas", label: "Asignar tarea", icon: "asignar" },
  { href: "/dashboard/ceo/boveda", label: "Bóveda", icon: "boveda" },
];

const ADMINISTRACION: Item[] = [
  { href: "/dashboard/root", label: "Accesos y metas", icon: "escudo" },
  { href: "/dashboard/root/clientes", label: "Equipo por cliente", icon: "asignar" },
  { href: "/dashboard/root/empresa", label: "Empresa y reportes", icon: "ajustes" },
];

const VENTAS_COMPLETO: Grupo = { titulo: "Ventas", items: [PROSPECCION, CLIENTES, PREVENTAS] };
const PRODUCCION_COMPLETO: Grupo = { titulo: "Producción", items: [ANALISIS, ESTETICA, DESARROLLO] };

export const NAV_POR_ROL: Record<string, Grupo[]> = {
  root: [
    { items: DIARIO },
    VENTAS_COMPLETO,
    PRODUCCION_COMPLETO,
    { titulo: "Equipo", items: EQUIPO },
    { titulo: "Dirección", items: DIRECCION },
    { titulo: "Administración", items: ADMINISTRACION },
  ],
  ceo: [
    { items: DIARIO },
    VENTAS_COMPLETO,
    PRODUCCION_COMPLETO,
    { titulo: "Equipo", items: EQUIPO },
    { titulo: "Dirección", items: DIRECCION },
  ],
  vendedor: [{ items: DIARIO }, VENTAS_COMPLETO, { titulo: "Equipo", items: [AGUILA, ...EQUIPO] }],
  analista: [
    { items: DIARIO },
    { titulo: "Producción", items: [CLIENTES, ANALISIS] },
    { titulo: "Equipo", items: [AGUILA, ...EQUIPO] },
  ],
  produccion: [
    { items: DIARIO },
    { titulo: "Producción", items: [CLIENTES, ESTETICA, DESARROLLO] },
    { titulo: "Equipo", items: [AGUILA, ...EQUIPO] },
  ],
  marketing: [
    { items: DIARIO },
    { titulo: "Producción", items: [CLIENTES, PLAN_CONTENIDO] },
    { titulo: "Equipo", items: [AGUILA, ...EQUIPO] },
  ],
};

/** Los cuatro accesos de la barra inferior del celular. */
export function barraMovil(perfil: Pick<Perfil, "role" | "depto">): Item[] {
  const propio: Record<string, Item> = {
    root: PROSPECCION,
    ceo: PROSPECCION,
    vendedor: PROSPECCION,
    analista: ANALISIS,
    marketing: PLAN_CONTENIDO,
    produccion: perfil.depto === "desarrollo" ? DESARROLLO : ESTETICA,
  };
  return [DIARIO[0], propio[perfil.role] || CLIENTES, DIARIO[1], DIARIO[2]];
}

export function itemsDeRol(role: string): Item[] {
  return (NAV_POR_ROL[role] || []).flatMap((g) => g.items.flatMap((i) => [i, ...(i.children || [])]));
}

/* Rutas que no están en el menú pero sí necesitan título en la cabecera */
const TITULOS_EXTRA = [
  { href: "/dashboard/cliente", label: "Ficha de cliente" },
  { href: "/dashboard/integraciones", label: "Integraciones" },
];

/** Gana la ruta más específica: /dashboard/ceo/boveda no enciende también /dashboard/ceo. */
function masEspecifica<T extends { href: string }>(pathname: string | null, opciones: T[]): T | null {
  return opciones
    .filter((o) => pathname === o.href || (o.href !== "/dashboard" && pathname?.startsWith(o.href + "/")))
    .reduce<T | null>((a, b) => (!a || b.href.length > a.href.length ? b : a), null);
}

export function resolverActivo(pathname: string | null, items: Item[]): string | null {
  return masEspecifica(pathname, items)?.href ?? null;
}

export function tituloDeRuta(pathname: string | null, role: string): string {
  return masEspecifica(pathname, [...itemsDeRol(role), ...TITULOS_EXTRA])?.label ?? "GRESANOVA";
}
