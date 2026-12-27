"use client";

import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import Link from "next/link";

interface ClienteResumen {
  id: string;
  nombre: string;
  subtitulo: string;
  puedeAbrir: boolean;
}

interface Props {
  conteoPorDepto: Record<string, number>;
  cuellosBotella: Record<string, number>;
  clientesPorDepto: Record<string, ClienteResumen[]>;
  departamentosUsuario?: string[];
}

const NODOS = [
  { id: "ventas", label: "Prospección", x: 90, y: 200 },
  { id: "analisis", label: "Análisis", x: 320, y: 200 },
  { id: "estetica", label: "Estética Visual", x: 560, y: 90 },
  { id: "desarrollo", label: "Desarrollo", x: 560, y: 310 },
];

const ENLACES = [
  ["ventas", "analisis"],
  ["analisis", "estetica"],
  ["analisis", "desarrollo"],
];

export default function VistaAguila({ conteoPorDepto, cuellosBotella, clientesPorDepto, departamentosUsuario = [] }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [deptoSeleccionado, setDeptoSeleccionado] = useState<string | null>(null);

  useEffect(() => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const g = svg.append("g");

    // Enlaces (tuberías de flujo)
    ENLACES.forEach(([origenId, destinoId]) => {
      const origen = NODOS.find((n) => n.id === origenId)!;
      const destino = NODOS.find((n) => n.id === destinoId)!;

      g.append("line")
        .attr("x1", origen.x)
        .attr("y1", origen.y)
        .attr("x2", destino.x)
        .attr("y2", destino.y)
        .attr("stroke", "#3B4060")
        .attr("stroke-width", 3);

      const numParticulas = Math.min(4, Math.max(1, conteoPorDepto[destinoId] || 1));
      for (let i = 0; i < numParticulas; i++) {
        const particula = g.append("circle").attr("r", 3).attr("fill", "#C3A25A").attr("opacity", 0.85);
        const duracion = 2800;
        const retraso = (duracion / numParticulas) * i;

        function animar() {
          particula
            .attr("cx", origen.x)
            .attr("cy", origen.y)
            .transition()
            .delay(retraso)
            .duration(duracion)
            .ease(d3.easeLinear)
            .attr("cx", destino.x)
            .attr("cy", destino.y)
            .on("end", animar);
        }
        animar();
      }
    });

    // Nodos — ahora clicables
    const nodo = g
      .selectAll("g.nodo")
      .data(NODOS)
      .enter()
      .append("g")
      .attr("transform", (d) => `translate(${d.x},${d.y})`)
      .style("cursor", "pointer")
      .on("click", (_event, d) => setDeptoSeleccionado((actual) => (actual === d.id ? null : d.id)));

    nodo
      .filter((d) => departamentosUsuario.includes(d.id))
      .append("circle")
      .attr("r", 50)
      .attr("fill", "none")
      .attr("stroke", "#EBD8A8")
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", "4 3");

    nodo
      .append("circle")
      .attr("r", 42)
      .attr("fill", "#1F2233")
      .attr("stroke", (d) => (cuellosBotella[d.id] > 0 ? "#F0776B" : "#C3A25A"))
      .attr("stroke-width", 2)
      .attr("class", "transition-all");

    nodo
      .append("text")
      .attr("text-anchor", "middle")
      .attr("dy", -2)
      .attr("fill", "#F1EFEA")
      .style("font-family", "var(--font-display), Georgia, serif")
      .attr("font-size", 30)
      .style("font-variant-numeric", "lining-nums")
      .attr("font-weight", 600)
      .style("pointer-events", "none")
      .text((d) => conteoPorDepto[d.id] ?? 0);

    nodo
      .append("text")
      .attr("text-anchor", "middle")
      .attr("dy", 16)
      .attr("fill", "#9A9EAF")
      .attr("font-size", 10)
      .style("pointer-events", "none")
      .text((d) => (d.id === "ventas" ? "prospectos" : "clientes"));

    nodo
      .append("text")
      .attr("text-anchor", "middle")
      .attr("dy", 62)
      .attr("fill", "#CDCFD7")
      .attr("font-size", 12)
      .attr("font-weight", 500)
      .style("pointer-events", "none")
      .text((d) => d.label);

    nodo
      .filter((d) => cuellosBotella[d.id] > 0)
      .append("text")
      .attr("text-anchor", "middle")
      .attr("dy", 78)
      .attr("fill", "#F0776B")
      .attr("font-size", 10)
      .style("pointer-events", "none")
      .text((d) => `${cuellosBotella[d.id]} con entrega vencida`);
  }, [conteoPorDepto, cuellosBotella, departamentosUsuario]);

  const nodoActivo = NODOS.find((n) => n.id === deptoSeleccionado);
  const listaActiva = deptoSeleccionado ? clientesPorDepto[deptoSeleccionado] || [] : [];

  return (
    <div className="card p-4 sm:p-6">
      <svg ref={svgRef} viewBox="0 0 680 400" preserveAspectRatio="xMidYMid meet" className="w-full h-[260px] sm:h-[380px]" />
      {departamentosUsuario.length > 0 && (
        <p className="mt-2 flex items-center gap-2 text-xs text-gray-400">
          <span aria-hidden="true" className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-accent-neon" />
          Tu departamento
        </p>
      )}

      {deptoSeleccionado && (
        <div className="mt-4 border-t border-base-600 pt-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display font-semibold text-sm">
              {nodoActivo?.label}
            </h3>
            <button onClick={() => setDeptoSeleccionado(null)} className="text-xs text-gray-500 hover:text-gray-300">
              Cerrar
            </button>
          </div>

          {listaActiva.length === 0 && (
            <p className="text-sm text-gray-400">
              {deptoSeleccionado === "ventas" ? "El detalle de cada prospecto está en Prospección." : "No hay clientes en este departamento ahora mismo."}
            </p>
          )}

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {listaActiva.map((c) => {
              const contenido = (
                <>
                  <span className="min-w-0">
                    <span className="block text-gray-50 truncate">{c.nombre}</span>
                    <span className="block text-sm text-gray-400 truncate">{c.subtitulo}</span>
                  </span>
                  {c.puedeAbrir && <span className="text-sm text-accent-soft shrink-0 ml-2">Abrir</span>}
                </>
              );
              const clase = "flex items-center justify-between border-b border-base-600/60 last:border-0 py-2.5";
              return c.puedeAbrir ? (
                <Link key={c.id} href={`/dashboard/cliente/${c.id}`} className={clase}>
                  {contenido}
                </Link>
              ) : (
                <div key={c.id} className={clase}>
                  {contenido}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
