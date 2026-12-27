"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Icon from "@/components/ui/Icon";
import type { Mensaje } from "@/components/mensajes/tipos";

const IMAGENES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// Los archivos son privados: se piden con un enlace temporal que solo
// obtiene quien participa en la conversación.
export default function ArchivoMensaje({ m }: { m: Mensaje }) {
  const [url, setUrl] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);
  const esImagen = IMAGENES.includes(m.archivo_tipo || "");

  useEffect(() => {
    if (!esImagen || !m.archivo_path) return;
    let vigente = true;
    createClient()
      .storage.from("chat-equipo")
      .createSignedUrl(m.archivo_path, 3600)
      .then(({ data }) => {
        if (!vigente) return;
        if (data) setUrl(data.signedUrl);
        else setFallo(true);
      });
    return () => {
      vigente = false;
    };
  }, [esImagen, m.archivo_path]);

  async function descargar() {
    setFallo(false);
    const { data } = await createClient()
      .storage.from("chat-equipo")
      .createSignedUrl(m.archivo_path!, 300, { download: m.archivo_nombre || true });
    if (data) window.location.assign(data.signedUrl);
    else setFallo(true);
  }

  if (esImagen && !fallo) {
    return url ? (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block mb-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={m.archivo_nombre || "Foto"} onError={() => setFallo(true)} className="rounded-xl w-64 max-w-full h-52 object-cover" />
      </a>
    ) : (
      <span className="block w-64 max-w-full h-52 rounded-xl skeleton mb-1" />
    );
  }

  return (
    <button onClick={descargar} className="flex items-center gap-2 mb-1 rounded-lg bg-base-950/40 px-3 py-2 text-left max-w-full">
      <Icon name="clip" className="w-5 h-5 shrink-0" />
      <span className="min-w-0">
        <span className="block truncate text-sm">{m.archivo_nombre}</span>
        <span className="block text-xs text-gray-400">
          {fallo ? "No disponible. Toca para reintentar" : `${Math.max(1, Math.round((m.archivo_tamano || 0) / 1024)).toLocaleString("es-MX")} KB`}
        </span>
      </span>
    </button>
  );
}
