"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { createClient } from "@/lib/supabase/client";
import { editarProspecto, registrarContacto } from "@/app/dashboard/ventas/actions";
import EliminarProspectoBoton from "@/components/ventas/EliminarProspectoBoton";
import Icon from "@/components/ui/Icon";
import { SEMAFORO, enlaceWhatsApp, semaforo, telefonoLimpio } from "@/lib/prospeccion";
import { fechaCorta, hoyMx } from "@/lib/fecha";
import type { Cliente, Seguimiento } from "@/lib/types";
import clsx from "clsx";

const CANALES = [
  { id: "llamada", label: "Llamada" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "visita", label: "Visita" },
  { id: "correo", label: "Correo" },
];
// Cuándo conviene volver a buscarlo según lo que pasó.
const DIAS_SUGERIDOS: Partial<Record<Seguimiento, number>> = { no_contesto: 1, contesto: 3, en_proceso: 2 };
const FINALES: Seguimiento[] = ["ganado", "no_interesado", "ya_no_contesto"];

export default function HojaProspecto({
  p,
  giro,
  vendedores,
  userId,
  nombreUsuario,
  rol,
  onCerrar,
  onSiguiente,
}: {
  p: Cliente;
  giro?: string;
  vendedores: { id: string; nombre_completo: string }[];
  userId: string;
  nombreUsuario: string;
  rol: string;
  onCerrar: () => void;
  onSiguiente?: () => void;
}) {
  const router = useRouter();
  const esDireccion = rol === "root" || rol === "ceo";
  const puedeEditar = esDireccion || p.vendedor_id === userId;
  const [resultado, setResultado] = useState<Seguimiento | null>(null);
  const [canal, setCanal] = useState("llamada");
  const [nota, setNota] = useState("");
  const [proximo, setProximo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historial, setHistorial] = useState<any[] | null>(null);
  const [editando, setEditando] = useState(false);
  const hoja = useRef<HTMLDivElement>(null);
  const tel = telefonoLimpio(p.telefono);
  const estado = semaforo(p.seguimiento);

  useEffect(() => {
    let vigente = true;
    createClient()
      .from("prospeccion_contactos")
      .select("id, resultado, canal, nota, proximo_contacto, created_at, autor:perfiles!autor_id(nombre_completo)")
      .eq("cliente_id", p.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => vigente && setHistorial(data || []));
    return () => {
      vigente = false;
    };
  }, [p.id, p.intentos]);

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    hoja.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener("keydown", tecla);
      antes?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function elegir(r: Seguimiento) {
    setResultado(r);
    const dias = DIAS_SUGERIDOS[r];
    setProximo(dias ? hoyMx(dias) : "");
  }

  async function guardar(seguir: boolean) {
    if (!resultado) return;
    setGuardando(true);
    setError(null);
    try {
      const r = await registrarContacto({ clienteId: p.id, resultado, canal, nota, proximo: proximo || null });
      if (r.error) return setError(r.error);
      router.refresh();
      if (seguir && onSiguiente) onSiguiente();
      else if (resultado === "ganado") onCerrar();
      else {
        setResultado(null);
        setNota("");
      }
    } catch {
      setError("Sin conexión. Tu nota sigue aquí: intenta de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  async function editar(datos: Parameters<typeof editarProspecto>[1]) {
    setError(null);
    const r = await editarProspecto(p.id, datos);
    if (r.error) setError(r.error);
    else {
      setEditando(false);
      router.refresh();
    }
  }

  return (
    <div className="fixed inset-0 z-50 !mt-0 flex justify-end bg-base-950/50 animate-fade-in" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div
        ref={hoja}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={p.nombre_empresa}
        className="w-full max-w-lg h-full md:h-auto md:m-3 md:rounded-3xl bg-base-800 border border-base-600 shadow-float overflow-y-auto animate-hoja-derecha !outline-none !ring-0"
      >
        <div className="sticky top-0 z-10 bg-base-800 px-5 pt-5 pb-4 border-b border-base-600">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-3xl font-semibold text-gray-50 leading-tight">{p.nombre_empresa}</h2>
              <p className="text-sm text-gray-400 mt-1">{[giro, p.zona].filter(Boolean).join(" · ")}</p>
            </div>
            <button onClick={onCerrar} className="p-2 -mr-2 text-gray-400 hover:text-gray-50" aria-label="Cerrar">
              <Icon name="cerrar" className="w-5 h-5" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className={clsx("inline-flex items-center gap-2 text-sm font-medium px-3 h-9 rounded-lg", estado.chip)}>
              <span className={clsx("w-2.5 h-2.5 rounded-full", estado.punto)} />
              {estado.label}
            </span>
            {tel && (
              <>
                <a href={`tel:+52${tel}`} className="btn-secondary h-9 text-sm">
                  <Icon name="telefono" className="w-4 h-4" /> Llamar
                </a>
                <a href={enlaceWhatsApp(tel, nombreUsuario)} target="_blank" rel="noopener noreferrer" onClick={() => setCanal("whatsapp")} className="btn-secondary h-9 text-sm !text-signal-ok">
                  <Icon name="mensajes" className="w-4 h-4" /> WhatsApp
                </a>
              </>
            )}
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.nombre_empresa, p.direccion, p.zona, "Morelos"].filter(Boolean).join(", "))}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary h-9 text-sm"
            >
              <Icon name="mapa" className="w-4 h-4" /> Mapa
            </a>
          </div>
        </div>

        <div className="p-5 space-y-6">
          <section>
            <h3 className="font-medium text-gray-50 mb-3">¿Qué pasó?</h3>
            <div className="grid grid-cols-2 gap-2">
              {SEMAFORO.filter((s) => s.id !== "pendiente").map((s) => (
                <button
                  key={s.id}
                  onClick={() => elegir(s.id)}
                  aria-pressed={resultado === s.id}
                  className={clsx(
                    "flex items-center gap-2.5 h-12 px-3.5 rounded-xl border text-sm text-left transition-colors",
                    resultado === s.id ? "border-accent bg-accent/12 text-gray-50" : "border-base-600 text-gray-200 hover:border-base-500 hover:bg-base-750"
                  )}
                >
                  <span className={clsx("w-3 h-3 rounded-full shrink-0", s.punto)} />
                  {s.label}
                </button>
              ))}
            </div>

            {resultado && (
              <div className="mt-4 space-y-4 animate-slide-down">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Por dónde lo contactaste">
                  {CANALES.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setCanal(c.id)}
                      aria-pressed={canal === c.id}
                      className={clsx("h-8 px-3 rounded-lg text-sm", canal === c.id ? "bg-gray-100/15 text-gray-50" : "text-gray-400 hover:text-gray-100")}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <textarea
                  value={nota}
                  onChange={(e) => setNota(e.target.value)}
                  rows={2}
                  placeholder="Nota: con quién hablaste, qué le interesó…"
                  aria-label="Nota del contacto"
                  className="input-field"
                />
                {!FINALES.includes(resultado) && (
                  <div>
                    <label htmlFor="proximo" className="block text-sm text-gray-300 mb-2">
                      Volver a buscarlo
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        [1, "Mañana"],
                        [3, "En 3 días"],
                        [7, "En una semana"],
                      ].map(([dias, texto]) => (
                        <button
                          key={dias}
                          onClick={() => setProximo(hoyMx(dias as number))}
                          className={clsx("h-9 px-3 rounded-lg text-sm border", proximo === hoyMx(dias as number) ? "border-accent text-gray-50" : "border-base-600 text-gray-300")}
                        >
                          {texto}
                        </button>
                      ))}
                      <input id="proximo" type="date" min={hoyMx()} value={proximo} onChange={(e) => setProximo(e.target.value)} className="input-field !w-auto h-9" />
                    </div>
                  </div>
                )}
                {resultado === "ganado" && (
                  <p className="text-sm text-signal-ok">Pasará a Clientes y Análisis recibirá el aviso para hacer su brief.</p>
                )}
                <div className="flex gap-2">
                  <button onClick={() => guardar(false)} disabled={guardando} className="btn-primary flex-1">
                    {guardando ? "Guardando…" : resultado === "ganado" ? "Cerrar la venta" : "Guardar"}
                  </button>
                  {onSiguiente && resultado !== "ganado" && (
                    <button onClick={() => guardar(true)} disabled={guardando} className="btn-secondary flex-1">
                      Guardar y siguiente
                    </button>
                  )}
                </div>
              </div>
            )}
            {error && (
              <p role="alert" className="mt-3 text-sm text-signal-urgent">
                {error}
              </p>
            )}
          </section>

          <section className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-medium text-base text-gray-50">Datos</h3>
              {puedeEditar && !editando && (
                <button onClick={() => setEditando(true)} className="text-accent-soft hover:underline">
                  Editar
                </button>
              )}
            </div>
            {editando ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  editar({ nombre_contacto: f.get("contacto") as string, telefono: f.get("telefono") as string, email: f.get("email") as string, prioridad: f.get("prioridad") as string });
                }}
                className="space-y-3"
              >
                <input name="contacto" defaultValue={p.nombre_contacto === "Por identificar" ? "" : p.nombre_contacto} placeholder="Persona de contacto" aria-label="Persona de contacto" className="input-field" />
                <input name="telefono" type="tel" defaultValue={p.telefono} placeholder="Teléfono" aria-label="Teléfono" className="input-field" />
                <input name="email" type="email" defaultValue={p.email || ""} placeholder="Correo" aria-label="Correo" className="input-field" />
                <select name="prioridad" defaultValue={p.prioridad} aria-label="Prioridad" className="input-field">
                  <option value="alta">Prioridad alta</option>
                  <option value="media">Prioridad media</option>
                  <option value="baja">Prioridad baja</option>
                </select>
                <div className="flex gap-2">
                  <button type="submit" className="btn-primary">Guardar datos</button>
                  <button type="button" onClick={() => setEditando(false)} className="btn-ghost">Cancelar</button>
                </div>
              </form>
            ) : (
              <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2">
                {(
                  [
                    ["Contacto", p.nombre_contacto],
                    ["Teléfono", p.telefono || "Sin teléfono"],
                    ["Correo", p.email],
                    ["Dirección", p.direccion],
                    ["Qué ofrecerle", p.necesidad_detectada],
                    ["Notas", p.notas_internas],
                    ["Origen", p.origen_base],
                  ] as [string, string | null][]
                )
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-gray-400">{k}</dt>
                      <dd className="text-gray-100 whitespace-pre-wrap break-words">{v}</dd>
                    </div>
                  ))}
              </dl>
            )}
            {esDireccion && (
              <label className="grid grid-cols-[7rem_1fr] items-center gap-3">
                <span className="text-gray-400">Responsable</span>
                <select value={p.vendedor_id || ""} onChange={(e) => editar({ vendedor_id: e.target.value || null })} className="input-field">
                  <option value="">Sin tomar</option>
                  {vendedores.map((v) => (
                    <option key={v.id} value={v.id}>{v.nombre_completo}</option>
                  ))}
                </select>
              </label>
            )}
          </section>

          <section>
            <h3 className="font-medium text-gray-50 mb-3">Historial</h3>
            {historial === null && <p className="text-sm text-gray-400">Cargando…</p>}
            {historial?.length === 0 && <p className="text-sm text-gray-400">Nadie lo ha contactado desde el CRM.</p>}
            <ol className="space-y-4">
              {historial?.map((h) => {
                const s = semaforo(h.resultado);
                return (
                  <li key={h.id} className="flex gap-3 text-sm">
                    <span className={clsx("w-2.5 h-2.5 rounded-full mt-1.5 shrink-0", s.punto)} />
                    <div className="min-w-0">
                      <p className="text-gray-100">
                        {s.label} <span className="text-gray-400">por {CANALES.find((c) => c.id === h.canal)?.label.toLowerCase() || "otro medio"}</span>
                      </p>
                      {h.nota && <p className="text-gray-300 whitespace-pre-wrap break-words mt-0.5">{h.nota}</p>}
                      <p className="text-gray-500 text-xs mt-1">
                        {h.autor?.nombre_completo || "Alguien del equipo"}, {formatDistanceToNow(new Date(h.created_at), { addSuffix: true, locale: es })}
                        {h.proximo_contacto && ` · volver a buscar el ${fechaCorta(h.proximo_contacto)}`}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          {(rol === "root" || p.vendedor_id === userId) && <EliminarProspectoBoton prospectoId={p.id} nombreEmpresa={p.nombre_empresa} />}
        </div>
      </div>
    </div>
  );
}
