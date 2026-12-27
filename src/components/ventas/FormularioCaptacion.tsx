"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { crearProspecto } from "@/app/dashboard/ventas/actions";
import Icon from "@/components/ui/Icon";

export default function FormularioCaptacion({ giros, onCerrar }: { giros: { id: string; nombre: string }[]; onCerrar: () => void }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setEnviando(true);
    setError(null);
    try {
      const r = await crearProspecto(datos);
      if (r.error) return setError(r.error);
      router.refresh();
      onCerrar();
    } catch {
      setError("Sin conexión. Tus datos siguen aquí: intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="card p-5 animate-slide-down">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-2xl font-semibold">Nuevo prospecto</h2>
        <button type="button" onClick={onCerrar} className="p-2 text-gray-400 hover:text-gray-50" aria-label="Cerrar">
          <Icon name="cerrar" className="w-5 h-5" />
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Campo label="Negocio *"><input name="nombre_empresa" required autoFocus className="input-field" /></Campo>
        <Campo label="Teléfono *"><input name="telefono" type="tel" required placeholder="777 123 4567" className="input-field" /></Campo>
        <Campo label="Persona de contacto"><input name="nombre_contacto" className="input-field" /></Campo>
        <Campo label="Giro">
          <select name="giro_id" className="input-field">
            <option value="">Por definir</option>
            {giros.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
          </select>
        </Campo>
        <Campo label="Zona"><input name="zona" placeholder="Centro, Cuernavaca" className="input-field" /></Campo>
        <Campo label="Correo"><input name="email" type="email" className="input-field" /></Campo>
        <Campo label="¿Cómo llegó?">
          <select name="fuente_lead" className="input-field">
            <option value="">Sin especificar</option>
            <option value="referido">Referido</option>
            <option value="redes">Redes</option>
            <option value="llamada">Llamada</option>
            <option value="evento">Evento</option>
            <option value="otro">Otro</option>
          </select>
        </Campo>
        <Campo label="Presupuesto estimado">
          <select name="presupuesto_estimado" className="input-field">
            <option value="">Sin especificar</option>
            <option value="bajo">Bajo</option>
            <option value="medio">Medio</option>
            <option value="alto">Alto</option>
          </select>
        </Campo>
        <div className="sm:col-span-2">
          <Campo label="¿Qué necesita?"><textarea name="necesidad_detectada" rows={2} className="input-field" /></Campo>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-signal-urgent mt-3">{error}</p>}
      <button type="submit" disabled={enviando} className="btn-primary mt-4">{enviando ? "Guardando…" : "Guardar prospecto"}</button>
    </form>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm text-gray-300 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
