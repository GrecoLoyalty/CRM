"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { enviarMensajeChatCliente } from "@/app/dashboard/chat-actions";
import { useMensajes } from "@/components/mensajes/MensajesProvider";
import Icon from "@/components/ui/Icon";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function ChatWidget({ userId, ocultarBoton }: { userId: string; ocultarBoton?: boolean }) {
  const { personas } = useMensajes();
  const final = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [clientes, setClientes] = useState<any[]>([]);
  const [clienteId, setClienteId] = useState<string>("");
  const [mensajes, setMensajes] = useState<any[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    if (!abierto) return;
    (async () => {
      const { data } = await supabase.from("clientes").select("id, nombre_empresa").not("estado", "in", "(PROSPECTO,HISTORICO)").order("nombre_empresa");
      setClientes(data || []);
    })();
  }, [abierto]);

  // Permite que otras partes de la app (ej. "Abrir chat" en una tarea) abran
  // este widget directamente en la conversación de un cliente específico.
  useEffect(() => {
    function onAbrirChatCliente(e: Event) {
      const id = (e as CustomEvent<string>).detail;
      if (!id) return;
      setAbierto(true);
      setClienteId(id);
    }
    window.addEventListener("gresanova:abrir-chat-cliente", onAbrirChatCliente);
    return () => window.removeEventListener("gresanova:abrir-chat-cliente", onAbrirChatCliente);
  }, []);

  useEffect(() => {
    if (!clienteId) return;
    (async () => {
      const { data } = await supabase.from("chat_mensajes").select("*").eq("cliente_id", clienteId).order("created_at");
      setMensajes(data || []);
    })();

    const canal = supabase
      .channel(`chat-${clienteId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_mensajes", filter: `cliente_id=eq.${clienteId}` }, (payload) => {
        setMensajes((m) => [...m, payload.new]);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId]);

  useEffect(() => {
    final.current?.scrollIntoView({ block: "nearest" });
  }, [mensajes, abierto]);

  async function enviar() {
    if (!texto.trim() || !clienteId || enviando) return;
    setEnviando(true);
    setErrorEnvio(null);
    try {
      await enviarMensajeChatCliente(clienteId, texto);
      setTexto("");
    } catch (err: any) {
      setErrorEnvio(err?.message || "No se pudo enviar el mensaje.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed bottom-24 right-4 md:bottom-5 md:right-5 z-40">
      {abierto && (
        <div className="w-[88vw] max-w-80 h-[65vh] max-h-96 card flex flex-col mb-2 shadow-2xl">
          <div className="p-3 border-b border-base-600">
            <select value={clienteId} onChange={(e) => setClienteId(e.target.value)} className="input-field text-sm py-1">
              <option value="">Selecciona un cliente...</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre_empresa}</option>
              ))}
            </select>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {mensajes.map((m) => (
              <div key={m.id} className={`text-sm px-3 py-1.5 rounded-lg max-w-[85%] ${m.autor_id === userId ? "bg-accent/20 ml-auto" : "bg-base-700"} ${m.es_ceo ? "border border-signal-warn/40" : ""}`}>
                <span className="text-[11px] text-gray-400 block">
                  {m.autor_id === userId ? "Tú" : personas.find((p) => p.id === m.autor_id)?.nombre_completo || "Equipo"}
                  {m.es_ceo && <span className="text-signal-warn"> · Dirección</span>}
                  {" · "}
                  {format(new Date(m.created_at), "d MMM HH:mm", { locale: es })}
                </span>
                <span className="whitespace-pre-wrap break-words">{m.contenido}</span>
              </div>
            ))}
            {clienteId && mensajes.length === 0 && <p className="text-xs text-gray-500 text-center mt-4">Sin mensajes todavía.</p>}
            <div ref={final} />
          </div>
          {clienteId && (
            <div className="p-2 border-t border-base-600 flex gap-2">
              {errorEnvio && <p className="absolute bottom-full left-0 right-0 mb-1 rounded bg-base-900 px-3 py-2 text-xs text-signal-urgent">{errorEnvio}</p>}
              <input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && enviar()}
                placeholder="Escribe un mensaje..."
                className="input-field text-sm flex-1"
              />
              <button onClick={enviar} disabled={enviando} className="btn-primary text-sm px-3">{enviando ? "…" : "➤"}</button>
            </div>
          )}
        </div>
      )}
      {(!ocultarBoton || abierto) && (
        <button
          onClick={() => setAbierto(!abierto)}
          aria-label="Chat de clientes"
          title="Chat de clientes"
          aria-expanded={abierto}
          className={`${abierto ? "flex" : "hidden md:flex"} w-12 h-12 md:w-14 md:h-14 rounded-full bg-accent text-base-950 shadow-lg items-center justify-center ml-auto`}
        >
          <Icon name={abierto ? "cerrar" : "clientes"} className="w-6 h-6" />
        </button>
      )}
    </div>
  );
}
