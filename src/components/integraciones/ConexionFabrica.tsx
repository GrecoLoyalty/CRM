"use client";

import { useState } from "react";
import { crearClaveFabrica, quitarClaveFabrica } from "@/app/dashboard/integraciones/actions";

interface Conexion {
  id: string;
  clave_final: string;
  created_at: string;
  ultimo_uso_at: string | null;
}

const fecha = (iso: string) => new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

// Dos pasos: Drive (dónde se guardan los videos) y la clave que usa la fábrica.
export default function ConexionFabrica({ googleListo, drive, conexiones }: { googleListo: boolean; drive: boolean; conexiones: Conexion[] }) {
  const [clave, setClave] = useState("");
  const [copiada, setCopiada] = useState(false);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function crear() {
    setOcupado(true);
    setError("");
    const r = await crearClaveFabrica().catch(() => ({ error: "No hubo conexión. Intenta otra vez.", clave: undefined }));
    if (r.clave) setClave(r.clave);
    setCopiada(false);
    setError(r.error || "");
    setOcupado(false);
  }
  async function quitar(id: string) {
    if (!window.confirm("¿Quitar esta clave? La fábrica que la usa dejará de enviar reels al CRM.")) return;
    setError((await quitarClaveFabrica(id)).error || "");
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(clave);
      setCopiada(true);
    } catch {
      setError("No se pudo copiar. Selecciónala y cópiala a mano.");
    }
  }

  return (
    <section className="card p-5 space-y-5">
      <div>
        <h2 className="text-2xl font-semibold">Fábrica de Reels</h2>
        <p className="text-sm text-gray-400 mt-1">Al aprobar un reel, su video se guarda en Drive y el CRM lo programa y avisa al equipo.</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-gray-100">1. Google Drive {drive && <span className="text-signal-ok">· conectado</span>}</p>
          <p className="text-sm text-gray-400">El CRM solo puede ver los videos y carpetas que él mismo crea.</p>
        </div>
        {!drive && (googleListo
          ? <a href="/api/google/connect?drive" className="btn-primary text-sm">Conectar Drive</a>
          : <p className="text-sm text-signal-warn">Primero configura Google: pasos en GOOGLE_SETUP.md</p>)}
      </div>

      <div className="space-y-3 border-t border-base-600/60 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-gray-100">2. Clave de la fábrica</p>
            <p className="text-sm text-gray-400">Pégala en la Fábrica de Reels, en “Conexión con el CRM”.</p>
          </div>
          <button onClick={crear} disabled={ocupado} className={conexiones.length ? "btn-secondary text-sm" : "btn-primary text-sm"}>
            {ocupado ? "Creando…" : conexiones.length ? "Crear otra clave" : "Crear clave"}
          </button>
        </div>
        {clave && (
          <div className="rounded-xl border border-accent/40 bg-accent/10 p-4 space-y-3">
            <p className="text-sm text-gray-100">Cópiala ahora: no se vuelve a mostrar. No la compartas.</p>
            <div className="flex flex-wrap gap-2">
              <input readOnly value={clave} onFocus={(e) => e.target.select()} aria-label="Clave de la fábrica" className="input-field font-mono text-sm flex-1 min-w-0" />
              <button onClick={copiar} className="btn-primary text-sm">{copiada ? "Copiada" : "Copiar"}</button>
            </div>
          </div>
        )}
        {conexiones.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-gray-300">
              Clave que termina en <span className="font-mono">{c.clave_final}</span>
              <span className="text-gray-400"> · {c.ultimo_uso_at ? `usada ${fecha(c.ultimo_uso_at)}` : "sin usar"}</span>
            </p>
            <button onClick={() => quitar(c.id)} className="text-signal-urgent hover:underline py-1">Quitar</button>
          </div>
        ))}
        {error && <p role="alert" className="text-sm text-signal-urgent">{error}</p>}
      </div>
    </section>
  );
}
