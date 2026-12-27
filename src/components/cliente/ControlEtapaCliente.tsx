"use client";

import { useState, useTransition } from "react";
import { cambiarEtapaCliente } from "@/app/dashboard/cliente/actions";
import { ESTADO_COLOR, ESTADO_LABEL, type EstadoCliente } from "@/lib/types";
import clsx from "clsx";

const PIPELINE = (Object.keys(ESTADO_LABEL) as EstadoCliente[]).map((estado) => ({ estado, label: ESTADO_LABEL[estado] }));

export default function ControlEtapaCliente({
  clienteId,
  estadoActual,
  puedeGestionar,
}: {
  clienteId: string;
  estadoActual: EstadoCliente;
  puedeGestionar: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const idx = PIPELINE.findIndex((p) => p.estado === estadoActual);

  function mover(nuevoIdx: number) {
    const destino = PIPELINE[nuevoIdx];
    if (!destino) return;
    setError(null);
    startTransition(async () => {
      try {
        const r = await cambiarEtapaCliente(clienteId, destino.estado);
        if (r.error) setError(r.error);
      } catch {
        setError("No se pudo actualizar la etapa. Revisa tu conexión.");
      }
    });
  }

  return (
    <section className="card p-5">
      <h2 className="font-display font-semibold text-xl mb-3">Etapa</h2>

      <div className="flex flex-wrap gap-1.5">
        {PIPELINE.map((p, i) => (
          <span
            key={p.estado}
            className={clsx(
              "text-sm px-3 py-1 rounded-lg border whitespace-nowrap",
              i === idx ? `${ESTADO_COLOR[p.estado]} border-transparent font-medium` : "border-base-600 text-gray-600"
            )}
          >
            {p.label}
          </span>
        ))}
      </div>

      {puedeGestionar ? (
        <div className="flex flex-wrap items-center gap-2 mt-4">
          <button
            onClick={() => mover(idx - 1)}
            disabled={pending || idx <= 0}
            className="btn-secondary text-sm disabled:opacity-30 disabled:cursor-not-allowed"
          >
            ← Retroceder
          </button>
          <button
            onClick={() => mover(idx + 1)}
            disabled={pending || idx >= PIPELINE.length - 1}
            className="btn-secondary text-sm disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Avanzar →
          </button>
        </div>
      ) : (
        <p className="text-xs text-gray-500 mt-3">Solo Dirección o el equipo encargado de este cliente pueden mover su etapa.</p>
      )}

      {error && <p className="text-sm text-signal-urgent mt-2">{error}</p>}
    </section>
  );
}
