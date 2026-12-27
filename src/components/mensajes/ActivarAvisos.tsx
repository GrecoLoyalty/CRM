"use client";

import { useEffect, useState } from "react";
import { estadoAvisos, type EstadoAvisos } from "@/lib/push-cliente";

const CLAVE = "crm-avisos-despues";

// Franja que invita a activar los avisos del dispositivo. El navegador solo
// permite pedir el permiso cuando la persona toca un botón.
export default function ActivarAvisos() {
  const [estado, setEstado] = useState<EstadoAvisos>("listo");
  const [oculto, setOculto] = useState(false);

  useEffect(() => {
    setEstado(estadoAvisos());
    try {
      setOculto(window.sessionStorage.getItem(CLAVE) === "1");
    } catch {}
  }, []);

  if (oculto || estado === "listo" || estado === "no_soportado") return null;

  async function activar() {
    await Notification.requestPermission();
    const nuevo = estadoAvisos();
    setEstado(nuevo);
    if (nuevo === "listo") window.dispatchEvent(new Event("gresanova:avisos-activados"));
  }

  function despues() {
    setOculto(true);
    try {
      window.sessionStorage.setItem(CLAVE, "1");
    } catch {}
  }

  return (
    <div className="shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 md:px-6 py-2.5 bg-signal-ok/12 border-b border-signal-ok/35 text-sm">
      <p className="flex-1 min-w-56 text-gray-100">
        {estado === "pedir" && "🔔 Activa los avisos para enterarte de mensajes y tareas aunque estés en otra ventana."}
        {estado === "instalar_ios" &&
          "🔔 Para recibir avisos en tu iPhone: toca Compartir, luego “Agregar a inicio”, y abre el CRM desde ese ícono."}
        {estado === "bloqueado" &&
          "🔕 Los avisos están bloqueados en este navegador. Toca el candado junto a la dirección y permite las notificaciones."}
      </p>
      {estado === "pedir" && (
        <button onClick={activar} className="rounded-lg bg-signal-ok text-base-950 font-semibold px-4 py-1.5">
          Activar avisos
        </button>
      )}
      <button onClick={despues} className="text-gray-400 hover:text-gray-100 py-1.5">
        Ahora no
      </button>
    </div>
  );
}
