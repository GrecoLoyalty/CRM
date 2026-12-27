"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { importarProspectos } from "@/app/dashboard/ventas/actions";
import { leerProspectos } from "@/lib/prospeccion";
import Icon from "@/components/ui/Icon";

export default function ImportarProspectos({ onCerrar }: { onCerrar: () => void }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState("");
  const [importando, setImportando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [hecho, setHecho] = useState<{ nuevos: number; repetidos: number } | null>(null);
  const lectura = useMemo(() => (texto.trim() ? leerProspectos(texto) : null), [texto]);

  async function leerArchivo(f?: File) {
    if (!f) return;
    setFallo(null);
    if (/\.xlsx?$/i.test(f.name)) return setFallo("Abre el Excel, copia las celdas con sus encabezados y pégalas aquí, o guárdalo como CSV.");
    const datos = await f.arrayBuffer();
    // Excel en Windows a veces guarda el CSV en ANSI: si no es UTF-8 válido, se lee así.
    let contenido: string;
    try {
      contenido = new TextDecoder("utf-8", { fatal: true }).decode(datos);
    } catch {
      contenido = new TextDecoder("windows-1252").decode(datos);
    }
    setArchivo(f.name);
    setTexto(contenido);
  }

  async function importar() {
    if (!lectura?.filas.length) return;
    setImportando(true);
    setFallo(null);
    const total = { nuevos: 0, repetidos: 0 };
    try {
      for (let i = 0; i < lectura.filas.length; i += 400) {
        const r = await importarProspectos(lectura.filas.slice(i, i + 400));
        if (r.error) {
          setFallo(`${r.error} Se alcanzaron a guardar ${total.nuevos}; puedes repetir la importación sin duplicarlos.`);
          return;
        }
        total.nuevos += r.nuevos;
        total.repetidos += r.repetidos;
      }
      setHecho(total);
      router.refresh();
    } catch {
      setFallo("Sin conexión. Puedes repetir la importación: no se duplican.");
    } finally {
      setImportando(false);
    }
  }

  return (
    <section className="card p-5 space-y-4 animate-slide-down">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Importar una base</h2>
          <p className="text-sm text-gray-400 mt-1">
            Elige un archivo CSV o pega las celdas copiadas de Excel, con sus encabezados. Los negocios que ya existan se omiten.
          </p>
        </div>
        <button onClick={onCerrar} className="p-2 text-gray-400 hover:text-gray-50" aria-label="Cerrar">
          <Icon name="cerrar" className="w-5 h-5" />
        </button>
      </div>

      {hecho ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-signal-ok">
            Listo: {hecho.nuevos} {hecho.nuevos === 1 ? "negocio nuevo" : "negocios nuevos"}
            {hecho.repetidos > 0 && ` y ${hecho.repetidos} que ya estaban`}.
          </p>
          <button onClick={onCerrar} className="btn-primary">Ver prospectos</button>
        </div>
      ) : (
        <>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              leerArchivo(e.dataTransfer.files[0]);
            }}
            className="space-y-3"
          >
            <label className="btn-secondary w-fit">
              <Icon name="importar" className="w-4 h-4" />
              {archivo || "Elegir archivo CSV"}
              <input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls" className="sr-only" onChange={(e) => leerArchivo(e.target.files?.[0])} />
            </label>
            {!archivo && (
              <textarea
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                rows={4}
                placeholder={"Negocio\tTeléfono\tGiro\tZona\tNotas"}
                aria-label="Celdas copiadas de Excel"
                className="input-field font-mono text-xs"
              />
            )}
          </div>
          {lectura?.error && <p className="text-sm text-signal-warn">{lectura.error}</p>}
          {lectura && lectura.filas.length > 0 && (
            <div className="text-sm">
              <p className="text-gray-200">
                Encontré <strong className="text-gray-50">{lectura.filas.length}</strong> negocios. Así entrarán los primeros:
              </p>
              <ul className="mt-2 divide-y divide-base-600/60 border-y border-base-600/60">
                {lectura.filas.slice(0, 4).map((f, i) => (
                  <li key={i} className="py-2 text-gray-400 truncate">
                    <span className="text-gray-50">{f.empresa}</span> · {[f.telefono || "sin teléfono", f.giro, f.zona].filter(Boolean).join(" · ")}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {fallo && <p role="alert" className="text-sm text-signal-urgent">{fallo}</p>}
          <button onClick={importar} disabled={!lectura?.filas.length || importando} className="btn-primary">
            {importando ? "Importando…" : `Importar${lectura?.filas.length ? ` ${lectura.filas.length}` : ""}`}
          </button>
        </>
      )}
    </section>
  );
}
