"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ETAPAS } from "@/lib/flujo";
import { ESTADO_LABEL, type ResumenCliente } from "@/lib/types";
import { fechaCorta } from "@/lib/fecha";
import clsx from "clsx";

const normal = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function ListaClientes({ clientes, hoy }: { clientes: ResumenCliente[]; hoy: string }) {
  const [etapa, setEtapa] = useState<string>("activos");
  const [busqueda, setBusqueda] = useState("");
  const activos = clientes.filter((c) => c.estado !== "HISTORICO");

  const lista = useMemo(() => {
    const q = normal(busqueda.trim());
    return clientes.filter((c) => {
      if (q && !normal([c.nombre_empresa, c.vendedor, c.analista].join(" ")).includes(q)) return false;
      if (etapa === "activos") return c.estado !== "HISTORICO";
      if (etapa === "historico") return c.estado === "HISTORICO";
      return ETAPAS.find((e) => e.id === etapa)!.estados.includes(c.estado);
    });
  }, [clientes, busqueda, etapa]);

  const filtros = [
    { id: "activos", label: "Todos", total: activos.length },
    ...ETAPAS.map((e) => ({ id: e.id, label: e.label, total: clientes.filter((c) => e.estados.includes(c.estado)).length })),
    { id: "historico", label: "Histórico", total: clientes.length - activos.length },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl font-semibold">Clientes</h1>
        <p className="text-gray-400 mt-1">En qué va cada proyecto y quién lo lleva. Abres la ficha de los que atiendes.</p>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex gap-2 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0" role="group" aria-label="Filtrar por etapa">
          {filtros.map((f) => (
            <button
              key={f.id}
              onClick={() => setEtapa(f.id)}
              aria-pressed={etapa === f.id}
              className={clsx(
                "h-10 px-3.5 rounded-xl border text-sm whitespace-nowrap transition-colors",
                etapa === f.id ? "bg-gray-100/10 border-accent text-gray-50" : "border-base-600 text-gray-300 hover:border-base-500 hover:text-gray-50"
              )}
            >
              {f.label} <span className="text-gray-400 tabular-nums">{f.total}</span>
            </button>
          ))}
        </div>
        <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por cliente o responsable" aria-label="Buscar clientes" className="input-field lg:max-w-xs lg:ml-auto" />
      </div>

      {lista.length === 0 ? (
        <div className="card p-10 text-center text-gray-400">
          {clientes.length === 0 ? "Aún no hay clientes. Aparecen aquí al cerrar una venta en Prospección." : "Ningún cliente coincide con estos filtros."}
        </div>
      ) : (
        <div className="card overflow-hidden divide-y divide-base-600/60">
          {lista.map((c) => {
            const paso = ETAPAS.findIndex((e) => e.estados.includes(c.estado));
            const vencido = !!c.fecha_entrega_estimada && c.fecha_entrega_estimada < hoy && !["ENTREGADO", "HISTORICO"].includes(c.estado);
            const contenido = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-gray-50 truncate">{c.nombre_empresa}</span>
                  <span className="block text-sm text-gray-400 truncate">
                    {[c.vendedor && `Ventas: ${c.vendedor}`, c.analista && `Análisis: ${c.analista}`].filter(Boolean).join(" · ") || "Sin responsable asignado"}
                  </span>
                </span>
                <span className="w-32 sm:w-44 shrink-0">
                  <span className="flex gap-1" aria-hidden="true">
                    {ETAPAS.map((e, i) => (
                      <span key={e.id} className={clsx("h-1.5 flex-1 rounded-full", i <= paso ? (c.estado === "ENTREGADO" ? "bg-signal-ok" : "bg-accent") : "bg-base-600")} />
                    ))}
                  </span>
                  <span className="block text-sm text-gray-300 mt-1.5 truncate">{ESTADO_LABEL[c.estado]}</span>
                </span>
                <span className={clsx("hidden md:block w-32 text-sm text-right shrink-0", vencido ? "text-signal-urgent font-medium" : "text-gray-400")}>
                  {c.fecha_entrega_estimada ? `${vencido ? "Venció" : "Entrega"} ${fechaCorta(c.fecha_entrega_estimada).replace(/^\S+ /, "")}` : "Sin fecha"}
                </span>
                <span className="hidden sm:block w-16 text-sm text-right shrink-0 text-accent-soft">{c.puede_abrir ? "Abrir" : ""}</span>
              </>
            );
            const clase = "flex items-center gap-4 px-4 py-3";
            return c.puede_abrir ? (
              <Link key={c.id} href={`/dashboard/cliente/${c.id}`} className={clsx(clase, "hover:bg-gray-100/[0.04] transition-colors")}>
                {contenido}
              </Link>
            ) : (
              <div key={c.id} className={clase}>
                {contenido}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
