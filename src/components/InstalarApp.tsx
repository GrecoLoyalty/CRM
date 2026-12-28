"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/ui/Icon";
import clsx from "clsx";

type AvisoInstalacion = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };
type VentanaInstalable = Window & { __instalacion?: AvisoInstalacion | null };

// Instala el CRM como aplicación en Android, Windows y Mac. En iPhone Apple
// solo lo permite desde Compartir, así que ahí se explica cómo.
export default function InstalarApp({ compacta = false, className }: { compacta?: boolean; className?: string }) {
  const [modo, setModo] = useState<"nada" | "boton" | "ios">("nada");
  const [pasos, setPasos] = useState(false);

  useEffect(() => {
    const revisar = () => {
      if (window.matchMedia("(display-mode: standalone)").matches) return setModo("nada");
      if ((window as VentanaInstalable).__instalacion) return setModo("boton");
      setModo(/iphone|ipad|ipod/i.test(navigator.userAgent) ? "ios" : "nada");
    };
    revisar();
    window.addEventListener("gresanova:instalable", revisar);
    return () => window.removeEventListener("gresanova:instalable", revisar);
  }, []);

  if (modo === "nada") return null;

  async function instalar() {
    if (modo === "ios") return setPasos((v) => !v);
    const ventana = window as VentanaInstalable;
    const aviso = ventana.__instalacion;
    if (!aviso) return;
    // Cada aviso del navegador sirve una sola vez.
    ventana.__instalacion = null;
    setModo("nada");
    await aviso.prompt();
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={instalar}
        title={compacta ? "Instalar app" : undefined}
        aria-label={compacta ? "Instalar app" : undefined}
        aria-expanded={modo === "ios" ? pasos : undefined}
        className={clsx(
          "flex items-center gap-3 rounded-xl h-10 text-sm text-accent-soft hover:bg-gray-100/5 transition-colors",
          compacta ? "justify-center w-10" : "w-full px-3"
        )}
      >
        <Icon name="importar" className="w-[19px] h-[19px] shrink-0" />
        {!compacta && "Instalar app"}
      </button>
      {pasos && !compacta && (
        <p className="px-3 pb-2 text-xs text-gray-300 leading-relaxed">
          En Safari toca Compartir y luego “Agregar a inicio”. Ábrelo desde ese ícono para recibir avisos.
        </p>
      )}
    </div>
  );
}
