import type { EstadoCliente } from "@/lib/types";

// Las etapas por las que pasa un cliente después de cerrar la venta.
export const ETAPAS: { id: string; label: string; estados: EstadoCliente[] }[] = [
  { id: "analisis", label: "Análisis", estados: ["TRANSFERIDO", "EN_ANALISIS"] },
  { id: "produccion", label: "Producción", estados: ["EN_PRODUCCION"] },
  { id: "supervision", label: "Supervisión", estados: ["EN_SUPERVISION"] },
  { id: "entregado", label: "Entregado", estados: ["ENTREGADO"] },
];
