"use client";

import { useState } from "react";
import { marcarPublicacion, soltarPublicacion, tomarPublicacion } from "@/app/dashboard/marketing/actions";
import clsx from "clsx";

interface Publicacion {
  id: string;
  marca_id: string;
  plataforma: string;
  fecha_hora: string;
  caption: string;
  hashtags: string[];
  video_url: string | null;
  descarga_url: string | null;
  publicacion_url: string | null;
  responsable_id: string | null;
  /** Se avisó a varias personas: la primera que la toma la publica. */
  compartida: boolean;
}
type Marca = { id: string; nombre: string; color: string };

const DIA = 86_400_000;
const conGato = (hashtags: string[]) => hashtags.map((h) => `#${h}`).join(" ");

export default function ParaPublicarPanel({ publicaciones, marcas }: { publicaciones: Publicacion[]; marcas: Marca[] }) {
  const [aviso, setAviso] = useState<{ id: string; texto: string; error: boolean } | null>(null);
  const [ocupada, setOcupada] = useState("");

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const enDias = (p: Publicacion) => Math.floor((new Date(p.fecha_hora).getTime() - hoy.getTime()) / DIA);
  const grupos = [
    { titulo: "Atrasado", urgente: true, items: publicaciones.filter((p) => enDias(p) < 0) },
    { titulo: "Hoy", items: publicaciones.filter((p) => enDias(p) === 0) },
    { titulo: "Próximos 7 días", items: publicaciones.filter((p) => enDias(p) > 0 && enDias(p) <= 7) },
    { titulo: "Más adelante", items: publicaciones.filter((p) => enDias(p) > 7) },
  ].filter((g) => g.items.length > 0);

  async function hacer(id: string, accion: () => Promise<{ error: string | null }>) {
    setOcupada(id);
    setAviso(null);
    try {
      const { error } = await accion();
      if (error) setAviso({ id, texto: error, error: true });
    } catch {
      setAviso({ id, texto: "No hubo conexión. Intenta otra vez.", error: true });
    } finally {
      setOcupada("");
    }
  }
  async function copiar(id: string, texto: string, dicho: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setAviso({ id, texto: dicho, error: false });
    } catch {
      setAviso({ id, texto: "No se pudo copiar. Selecciona el texto y cópialo a mano.", error: true });
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <header>
        <h1 className="text-4xl font-semibold">Para publicar</h1>
        <p className="text-gray-400 mt-1">Descarga el video, copia el texto y márcalo al terminar.</p>
      </header>

      {/* Si alguien más la tomó, la tarjeta ya no está: el motivo se dice aquí. */}
      {aviso?.error && !publicaciones.some((p) => p.id === aviso.id) && (
        <p role="alert" className="card px-4 py-3 text-signal-warn">{aviso.texto}</p>
      )}

      {grupos.length === 0 && (
        <div className="card p-10 text-center">
          <p className="text-gray-100">No tienes contenido pendiente.</p>
          <p className="text-sm text-gray-400 mt-1">Cuando haya un reel listo te llega un aviso y aparece aquí.</p>
        </div>
      )}

      {grupos.map((grupo) => (
        <section key={grupo.titulo} className="space-y-3">
          <h2 className={clsx("text-2xl font-semibold", grupo.urgente && "text-signal-urgent")}>
            {grupo.titulo} <span className="text-base font-body font-normal text-gray-400">{grupo.items.length}</span>
          </h2>
          {grupo.items.map((p) => {
            const marca = marcas.find((m) => m.id === p.marca_id);
            const libre = !p.responsable_id;
            const texto = [p.caption, conGato(p.hashtags)].filter(Boolean).join("\n\n");
            return (
              <article key={p.id} className="card p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-xl font-semibold flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: marca?.color || "#C3A25A" }} />
                      {marca?.nombre || "Marca"} en {p.plataforma}
                    </h3>
                    <p className="text-sm text-gray-400 mt-1">
                      {new Date(p.fecha_hora).toLocaleString("es-MX", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}
                    </p>
                  </div>
                  {libre ? (
                    <button className="btn-primary shrink-0" disabled={ocupada === p.id} onClick={() => hacer(p.id, () => tomarPublicacion(p.id))}>
                      {ocupada === p.id ? "Un momento…" : "Lo tomo"}
                    </button>
                  ) : (
                    p.compartida && (
                      <button className="btn-ghost text-sm shrink-0" disabled={ocupada === p.id} onClick={() => hacer(p.id, () => soltarPublicacion(p.id))}>
                        Ya no puedo
                      </button>
                    )
                  )}
                </div>

                {libre && p.compartida && <p className="text-sm text-accent-soft">Se avisó a varias personas. Quien lo tome primero lo publica.</p>}
                {texto && <p className="text-sm text-gray-200 whitespace-pre-wrap [overflow-wrap:anywhere]">{texto}</p>}

                <div className="flex flex-wrap gap-2">
                  {p.descarga_url && <a href={p.descarga_url} target="_blank" rel="noopener noreferrer" className="btn-secondary text-sm">Descargar video</a>}
                  {p.video_url && <a href={p.video_url} target="_blank" rel="noopener noreferrer" className="btn-secondary text-sm">Ver video</a>}
                  {!p.video_url && !p.descarga_url && <span className="text-sm text-signal-warn py-2">Falta agregar el video</span>}
                  {texto && <button className="btn-secondary text-sm" onClick={() => copiar(p.id, texto, "Texto y hashtags copiados.")}>Copiar todo</button>}
                  {p.caption && p.hashtags.length > 0 && (
                    <>
                      <button className="btn-ghost text-sm" onClick={() => copiar(p.id, p.caption, "Texto copiado.")}>Solo texto</button>
                      <button className="btn-ghost text-sm" onClick={() => copiar(p.id, conGato(p.hashtags), "Hashtags copiados.")}>Solo hashtags</button>
                    </>
                  )}
                </div>
                {aviso?.id === p.id && (
                  <p role={aviso.error ? "alert" : "status"} className={clsx("text-sm", aviso.error ? "text-signal-urgent" : "text-signal-ok")}>{aviso.texto}</p>
                )}

                {!libre && (
                  <form
                    className="flex flex-col sm:flex-row gap-2 border-t border-base-600/60 pt-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const url = String(new FormData(e.currentTarget).get("url") || "");
                      hacer(p.id, () => marcarPublicacion(p.id, url));
                    }}
                  >
                    <input name="url" type="url" defaultValue={p.publicacion_url || ""} placeholder="Link de la publicación (opcional)" aria-label="Link de la publicación" className="input-field flex-1 min-w-0" />
                    <button disabled={ocupada === p.id} className="btn-primary shrink-0">{ocupada === p.id ? "Guardando…" : "Ya lo publiqué"}</button>
                  </form>
                )}
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}
