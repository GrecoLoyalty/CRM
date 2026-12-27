import type { ResumenCliente } from "@/lib/types";
import { hoyMx } from "@/lib/fecha";

// Único cálculo de la Vista de Águila, siempre sobre clientes únicos, para
// que Dirección y todo el equipo vean los mismos números. Los datos vienen de
// fn_resumen_clientes: el avance de todos, sin teléfonos, notas ni brief.
export function calcularVistaAguila(lista: ResumenCliente[], prospectosActivos: number) {
  const hoy = hoyMx();
  const enCurso = (c: ResumenCliente) => c.estado === "EN_PRODUCCION" || c.estado === "EN_SUPERVISION";
  const vencido = (c: ResumenCliente) => !!c.fecha_entrega_estimada && c.fecha_entrega_estimada < hoy;
  const porDepto: Record<string, ResumenCliente[]> = {
    analisis: lista.filter((c) => c.estado === "TRANSFERIDO" || c.estado === "EN_ANALISIS"),
    estetica: lista.filter((c) => c.ruta_visual && enCurso(c)),
    desarrollo: lista.filter((c) => c.ruta_software && enCurso(c)),
  };
  const subtitulo = (depto: string, c: ResumenCliente) =>
    depto === "analisis"
      ? c.tiene_briefing
        ? "Brief en progreso"
        : "Esperando brief"
      : vencido(c)
        ? "Entrega vencida"
        : c.estado === "EN_SUPERVISION"
          ? "En revisión final"
          : "En producción";

  return {
    conteoPorDepto: { ventas: prospectosActivos, ...Object.fromEntries(Object.entries(porDepto).map(([d, l]) => [d, l.length])) } as Record<string, number>,
    cuellosBotella: { ventas: 0, ...Object.fromEntries(Object.entries(porDepto).map(([d, l]) => [d, l.filter(vencido).length])) } as Record<string, number>,
    clientesPorDepto: Object.fromEntries(
      Object.entries(porDepto).map(([d, l]) => [d, l.map((c) => ({ id: c.id, nombre: c.nombre_empresa, subtitulo: subtitulo(d, c), puedeAbrir: c.puede_abrir }))])
    ) as Record<string, { id: string; nombre: string; subtitulo: string; puedeAbrir: boolean }[]>,
  };
}
