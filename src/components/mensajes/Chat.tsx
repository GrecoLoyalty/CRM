"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { format, isSameDay, isToday, isYesterday } from "date-fns";
import { es } from "date-fns/locale";
import { createClient } from "@/lib/supabase/client";
import { enviarMensajeChatEquipo } from "@/app/dashboard/chat-actions";
import Avatar from "@/components/mensajes/Avatar";
import ArchivoMensaje from "@/components/mensajes/ArchivoMensaje";
import { useMensajes } from "@/components/mensajes/MensajesProvider";
import { nombreDeChat, otraPersona, resumenMensaje, type Conversacion, type Mensaje } from "@/components/mensajes/tipos";
import Icon from "@/components/ui/Icon";
import clsx from "clsx";

const POR_PAGINA = 60;
const MAX_ARCHIVO = 20 * 1024 * 1024;
// Lo que se dejó a medias en cada chat, mientras el CRM siga abierto.
const borradores = new Map<string, string>();

function etiquetaDia(fecha: Date) {
  if (isToday(fecha)) return "Hoy";
  if (isYesterday(fecha)) return "Ayer";
  return format(fecha, "d 'de' MMMM yyyy", { locale: es });
}

function TextoConEnlaces({ texto }: { texto: string }) {
  return (
    <>
      {texto.split(/(https?:\/\/[^\s]+)/g).map((parte, i) =>
        i % 2 ? (
          <a key={i} href={parte} target="_blank" rel="noopener noreferrer" className="underline text-accent-soft break-all">
            {parte}
          </a>
        ) : (
          parte
        )
      )}
    </>
  );
}

