"use client";

import { useEffect, useState } from "react";
import { format, isToday, isYesterday } from "date-fns";
import { es } from "date-fns/locale";
import { createClient } from "@/lib/supabase/client";
import Avatar from "@/components/mensajes/Avatar";
import Chat from "@/components/mensajes/Chat";
import { useMensajes } from "@/components/mensajes/MensajesProvider";
import { nombreDeChat, otraPersona, resumenMensaje } from "@/components/mensajes/tipos";
import Icon from "@/components/ui/Icon";
import clsx from "clsx";

function fechaCorta(iso: string) {
  const fecha = new Date(iso);
  if (isToday(fecha)) return format(fecha, "HH:mm");
  if (isYesterday(fecha)) return "Ayer";
  return format(fecha, "d MMM", { locale: es });
}

const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// La mensajería completa. En la página se ven lista y chat lado a lado;
// en el panel flotante ("compacta") y en el celular, uno a la vez.
export default function Mensajeria({ compacta = false, inicialId }: { compacta?: boolean; inicialId?: string }) {
  const { userId, conversaciones, personas, cargando, error, enLinea, activaId, setActivaId, recargar } = useMensajes();
  const [busqueda, setBusqueda] = useState("");
  const [creandoGrupo, setCreandoGrupo] = useState(false);
  const [miembros, setMiembros] = useState<string[]>([]);
  const [nombreGrupo, setNombreGrupo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (inicialId) setActivaId(inicialId);
  }, [inicialId, setActivaId]);

  const activa = conversaciones.find((c) => c.id === activaId);
  const filtro = normalizar(busqueda.trim());
  const chats = conversaciones.filter((c) => normalizar(nombreDeChat(c, userId)).includes(filtro));
  const conChat = new Set(conversaciones.filter((c) => c.tipo === "directo").map((c) => otraPersona(c, userId)?.usuario_id));
  const equipo = personas.filter((p) => p.id !== userId);
  const sinChat = equipo.filter((p) => !conChat.has(p.id) && normalizar(p.nombre_completo).includes(filtro));

  async function abrirNuevo(funcion: "fn_abrir_chat_directo" | "fn_crear_grupo", datos: Record<string, unknown>) {
    setOcupado(true);
    setAviso(null);
    const { data, error: fallo } = await createClient().rpc(funcion, datos);
    if (fallo) {
      setAviso("No se pudo abrir el chat. Intenta de nuevo.");
    } else {
      await recargar();
      setActivaId(data as string);
      setBusqueda("");
      setCreandoGrupo(false);
      setMiembros([]);
      setNombreGrupo("");
    }
    setOcupado(false);
  }

  const todos = equipo.length > 0 && miembros.length === equipo.length;

  return (
    <div className="flex h-full min-h-0 bg-base-900">
      {/* ---------- Lista ---------- */}
      <aside
        className={clsx(
          "flex-col min-h-0 bg-base-850 border-r border-base-600",
          compacta ? "w-full" : "w-full md:w-80 lg:w-96 md:flex shrink-0",
          activa ? "hidden" : "flex"
        )}
      >
        {creandoGrupo ? (
          <>
            <div className="flex items-center gap-2 p-3 border-b border-base-600">
              <button onClick={() => setCreandoGrupo(false)} className="btn-ghost p-2" aria-label="Volver a los chats">
                <Icon name="chevron" className="w-5 h-5 rotate-180" />
              </button>
              <h2 className="font-semibold">Nuevo grupo</h2>
            </div>
            <div className="p-3 space-y-2 border-b border-base-600">
              <input
                value={nombreGrupo}
                onChange={(e) => setNombreGrupo(e.target.value)}
                maxLength={80}
                placeholder="Nombre del grupo"
                aria-label="Nombre del grupo"
                className="input-field"
              />
              <button onClick={() => setMiembros(todos ? [] : equipo.map((p) => p.id))} className="text-sm text-accent-soft">
                {todos ? "Quitar a todos" : "Seleccionar a todo el equipo"}
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {equipo.map((p) => (
                <label key={p.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-base-750 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={miembros.includes(p.id)}
                    onChange={(e) => setMiembros((m) => (e.target.checked ? [...m, p.id] : m.filter((id) => id !== p.id)))}
                    className="w-4 h-4 accent-accent"
                  />
                  <Avatar nombre={p.nombre_completo} url={p.avatar_url} className="w-9 h-9" />
                  <span className="truncar">{p.nombre_completo}</span>
                </label>
              ))}
            </div>
            <div className="p-3 border-t border-base-600">
              {aviso && <p className="text-sm text-signal-urgent mb-2">{aviso}</p>}
              <button
                onClick={() => abrirNuevo("fn_crear_grupo", { p_nombre: nombreGrupo, p_miembros: miembros })}
                disabled={ocupado || !nombreGrupo.trim() || miembros.length === 0}
                className="btn-primary w-full"
              >
                Crear grupo{miembros.length > 0 ? ` (${miembros.length + 1})` : ""}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="p-3 space-y-3 border-b border-base-600">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-semibold text-lg">Chats</h2>
                <button onClick={() => setCreandoGrupo(true)} className="btn-secondary text-sm px-3 py-1.5">
                  <Icon name="mas" className="w-4 h-4" /> Grupo
                </button>
              </div>
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar a alguien del equipo"
                aria-label="Buscar chats o personas"
                className="input-field"
              />
              {aviso && <p className="text-sm text-signal-urgent">{aviso}</p>}
            </div>

            <div className="flex-1 overflow-y-auto">
              {cargando && <p className="p-4 text-sm text-gray-500">Cargando chats…</p>}
              {error && (
                <div className="p-4 text-sm text-signal-urgent">
                  {error}{" "}
                  <button onClick={recargar} className="underline">
                    Reintentar
                  </button>
                </div>
              )}

              {chats.map((c) => {
                const nombre = nombreDeChat(c, userId);
                const otro = otraPersona(c, userId);
                const autor = c.ultimo && c.participantes.find((p) => p.usuario_id === c.ultimo!.autor_id);
                const prefijo =
                  c.ultimo?.autor_id === userId ? "Tú: " : c.tipo === "grupo" && autor ? `${autor.nombre_completo.split(" ")[0]}: ` : "";
                return (
                  <button
                    key={c.id}
                    onClick={() => setActivaId(c.id)}
                    className={clsx(
                      "w-full flex items-center gap-3 px-3 py-3 text-left border-b border-base-700/70 hover:bg-base-750",
                      c.id === activaId && "bg-base-700"
                    )}
                  >
                    <Avatar
                      nombre={nombre}
                      url={c.tipo === "directo" ? otro?.avatar_url : null}
                      grupo={c.tipo === "grupo"}
                      enLinea={c.tipo === "directo" && !!otro && enLinea.has(otro.usuario_id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={clsx("truncate", c.no_leidos ? "font-semibold text-gray-50" : "text-gray-100")}>{nombre}</span>
                        {c.ultimo && (
                          <span className={clsx("text-xs shrink-0", c.no_leidos ? "text-signal-ok" : "text-gray-500")}>
                            {fechaCorta(c.ultimo.created_at)}
                          </span>
                        )}
                      </span>
                      <span className="flex items-center justify-between gap-2 mt-0.5">
                        <span className={clsx("text-sm truncate", c.no_leidos ? "text-gray-200" : "text-gray-500")}>
                          {c.ultimo ? prefijo + resumenMensaje(c.ultimo) : "Sin mensajes todavía"}
                        </span>
                        {c.no_leidos > 0 && (
                          <span className="min-w-5 h-5 px-1.5 rounded-full bg-signal-ok text-base-950 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {c.no_leidos > 99 ? "99+" : c.no_leidos}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })}

              {sinChat.length > 0 && <p className="px-3 pt-4 pb-1 text-xs font-medium text-gray-500">Escríbele a alguien del equipo</p>}
              {sinChat.map((p) => (
                <button
                  key={p.id}
                  disabled={ocupado}
                  onClick={() => abrirNuevo("fn_abrir_chat_directo", { p_otro: p.id })}
                  className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-base-750"
                >
                  <Avatar nombre={p.nombre_completo} url={p.avatar_url} enLinea={enLinea.has(p.id)} className="w-9 h-9" />
                  <span className="truncar text-gray-300">{p.nombre_completo}</span>
                </button>
              ))}
              {!cargando && !error && chats.length === 0 && sinChat.length === 0 && (
                <p className="p-6 text-center text-sm text-gray-500">Nadie coincide con esa búsqueda.</p>
              )}
            </div>
          </>
        )}
      </aside>

      {/* ---------- Chat ---------- */}
      {activa ? (
        <Chat key={activa.id} conversacion={activa} compacto={compacta} />
      ) : (
        !compacta && (
          <div className="hidden md:flex flex-1 items-center justify-center text-gray-500">
            Elige un chat para empezar a escribir.
          </div>
        )
      )}
    </div>
  );
}
