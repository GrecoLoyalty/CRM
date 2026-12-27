"use client";

import Link from "next/link";
import Mensajeria from "@/components/mensajes/Mensajeria";
import { useMensajes } from "@/components/mensajes/MensajesProvider";
import Icon from "@/components/ui/Icon";

// Botón flotante con contador. En computadora abre un panel sin sacar a la
// persona de lo que estaba haciendo; en celular va a la pantalla completa.
export default function PanelMensajes() {
  const { totalNoLeidos, panelAbierto, setPanelAbierto, activaId } = useMensajes();
  const contador = totalNoLeidos > 0 && (
    <span className="absolute -top-1.5 -right-1.5 min-w-6 h-6 px-1.5 rounded-full bg-signal-urgent text-white text-xs font-bold flex items-center justify-center tabular-nums">
      {totalNoLeidos > 99 ? "99+" : totalNoLeidos}
    </span>
  );
  const etiqueta = totalNoLeidos > 0 ? `Mensajes del equipo, ${totalNoLeidos} sin leer` : "Mensajes del equipo";
  const boton = "relative w-14 h-14 rounded-full bg-signal-ok text-base-950 shadow-float items-center justify-center";

  return (
    <div className="fixed bottom-4 right-20 md:bottom-5 md:right-24 z-40 flex flex-col items-end">
      {panelAbierto && (
        <div className="hidden md:flex flex-col w-[26rem] h-[min(40rem,calc(100dvh-8rem))] mb-3 rounded-2xl overflow-hidden border border-base-500 shadow-float">
          <div className="flex items-center justify-between px-3 py-2 bg-base-800 border-b border-base-600 text-sm">
            <Link
              href={activaId ? `/dashboard/mensajes?c=${activaId}` : "/dashboard/mensajes"}
              onClick={() => setPanelAbierto(false)}
              className="text-accent-soft hover:underline"
            >
              Ver en pantalla completa
            </Link>
            <button onClick={() => setPanelAbierto(false)} className="btn-ghost p-1.5" aria-label="Cerrar mensajes">
              <Icon name="cerrar" className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <Mensajeria compacta />
          </div>
        </div>
      )}
      <button onClick={() => setPanelAbierto(!panelAbierto)} className={`${boton} hidden md:flex`} aria-label={etiqueta} aria-expanded={panelAbierto}>
        <Icon name="mensajes" className="w-6 h-6" strokeWidth={2.25} />
        {contador}
      </button>
      <Link href="/dashboard/mensajes" className={`${boton} flex md:hidden`} aria-label={etiqueta}>
        <Icon name="mensajes" className="w-6 h-6" strokeWidth={2.25} />
        {contador}
      </Link>
    </div>
  );
}