function unir(previos: Mensaje[], nuevos: Mensaje[]) {
  const porId = new Map(previos.map((m) => [m.id, m]));
  nuevos.forEach((m) => porId.set(m.id, m));
  return [...porId.values()].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

export default function Chat({ conversacion, compacto }: { conversacion: Conversacion; compacto: boolean }) {
  const { userId, personas, enLinea, setActivaId, marcarLeido, escucharMensajes, chatALaVista, recargar } = useMensajes();
  const [supabase] = useState(() => createClient());
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [cargando, setCargando] = useState(true);
  const [hayMas, setHayMas] = useState(false);
  const [texto, setTexto] = useState(() => borradores.get(conversacion.id) || "");
  const [respondeA, setRespondeA] = useState<Mensaje | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [escribiendo, setEscribiendo] = useState<string | null>(null);
  const [verGrupo, setVerGrupo] = useState(false);
  const [porEliminar, setPorEliminar] = useState<string | null>(null);

  const id = conversacion.id;
  const esGrupo = conversacion.tipo === "grupo";
  const otro = otraPersona(conversacion, userId);
  const nombre = nombreDeChat(conversacion, userId);
  // Hasta dónde había leído al abrir: ahí va la línea "Mensajes nuevos".
  const [leidoAlAbrir] = useState(() =>
    conversacion.no_leidos > 0 ? conversacion.participantes.find((p) => p.usuario_id === userId)?.last_read_at || "1970-01-01" : null
  );

  const lista = useRef<HTMLDivElement>(null);
  const caja = useRef<HTMLTextAreaElement>(null);
  const selector = useRef<HTMLInputElement>(null);
  const pegadoAlFinal = useRef(true);
  const alturaPrevia = useRef<number | null>(null);
  const canalEscribiendo = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const ultimoAvisoEscribiendo = useRef(0);

  const nombreDe = (autorId: string | null) =>
    conversacion.participantes.find((p) => p.usuario_id === autorId)?.nombre_completo ||
    personas.find((p) => p.id === autorId)?.nombre_completo ||
    "Alguien que ya no está";

  const traer = useCallback(
    async (antesDe?: string) => {
      let consulta = supabase
        .from("mensajes_generales")
        .select("*")
        .eq("conversacion_id", id)
        .order("created_at", { ascending: false })
        .limit(POR_PAGINA);
      if (antesDe) consulta = consulta.lt("created_at", antesDe);
      const { data, error: fallo } = await consulta;
      if (fallo) return setError("No se pudieron cargar los mensajes. Revisa tu conexión.");
      if (antesDe) alturaPrevia.current = lista.current?.scrollHeight ?? null;
      setMensajes((previos) => unir(previos, (data || []) as Mensaje[]));
      setHayMas((antes) => (antesDe || !antes ? (data || []).length === POR_PAGINA : antes));
    },
    [supabase, id]
  );

  // Carga, tiempo real y marca de lectura
  useEffect(() => {
    chatALaVista.current = id;
    traer().finally(() => setCargando(false));
    marcarLeido(id);
    if (window.matchMedia("(pointer: fine)").matches) caja.current?.focus();

    const dejar = escucharMensajes((m) => {
      if (m.conversacion_id !== id) return;
      setMensajes((previos) => unir(previos, [m]));
      if (m.autor_id !== userId) {
        setEscribiendo(null);
        if (document.hasFocus()) marcarLeido(id);
      }
    });
    // Al volver a la ventana: recupera lo perdido y ahora sí cuenta como leído.
    const alVolver = () => {
      traer();
      marcarLeido(id);
    };
    window.addEventListener("focus", alVolver);
    window.addEventListener("online", alVolver);
    return () => {
      if (chatALaVista.current === id) chatALaVista.current = null;
      dejar();
      window.removeEventListener("focus", alVolver);
      window.removeEventListener("online", alVolver);
    };
  }, [id, userId, traer, marcarLeido, escucharMensajes, chatALaVista]);

  // "Escribiendo…"
  useEffect(() => {
    let reloj: ReturnType<typeof setTimeout>;
    const canal = supabase
      .channel(`escribiendo-${id}`)
      .on("broadcast", { event: "escribiendo" }, ({ payload }) => {
        setEscribiendo(payload.usuario);
        clearTimeout(reloj);
        reloj = setTimeout(() => setEscribiendo(null), 3_500);
      })
      .subscribe();
    canalEscribiendo.current = canal;
    return () => {
      clearTimeout(reloj);
      canalEscribiendo.current = null;
      supabase.removeChannel(canal);
    };
  }, [supabase, id]);

  useLayoutEffect(() => {
    const el = lista.current;
    if (!el) return;
    if (alturaPrevia.current !== null) {
      el.scrollTop += el.scrollHeight - alturaPrevia.current; // al cargar anteriores no brinca
      alturaPrevia.current = null;
    } else if (pegadoAlFinal.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [mensajes, cargando, escribiendo, respondeA]);

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 140)}px`;
  }, [texto]);

  function alEscribir(valor: string) {
    setTexto(valor);
    borradores.set(id, valor);
    if (valor && Date.now() - ultimoAvisoEscribiendo.current > 2_000) {
      ultimoAvisoEscribiendo.current = Date.now();
      canalEscribiendo.current?.send({ type: "broadcast", event: "escribiendo", payload: { usuario: userId } });
    }
  }

  async function mandar(m: Mensaje) {
    pegadoAlFinal.current = true;
    setError(null);
    setMensajes((previos) => unir(previos, [{ ...m, envio: "enviando" }]));
    let fallo: string | null;
    try {
      const respuesta = await enviarMensajeChatEquipo({
        id: m.id,
        conversacionId: id,
        contenido: m.contenido,
        respondeA: m.responde_a,
        archivo: m.archivo_path
          ? { path: m.archivo_path, nombre: m.archivo_nombre!, tipo: m.archivo_tipo!, tamano: m.archivo_tamano! }
          : null,
      });
      fallo = respuesta.error;
    } catch {
      fallo = "Sin conexión. Toca el mensaje para reintentar.";
    }
    if (fallo) setError(fallo);
    // Si el aviso en vivo ya trajo el mensaje confirmado, no hay nada que cambiar.
    setMensajes((previos) =>
      previos.map((x) => (x.id === m.id && x.envio ? { ...x, envio: fallo ? "error" : undefined } : x))
    );
  }

  function nuevoMensaje(datos: Partial<Mensaje>): Mensaje {
    const ultimo = mensajes[mensajes.length - 1];
    return {
      id: crypto.randomUUID(),
      conversacion_id: id,
      autor_id: userId,
      contenido: "",
      archivo_path: null,
      archivo_nombre: null,
      archivo_tipo: null,
      archivo_tamano: null,
      responde_a: respondeA?.id ?? null,
      eliminado_at: null,
      // Con el reloj de la computadora atrasado, igual queda hasta abajo.
      created_at: new Date(Math.max(Date.now(), ultimo ? new Date(ultimo.created_at).getTime() + 1 : 0)).toISOString(),
      ...datos,
    };
  }

  function enviarTexto() {
    const contenido = texto.trim();
    if (!contenido) return;
    if (contenido.length > 5000) return setError("El mensaje no puede superar 5,000 caracteres.");
    const m = nuevoMensaje({ contenido });
    setTexto("");
    borradores.delete(id);
    setRespondeA(null);
    mandar(m);
  }

  async function enviarArchivos(archivos: File[]) {
    setError(null);
    setSubiendo(true);
    for (const archivo of archivos) {
      if (archivo.size > MAX_ARCHIVO) {
        setError(`“${archivo.name}” pesa más de 20 MB.`);
        continue;
      }
      const seguro = archivo.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
      const path = `${id}/${crypto.randomUUID()}-${seguro}`;
      const tipo = archivo.type || "application/octet-stream";
      const { error: fallo } = await supabase.storage.from("chat-equipo").upload(path, archivo, { contentType: tipo });
      if (fallo) {
        setError(`No se pudo subir “${archivo.name}”.`);
        continue;
      }
      setRespondeA(null);
      await mandar(nuevoMensaje({ archivo_path: path, archivo_nombre: archivo.name, archivo_tipo: tipo, archivo_tamano: archivo.size }));
    }
    setSubiendo(false);
  }

  async function eliminar(m: Mensaje) {
    setPorEliminar(null);
    const { error: fallo } = await supabase.rpc("fn_eliminar_mensaje", { p_mensaje: m.id });
    if (fallo) return setError("No se pudo eliminar el mensaje.");
    if (m.archivo_path) await supabase.storage.from("chat-equipo").remove([m.archivo_path]);
    setMensajes((previos) =>
      previos.map((x) => (x.id === m.id ? { ...x, contenido: "", archivo_path: null, eliminado_at: new Date().toISOString() } : x))
    );
  }

  async function agregarAlGrupo(personaId: string) {
    const { error: fallo } = await supabase.from("conversacion_participantes").insert({ conversacion_id: id, usuario_id: personaId });
    if (fallo) setError("No se pudo agregar a esa persona.");
    else await recargar();
  }

  async function salirDelGrupo() {
    const { error: fallo } = await supabase.from("conversacion_participantes").delete().eq("conversacion_id", id).eq("usuario_id", userId);
    if (fallo) return setError("No se pudo salir del grupo.");
    setActivaId(null);
    await recargar();
  }

  const otros = conversacion.participantes.filter((p) => p.usuario_id !== userId);
  const leidoPorTodos = (m: Mensaje) =>
    otros.length > 0 && otros.every((p) => p.last_read_at && new Date(p.last_read_at) >= new Date(m.created_at));
  const primerNuevo = leidoAlAbrir
    ? mensajes.find((m) => m.autor_id !== userId && new Date(m.created_at) > new Date(leidoAlAbrir))?.id
    : undefined;
  const fuera = personas.filter((p) => !conversacion.participantes.some((x) => x.usuario_id === p.id));

  const subtitulo = escribiendo
    ? esGrupo
      ? `${nombreDe(escribiendo).split(" ")[0]} está escribiendo…`
      : "Escribiendo…"
    : esGrupo
      ? `${conversacion.participantes.length} integrantes`
      : otro && enLinea.has(otro.usuario_id)
        ? "En línea"
        : "";

  return (
    <section
      className="flex-1 flex flex-col min-w-0 min-h-0"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!subiendo && e.dataTransfer.files.length) enviarArchivos([...e.dataTransfer.files]);
      }}
    >
      <header className="flex items-center gap-3 px-3 h-16 shrink-0 bg-base-850 border-b border-base-600">
        <button
          onClick={() => setActivaId(null)}
          className={clsx("btn-ghost p-2 -ml-1", !compacto && "md:hidden")}
          aria-label="Volver a los chats"
        >
          <Icon name="chevron" className="w-5 h-5 rotate-180" />
        </button>
        <Avatar nombre={nombre} url={esGrupo ? null : otro?.avatar_url} grupo={esGrupo} className="w-10 h-10" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold truncate">{nombre}</h2>
          {subtitulo && (
            <p className={clsx("text-xs truncate", esGrupo && !escribiendo ? "text-gray-500" : "text-signal-ok")}>{subtitulo}</p>
          )}
        </div>
        {esGrupo && (
          <button onClick={() => setVerGrupo((v) => !v)} className="btn-ghost p-2" aria-label="Integrantes del grupo" aria-expanded={verGrupo}>
            <Icon name="clientes" className="w-5 h-5" />
          </button>
        )}
      </header>

      {verGrupo && (
        <div className="shrink-0 max-h-64 overflow-y-auto p-3 space-y-2 bg-base-850 border-b border-base-600 text-sm">
          <p className="text-gray-300">{conversacion.participantes.map((p) => p.nombre_completo).join(", ")}</p>
          <div className="flex flex-wrap gap-2">
            {fuera.length > 0 && (
              <select
                value=""
                onChange={(e) => agregarAlGrupo(e.target.value)}
                aria-label="Agregar a alguien al grupo"
                className="input-field w-auto"
              >
                <option value="">Agregar a alguien…</option>
                {fuera.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre_completo}
                  </option>
                ))}
              </select>
            )}
            <button onClick={salirDelGrupo} className="btn-danger text-sm">
              Salir del grupo
            </button>
          </div>
        </div>
      )}

      <div
        ref={lista}
        onScroll={(e) => {
          const el = e.currentTarget;
          pegadoAlFinal.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 md:px-6 py-4 bg-base-900"
      >
        {hayMas && (
          <div className="text-center mb-3">
            <button onClick={() => traer(mensajes[0]?.created_at)} className="btn-ghost text-sm">
              Ver mensajes anteriores
            </button>
          </div>
        )}
        {cargando && <p className="text-center text-sm text-gray-500">Cargando mensajes…</p>}
        {!cargando && mensajes.length === 0 && !error && (
          <p className="text-center text-sm text-gray-500 mt-8">Aún no hay mensajes. Escribe el primero.</p>
        )}

        {mensajes.map((m, i) => {
          const fecha = new Date(m.created_at);
          const previo = mensajes[i - 1];
          const otroDia = !previo || !isSameDay(new Date(previo.created_at), fecha);
          const mio = m.autor_id === userId;
          const seguido = !otroDia && previo?.autor_id === m.autor_id && m.id !== primerNuevo;
          const citado = m.responde_a ? mensajes.find((x) => x.id === m.responde_a) : null;
          return (
            <Fragment key={m.id}>
              {otroDia && (
                <p className="text-center my-3">
                  <span className="rounded-lg bg-base-700 px-3 py-1 text-xs text-gray-400">{etiquetaDia(fecha)}</span>
                </p>
              )}
              {m.id === primerNuevo && <p className="divisor my-3 !text-signal-ok">Mensajes nuevos</p>}
              <div className={clsx("group flex items-center gap-1", mio ? "justify-end" : "justify-start", seguido ? "mt-1" : "mt-3")}>
                {mio && !m.eliminado_at && !m.envio && (
                  <Acciones m={m} mio onResponder={setRespondeA} onEliminar={() => setPorEliminar(m.id)} />
                )}
                <div
                  onClick={m.envio === "error" ? () => mandar(m) : undefined}
                  className={clsx(
                    "max-w-[82%] md:max-w-[70%] rounded-2xl px-3 py-2 text-[15px] leading-snug",
                    mio ? "bg-emerald-900 text-gray-50" : "bg-base-700 text-gray-100",
                    m.envio === "error" && "cursor-pointer border border-signal-urgent"
                  )}
                >
                  {esGrupo && !mio && !seguido && <p className="text-xs font-semibold text-accent-soft mb-0.5">{nombreDe(m.autor_id)}</p>}
                  {m.responde_a && !m.eliminado_at && (
                    <div className="mb-1 rounded-lg bg-base-950/40 px-2 py-1 text-xs">
                      <p className="font-semibold text-accent-soft">{citado ? nombreDe(citado.autor_id) : "Mensaje anterior"}</p>
                      {citado && <p className="text-gray-300 line-clamp-2 break-words">{resumenMensaje(citado)}</p>}
                    </div>
                  )}
                  {m.eliminado_at ? (
                    <p className="italic text-gray-400">Mensaje eliminado</p>
                  ) : (
                    <>
                      {m.archivo_path && <ArchivoMensaje m={m} />}
                      {m.contenido && (
                        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                          <TextoConEnlaces texto={m.contenido} />
                        </p>
                      )}
                    </>
                  )}
                  <p className="mt-0.5 text-right text-[11px] text-gray-400 tabular-nums">
                    {m.envio === "enviando" ? "Enviando…" : m.envio === "error" ? "No se envió. Toca para reintentar" : format(fecha, "HH:mm")}
                    {mio && !m.envio && !m.eliminado_at && (
                      <span className={clsx("ml-1 font-bold", leidoPorTodos(m) && "text-accent-neon")} title={leidoPorTodos(m) ? "Leído" : "Enviado"}>
                        {leidoPorTodos(m) ? "✓✓" : "✓"}
                      </span>
                    )}
                  </p>
                  {porEliminar === m.id && (
                    <p className="mt-1 flex justify-end gap-3 text-sm">
                      <button onClick={() => setPorEliminar(null)} className="text-gray-300">
                        Cancelar
                      </button>
                      <button onClick={() => eliminar(m)} className="font-semibold text-signal-urgent">
                        Eliminar para todos
                      </button>
                    </p>
                  )}
                </div>
                {!mio && !m.eliminado_at && <Acciones m={m} onResponder={setRespondeA} />}
              </div>
            </Fragment>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="shrink-0 px-4 py-2 text-sm text-signal-urgent bg-signal-urgent/12">
          {error}
        </p>
      )}
      {respondeA && (
        <div className="shrink-0 flex items-center gap-2 px-4 py-2 bg-base-800 border-t border-base-600 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-accent-soft">Respondiendo a {respondeA.autor_id === userId ? "ti" : nombreDe(respondeA.autor_id)}</p>
            <p className="truncate text-gray-400">{resumenMensaje(respondeA)}</p>
          </div>
          <button onClick={() => setRespondeA(null)} className="btn-ghost p-2" aria-label="Cancelar respuesta">
            <Icon name="cerrar" className="w-4 h-4" />
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviarTexto();
        }}
        className="shrink-0 flex items-end gap-2 p-3 bg-base-850 border-t border-base-600"
      >
        <input
          ref={selector}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const archivos = [...(e.target.files || [])];
            e.target.value = "";
            if (archivos.length) enviarArchivos(archivos);
          }}
        />
        <button type="button" onClick={() => selector.current?.click()} disabled={subiendo} className="btn-ghost p-2.5 shrink-0" aria-label="Adjuntar foto o archivo">
          <Icon name="clip" className={clsx("w-5 h-5", subiendo && "animate-pulse")} />
        </button>
        <textarea
          ref={caja}
          rows={1}
          value={texto}
          onChange={(e) => alEscribir(e.target.value)}
          onKeyDown={(e) => {
            // En el celular, Enter hace salto de línea; se envía con el botón.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
              e.preventDefault();
              enviarTexto();
            }
          }}
          onPaste={(e) => {
            const archivos = [...e.clipboardData.files];
            if (archivos.length && !subiendo) {
              e.preventDefault();
              enviarArchivos(archivos);
            }
          }}
          placeholder={subiendo ? "Subiendo archivo…" : "Escribe un mensaje"}
          aria-label="Escribe un mensaje"
          className="input-field !text-base md:!text-[15px] resize-none !rounded-2xl"
        />
        <button
          type="submit"
          disabled={!texto.trim()}
          className="w-11 h-11 shrink-0 rounded-full bg-signal-ok text-base-950 flex items-center justify-center disabled:opacity-40"
          aria-label="Enviar"
        >
          <Icon name="enviar" className="w-5 h-5" />
        </button>
      </form>
    </section>
  );
}

function Acciones({
  m,
  mio,
  onResponder,
  onEliminar,
}: {
  m: Mensaje;
  mio?: boolean;
  onResponder: (m: Mensaje) => void;
  onEliminar?: () => void;
}) {
  const clase = "p-1.5 text-gray-500 hover:text-gray-100";
  return (
    <span className="flex shrink-0 opacity-60 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100">
      {mio && (
        <button onClick={onEliminar} className={clase} aria-label="Eliminar mensaje">
          <Icon name="basura" className="w-4 h-4" />
        </button>
      )}
      <button onClick={() => onResponder(m)} className={clase} aria-label="Responder">
        <Icon name="responder" className="w-4 h-4" />
      </button>
    </span>
  );
}
