"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { useMensajes } from "@/components/mensajes/MensajesProvider";
import { iconoDeAviso, rutaDeAviso, type Aviso } from "@/lib/avisos";
import Icon from "@/components/ui/Icon";
import clsx from "clsx";

// Avisos de tareas, tickets, calendario y clientes. Los mensajes del equipo
// llevan su propio contador y no se mezclan aquí.
export default function NotificacionesBell({ userId }: { userId: string }) {
  const { avisar, abrirRuta, sonido, alternarSonido, setPanelAbierto } = useMensajes();
  const [supabase] = useState(() => createClient());
  const [abierto, setAbierto] = useState(false);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const contenedor = useRef<HTMLDivElement>(null);

  const cargar = useCallback(async () => {
    const [{ data }, { count }] = await Promise.all([
      supabase
        .from("notificaciones")
        .select("*")
        .eq("destinatario_id", userId)
        .neq("tipo", "chat_equipo")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("notificaciones")
        .select("id", { count: "exact", head: true })
        .eq("destinatario_id", userId)
        .neq("tipo", "chat_equipo")
        .eq("leida", false),
    ]);
    if (data) setAvisos(data);
    if (count !== null) setNoLeidas(count);
  }, [supabase, userId]);

  const marcar = useCallback(
    async (id?: string) => {
      let consulta = supabase.from("notificaciones").update({ leida: true }).eq("destinatario_id", userId).eq("leida", false);
      if (id) consulta = consulta.eq("id", id);
      await consulta;
      cargar();
    },
    [supabase, userId, cargar]
  );

  useEffect(() => {
    const canal = supabase
      .channel(`notif-${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notificaciones", filter: `destinatario_id=eq.${userId}` },
        (p) => {
          const n = p.new as Aviso;
          if (n.tipo === "chat_equipo") return;
          cargar();
          avisar(
            {
              etiqueta: `aviso-${n.id}`,
              titulo: n.titulo,
              texto: n.mensaje || "",
              url: rutaDeAviso(n.tipo, n.cliente_id),
              icono: iconoDeAviso(n.tipo),
              fija: n.tipo.startsWith("tarea_") && n.tipo !== "tarea_respuesta" ? true : n.tipo === "ticket",
              alAbrir: () => marcar(n.id),
            },
            "aviso"
          );
        }
      )
      .subscribe((estado) => {
        if (estado === "SUBSCRIBED") cargar();
      });
    cargar();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [supabase, userId, cargar, avisar, marcar]);

  /* Cerrar al hacer clic fuera o con Escape */
  useEffect(() => {
    if (!abierto) return;
    function alClic(e: MouseEvent) {
      if (!contenedor.current?.contains(e.target as Node)) setAbierto(false);
    }
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") setAbierto(false);
    }
    document.addEventListener("mousedown", alClic);
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("mousedown", alClic);
      document.removeEventListener("keydown", alTeclear);
    };
  }, [abierto]);

  return (
    <div className="relative" ref={contenedor}>
      <button
        onClick={() => {
          setPanelAbierto(false); // el panel de chat taparía la lista
          setAbierto(!abierto);
        }}
        className={clsx("btn-icon relative", noLeidas > 0 && "!text-signal-warn !border-signal-warn/60", abierto && "bg-base-600")}
        aria-label={noLeidas > 0 ? `Notificaciones, ${noLeidas} sin leer` : "Notificaciones"}
        aria-expanded={abierto}
      >
        <Icon name="campana" className="w-5 h-5" />
        {noLeidas > 0 && (
          <span className="absolute -top-2 -right-2 min-w-[22px] h-[22px] px-1 bg-signal-urgent text-base-950 text-xs font-bold rounded-full flex items-center justify-center tabular-nums">
            {noLeidas > 99 ? "99+" : noLeidas}
          </span>
        )}
      </button>

      {abierto && (
        <div className="absolute right-0 mt-2 w-96 max-w-[calc(100vw-1.5rem)] surface-float z-50 animate-slide-down overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-base-600">
            <p className="font-semibold">Notificaciones</p>
            <div className="flex items-center gap-3">
              {noLeidas > 0 && (
                <button onClick={() => marcar()} className="text-sm text-accent-soft hover:underline">
                  Marcar todas como leídas
                </button>
              )}
              <button
                onClick={alternarSonido}
                className="text-gray-400 hover:text-gray-100"
                aria-label={sonido ? "Silenciar avisos" : "Activar sonido de avisos"}
                title={sonido ? "Silenciar avisos" : "Activar sonido de avisos"}
              >
                <Icon name={sonido ? "sonido" : "silencio"} className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {avisos.length === 0 && <p className="px-4 py-8 text-center text-sm text-gray-500">No tienes notificaciones.</p>}
            {avisos.map((n) => (
              <button
                key={n.id}
                onClick={() => {
                  setAbierto(false);
                  if (!n.leida) marcar(n.id);
                  abrirRuta(rutaDeAviso(n.tipo, n.cliente_id));
                }}
                className={clsx(
                  "w-full flex items-start gap-3 px-4 py-3 text-left border-b border-base-700/70 hover:bg-base-700",
                  !n.leida && "bg-accent/12"
                )}
              >
                <span className="text-xl leading-none mt-0.5" aria-hidden="true">
                  {iconoDeAviso(n.tipo)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={clsx("block text-sm", n.leida ? "text-gray-300" : "font-semibold text-gray-50")}>{n.titulo}</span>
                  {n.mensaje && <span className="block text-sm text-gray-400 line-clamp-2 break-words">{n.mensaje}</span>}
                  <span className="block text-xs text-gray-500 mt-1">
                    {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: es })}
                  </span>
                </span>
                {!n.leida && <span className="w-2.5 h-2.5 rounded-full bg-accent mt-1.5 shrink-0" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
