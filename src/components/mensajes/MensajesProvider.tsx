"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { conectarDispositivo } from "@/lib/push-cliente";
import { prepararSonido, sonar } from "@/lib/sonido";
import TarjetasAviso, { type Tarjeta } from "@/components/mensajes/TarjetasAviso";
import { nombreDeChat, resumenMensaje, type Conversacion, type Mensaje, type Persona } from "@/components/mensajes/tipos";

type EscuchaMensaje = (m: Mensaje) => void;

interface Contexto {
  userId: string;
  conversaciones: Conversacion[];
  personas: Persona[];
  cargando: boolean;
  error: string | null;
  enLinea: Set<string>;
  totalNoLeidos: number;
  activaId: string | null;
  setActivaId: (id: string | null) => void;
  panelAbierto: boolean;
  setPanelAbierto: (abierto: boolean) => void;
  sonido: boolean;
  alternarSonido: () => void;
  recargar: () => Promise<void>;
  abrirChat: (id: string) => void;
  abrirRuta: (url: string) => void;
  marcarLeido: (id: string) => void;
  escucharMensajes: (fn: EscuchaMensaje) => () => void;
  /** Qué chat está a la vista, para no avisar de lo que ya se está leyendo. */
  chatALaVista: React.MutableRefObject<string | null>;
  avisar: (t: Omit<Tarjeta, "clave">, tipoSonido: "mensaje" | "aviso") => void;
}

const MensajesContext = createContext<Contexto | null>(null);

export function useMensajes() {
  const contexto = useContext(MensajesContext);
  if (!contexto) throw new Error("useMensajes debe usarse dentro de MensajesProvider");
  return contexto;
}

