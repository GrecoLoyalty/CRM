"use client";

import { useEffect } from "react";
import Avatar from "@/components/mensajes/Avatar";
import Icon from "@/components/ui/Icon";
import clsx from "clsx";

export interface Tarjeta {
  clave: number;
  /** Las tarjetas con la misma etiqueta se reemplazan. */
  etiqueta: string;
  titulo: string;
  texto: string;
  url: string;
  persona?: { nombre: string; url: string | null };
  icono?: string;
  /** Tareas y tickets se quedan en pantalla hasta que la persona los atiende. */
  fija: boolean;
  alAbrir?: () => void;
}

function TarjetaAviso({ t, onCerrar, onAbrir }: { t: Tarjeta; onCerrar: (clave: number) => void; onAbrir: (t: Tarjeta) => void }) {
  useEffect(() => {
    if (t.fija) return;
    const reloj = setTimeout(() => onCerrar(t.clave), 9_000);
    return () => clearTimeout(reloj);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.clave, t.fija]);

  return (
    <div
      className={clsx(
        "pointer-events-auto flex items-start gap-1 rounded-2xl border bg-base-800 shadow-float animate-slide-down",
        t.fija ? "border-signal-warn shadow-glow-warn" : "border-signal-ok shadow-glow-ok"
      )}
    >
      <button onClick={() => onAbrir(t)} className="flex items-center gap-3 p-3.5 min-w-0 flex-1 text-left">
        {t.persona ? (
          <Avatar nombre={t.persona.nombre} url={t.persona.url} />
        ) : (
          <span className="w-11 h-11 rounded-full bg-base-700 flex items-center justify-center text-xl shrink-0">{t.icono}</span>
        )}
        <span className="min-w-0">
          <span className="block font-semibold text-gray-50 truncate">{t.titulo}</span>
          <span className="block text-sm text-gray-300 line-clamp-2 break-words">{t.texto}</span>
        </span>
      </button>
      <button onClick={() => onCerrar(t.clave)} className="p-3 text-gray-500 hover:text-gray-100" aria-label="Cerrar aviso">
        <Icon name="cerrar" className="w-4 h-4" />
      </button>
    </div>
  );
}

export default function TarjetasAviso({
  tarjetas,
  onCerrar,
  onAbrir,
}: {
  tarjetas: Tarjeta[];
  onCerrar: (clave: number) => void;
  onAbrir: (t: Tarjeta) => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 inset-x-3 sm:mx-auto sm:max-w-sm z-[60] flex flex-col gap-2 pointer-events-none"
    >
      {tarjetas.map((t) => (
        <TarjetaAviso key={t.clave} t={t} onCerrar={onCerrar} onAbrir={onAbrir} />
      ))}
    </div>
  );
}
