"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reasignarTareaEncargado } from "@/app/dashboard/root/clientes/actions";

// Dirección decide quién hace la tarea sin salir de la ficha.
export default function ResponsableTarea({
  tareaId,
  asignadoA,
  personas,
}: {
  tareaId: string;
  asignadoA: string | null;
  personas: { id: string; nombre_completo: string }[];
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState(false);

  return (
    <span>
      <select
        value={asignadoA || ""}
        disabled={pendiente}
        aria-label="Responsable de la tarea"
        onChange={(e) => {
          const id = e.target.value || null;
          setError(false);
          iniciar(async () => {
            try {
              await reasignarTareaEncargado(tareaId, id);
              router.refresh();
            } catch {
              setError(true);
            }
          });
        }}
        className={`input-field !w-auto max-w-[12rem] !py-1.5 ${asignadoA ? "" : "!border-signal-warn text-signal-warn"}`}
      >
        <option value="">Sin responsable</option>
        {personas.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nombre_completo}
          </option>
        ))}
      </select>
      {error && <span className="block text-xs text-signal-urgent mt-1">No se pudo asignar.</span>}
    </span>
  );
}