export default function MensajesProvider({
  userId,
  sonidoInicial,
  children,
}: {
  userId: string;
  sonidoInicial: boolean;
  children: React.ReactNode;
}) {
  const [supabase] = useState(() => createClient());
  const router = useRouter();
  const pathname = usePathname();
  const [conversaciones, setConversaciones] = useState<Conversacion[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enLinea, setEnLinea] = useState<Set<string>>(new Set());
  const [activaId, setActivaId] = useState<string | null>(null);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [sonido, setSonido] = useState(sonidoInicial);
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>([]);

  const chatALaVista = useRef<string | null>(null);
  const escuchas = useRef(new Set<EscuchaMensaje>());
  const conPush = useRef(false);
  const consulta = useRef(0);
  const clave = useRef(0);
  // Las suscripciones en vivo se crean una vez; leen lo actual desde aquí.
  const actual = useRef({ conversaciones, personas, sonido, pathname });
  actual.current = { conversaciones, personas, sonido, pathname };

  const recargar = useCallback(async () => {
    const turno = ++consulta.current;
    const { data, error: fallo } = await supabase.rpc("fn_mis_conversaciones");
    if (turno !== consulta.current) return; // llegó una consulta más nueva
    setCargando(false);
    if (fallo) {
      console.error("[mensajes]", fallo.message);
      setError("No se pudieron cargar tus chats.");
      return;
    }
    setError(null);
    const lista = ((data || []) as Conversacion[]).map((c) => ({
      ...c,
      participantes: c.participantes || [],
      no_leidos: Number(c.no_leidos),
    }));
    const fecha = (c: Conversacion) => new Date(c.ultimo?.created_at || c.creada_at).getTime();
    actual.current.conversaciones = lista.sort((a, b) => fecha(b) - fecha(a));
    setConversaciones(actual.current.conversaciones);
  }, [supabase]);

  const abrirChat = useCallback(
    (id: string) => {
      setActivaId(id);
      if (actual.current.pathname === "/dashboard/mensajes") return;
      // En el celular el panel flotante es muy chico: se usa la pantalla completa.
      if (window.innerWidth < 768) router.push(`/dashboard/mensajes?c=${id}`);
      else setPanelAbierto(true);
    },
    [router]
  );

  const abrirRuta = useCallback(
    (ruta: string) => {
      const url = new URL(ruta, window.location.origin);
      if (url.origin !== window.location.origin) return;
      const chat = url.pathname === "/dashboard/mensajes" && url.searchParams.get("c");
      const cliente = url.searchParams.get("chat") && url.pathname.match(/^\/dashboard\/cliente\/([^/]+)$/)?.[1];
      if (chat) abrirChat(chat);
      else if (cliente) window.dispatchEvent(new CustomEvent("gresanova:abrir-chat-cliente", { detail: cliente }));
      else router.push(url.pathname + url.search);
    },
    [abrirChat, router]
  );

  const avisar = useCallback<Contexto["avisar"]>((t, tipoSonido) => {
    const nueva = { ...t, clave: ++clave.current };
    // Un mismo chat ocupa una sola tarjeta, con su mensaje más reciente.
    setTarjetas((previas) => [nueva, ...previas.filter((p) => p.etiqueta !== t.etiqueta)].slice(0, 4));
    if (actual.current.sonido) sonar(tipoSonido);
    if (document.visibilityState === "hidden" && !conPush.current && "Notification" in window && Notification.permission === "granted") {
      navigator.serviceWorker
        ?.getRegistration()
        .then((r) => r?.showNotification(t.titulo, { body: t.texto, icon: "/icono-192.png", tag: t.etiqueta, data: { url: t.url } }))
        .catch(() => {});
    }
  }, []);

  const marcarLeido = useCallback(
    (id: string) => {
      setConversaciones((lista) => lista.map((c) => (c.id === id ? { ...c, no_leidos: 0 } : c)));
      setTarjetas((previas) => previas.filter((p) => p.etiqueta !== `chat-${id}`));
      supabase.rpc("fn_marcar_chat_leido", { p_conversacion: id }).then(({ error: fallo }) => {
        if (fallo) console.error("[mensajes]", fallo.message);
      });
    },
    [supabase]
  );

  const escucharMensajes = useCallback((fn: EscuchaMensaje) => {
    escuchas.current.add(fn);
    return () => {
      escuchas.current.delete(fn);
    };
  }, []);

  // Mensajes, lecturas y presencia en vivo
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout>;
    const recargarPronto = () => {
      clearTimeout(espera);
      espera = setTimeout(recargar, 250);
    };

    async function alLlegar(m: Mensaje) {
      escuchas.current.forEach((fn) => fn(m));
      const leyendo = chatALaVista.current === m.conversacion_id && document.hasFocus();
      if (m.autor_id === userId || leyendo) return recargarPronto();

      await recargar(); // también trae el chat si es la primera vez que escriben
      const conv = actual.current.conversaciones.find((c) => c.id === m.conversacion_id);
      const autor =
        conv?.participantes.find((p) => p.usuario_id === m.autor_id) ||
        actual.current.personas.find((p) => p.id === m.autor_id);
      const nombre = autor?.nombre_completo || "Un compañero";
      const esGrupo = conv?.tipo === "grupo";
      avisar(
        {
          etiqueta: `chat-${m.conversacion_id}`,
          titulo: esGrupo && conv ? nombreDeChat(conv, userId) : nombre,
          texto: esGrupo ? `${nombre}: ${resumenMensaje(m)}` : resumenMensaje(m),
          url: `/dashboard/mensajes?c=${m.conversacion_id}`,
          persona: { nombre, url: autor?.avatar_url ?? null },
          fija: false,
        },
        "mensaje"
      );
    }

    supabase
      .from("perfiles")
      .select("id, nombre_completo, avatar_url, role")
      .eq("activo", true)
      .order("nombre_completo")
      .then(({ data }) => setPersonas(data || []));

    const canal = supabase
      .channel(`mensajeria-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "mensajes_generales" }, (p) => alLlegar(p.new as Mensaje))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "mensajes_generales" }, (p) => {
        escuchas.current.forEach((fn) => fn(p.new as Mensaje));
        recargarPronto();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversacion_participantes" }, (p) => {
        const fila = p.new as { conversacion_id: string; usuario_id: string; last_read_at: string };
        setConversaciones((lista) =>
          lista.map((c) =>
            c.id !== fila.conversacion_id
              ? c
              : {
                  ...c,
                  // Leído desde otro dispositivo: aquí también se limpia el contador.
                  no_leidos: fila.usuario_id === userId ? 0 : c.no_leidos,
                  participantes: c.participantes.map((x) =>
                    x.usuario_id === fila.usuario_id ? { ...x, last_read_at: fila.last_read_at } : x
                  ),
                }
          )
        );
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "conversacion_participantes" }, recargarPronto)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "conversacion_participantes" }, recargarPronto)
      .subscribe((estado) => {
        // Al (re)conectar se recupera lo que llegó sin conexión.
        if (estado === "SUBSCRIBED") recargar();
      });

    const presencia = supabase.channel("equipo-en-linea", { config: { presence: { key: userId } } });
    presencia
      .on("presence", { event: "sync" }, () => setEnLinea(new Set(Object.keys(presencia.presenceState()))))
      .subscribe((estado) => {
        if (estado === "SUBSCRIBED") presencia.track({});
      });

    recargar();
    const alVolver = () => {
      if (document.visibilityState === "visible") recargarPronto();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearTimeout(espera);
      document.removeEventListener("visibilitychange", alVolver);
      supabase.removeChannel(canal);
      supabase.removeChannel(presencia);
    };
  }, [supabase, userId, recargar, avisar]);

  // Avisos del dispositivo y sonido
  useEffect(() => {
    window.addEventListener("pointerdown", prepararSonido);
    window.addEventListener("keydown", prepararSonido);

    const alTocarAviso = (e: MessageEvent) => {
      if (e.data?.tipo === "abrir-aviso" && typeof e.data.url === "string") abrirRuta(e.data.url);
    };
    const conectar = () => conectarDispositivo().then((ok) => (conPush.current = ok));
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", alTocarAviso);
      navigator.serviceWorker.register("/sw.js").then(conectar).catch(() => {});
    }
    window.addEventListener("gresanova:avisos-activados", conectar);

    // Si un aviso abrió el CRM directo en el chat de un cliente
    if (new URLSearchParams(window.location.search).get("chat")) abrirRuta(window.location.href);
    return () => {
      window.removeEventListener("pointerdown", prepararSonido);
      window.removeEventListener("keydown", prepararSonido);
      window.removeEventListener("gresanova:avisos-activados", conectar);
      if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("message", alTocarAviso);
    };
  }, [abrirRuta]);

  const totalNoLeidos = conversaciones.reduce((suma, c) => suma + c.no_leidos, 0);

  // Contador en la pestaña: "(3) GRESANOVA OS"
  useEffect(() => {
    const limpio = document.title.replace(/^\(\d+\) /, "");
    document.title = totalNoLeidos > 0 ? `(${totalNoLeidos}) ${limpio}` : limpio;
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void> };
    nav.setAppBadge?.(totalNoLeidos).catch(() => {});
  }, [totalNoLeidos, pathname]);

  const alternarSonido = useCallback(() => {
    const siguiente = !actual.current.sonido;
    setSonido(siguiente);
    if (siguiente) {
      prepararSonido();
      sonar("mensaje");
    }
    supabase.from("perfiles").update({ sonido_notificaciones: siguiente }).eq("id", userId).then(({ error: fallo }) => {
      if (fallo) console.error("[mensajes]", fallo.message);
    });
  }, [supabase, userId]);

  const valor = useMemo<Contexto>(
    () => ({
      userId, conversaciones, personas, cargando, error, enLinea, totalNoLeidos, activaId, setActivaId,
      panelAbierto, setPanelAbierto, sonido, alternarSonido, recargar, abrirChat, abrirRuta, marcarLeido,
      escucharMensajes, chatALaVista, avisar,
    }),
    [
      userId, conversaciones, personas, cargando, error, enLinea, totalNoLeidos, activaId, panelAbierto, sonido,
      alternarSonido, recargar, abrirChat, abrirRuta, marcarLeido, escucharMensajes, avisar,
    ]
  );

  return (
    <MensajesContext.Provider value={valor}>
      {children}
      <TarjetasAviso
        tarjetas={tarjetas}
        onCerrar={(k) => setTarjetas((previas) => previas.filter((t) => t.clave !== k))}
        onAbrir={(t) => {
          setTarjetas((previas) => previas.filter((x) => x.clave !== t.clave));
          t.alAbrir?.();
          abrirRuta(t.url);
        }}
      />
    </MensajesContext.Provider>
  );
}
