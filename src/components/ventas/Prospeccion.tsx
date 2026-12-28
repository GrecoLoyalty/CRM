"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import FormularioCaptacion from "@/components/ventas/FormularioCaptacion";
import HojaProspecto from "@/components/ventas/HojaProspecto";
import ImportarProspectos from "@/components/ventas/ImportarProspectos";
import Icon from "@/components/ui/Icon";
import { SEMAFORO, enlaceWhatsApp, semaforo, telefonoLimpio } from "@/lib/prospeccion";
import { fechaCorta } from "@/lib/fecha";
import type { Cliente, Seguimiento } from "@/lib/types";
import clsx from "clsx";

const PRIORIDAD: Record<string, number> = { alta: 0, media: 1, baja: 2 };
const CERRADOS: Seguimiento[] = ["no_interesado", "ya_no_contesto"];
const POR_VEZ = 60;
const normal = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

type Filtro = Seguimiento | "activos" | "hoy";

export default function Prospeccion({
  prospectos,
  giros,
  vendedores,
  userId,
  nombreUsuario,
  rol,
  ganadosMes,
  hoy,
  inicialId,
}: {
  prospectos: Cliente[];
  giros: { id: string; nombre: string }[];
  vendedores: { id: string; nombre_completo: string }[];
  userId: string;
  nombreUsuario: string;
  rol: string;
  ganadosMes: number;
  hoy: string;
  inicialId?: string;
}) {
  const router = useRouter();
  const [filtro, setFiltro] = useState<Filtro>("activos");
  const [busqueda, setBusqueda] = useState("");
  const [vendedor, setVendedor] = useState("");
  const [abiertoId, setAbiertoId] = useState<string | null>(null);
  const [panel, setPanel] = useState<"nuevo" | "importar" | null>(null);
  const [visibles, setVisibles] = useState(POR_VEZ);
  const esDireccion = rol === "root" || rol === "ceo";
  const nombreGiro = useMemo(() => new Map(giros.map((g) => [g.id, g.nombre])), [giros]);
  const nombreVendedor = useMemo(() => new Map(vendedores.map((v) => [v.id, v.nombre_completo])), [vendedores]);

  useEffect(() => {
    if (inicialId) setAbiertoId(inicialId);
  }, [inicialId]);
  useEffect(() => setVisibles(POR_VEZ), [filtro, busqueda, vendedor]);

  const paraHoy = (p: Cliente) => !!p.proximo_contacto && p.proximo_contacto <= hoy;

  const base = useMemo(() => {
    const q = normal(busqueda.trim());
    return prospectos.filter(
      (p) =>
        (!vendedor || (vendedor === "libre" ? !p.vendedor_id : p.vendedor_id === vendedor)) &&
        (!q || normal([p.nombre_empresa, p.nombre_contacto, p.zona, p.telefono, nombreGiro.get(p.giro_id || "")].join(" ")).includes(q))
    );
  }, [prospectos, busqueda, vendedor, nombreGiro]);

  const conteo = useMemo(() => {
    const c: Record<string, number> = { activos: 0, hoy: 0 };
    for (const p of base) {
      c[p.seguimiento] = (c[p.seguimiento] || 0) + 1;
      if (!CERRADOS.includes(p.seguimiento)) c.activos++;
      if (paraHoy(p)) c.hoy++;
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, hoy]);

  const lista = useMemo(
    () =>
      base
        .filter((p) => (filtro === "activos" ? !CERRADOS.includes(p.seguimiento) : filtro === "hoy" ? paraHoy(p) : p.seguimiento === filtro))
        // Primero lo comprometido, luego lo importante, luego lo menos intentado.
        .sort(
          (a, b) =>
            Number(paraHoy(b)) - Number(paraHoy(a)) ||
            PRIORIDAD[a.prioridad] - PRIORIDAD[b.prioridad] ||
            a.intentos - b.intentos ||
            a.nombre_empresa.localeCompare(b.nombre_empresa)
        ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, filtro, hoy]
  );

  const abierto = prospectos.find((p) => p.id === abiertoId);
  const chips: { id: Filtro; label: string; punto?: string }[] = [
    { id: "activos", label: "Todos los activos" },
    { id: "hoy", label: "Para hoy" },
    ...SEMAFORO.filter((s) => s.id !== "ganado"),
  ];

  function siguiente() {
    const i = lista.findIndex((p) => p.id === abiertoId);
    setAbiertoId(lista[i + 1]?.id ?? null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold">Prospección</h1>
          <p className="text-gray-400 mt-1">
            {conteo.activos} negocios por trabajar · {ganadosMes} {ganadosMes === 1 ? "venta cerrada" : "ventas cerradas"} este mes
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setPanel(panel === "importar" ? null : "importar")} className="btn-secondary" aria-expanded={panel === "importar"}>
            <Icon name="importar" className="w-4 h-4" /> Importar base
          </button>
          <button onClick={() => setPanel(panel === "nuevo" ? null : "nuevo")} className="btn-primary" aria-expanded={panel === "nuevo"}>
            <Icon name="mas" className="w-4 h-4" /> Nuevo prospecto
          </button>
        </div>
      </div>

      {panel === "nuevo" && <FormularioCaptacion giros={giros} onCerrar={() => setPanel(null)} />}
      {panel === "importar" && <ImportarProspectos onCerrar={() => setPanel(null)} />}

      {/* Semáforo */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap" role="group" aria-label="Filtrar por semáforo">
        {chips.map((c) => (
          <button
            key={c.id}
            onClick={() => setFiltro(c.id)}
            aria-pressed={filtro === c.id}
            className={clsx(
              "flex items-center gap-2 h-10 px-3.5 rounded-xl border text-sm whitespace-nowrap transition-colors",
              filtro === c.id ? "bg-gray-100/10 border-accent text-gray-50" : "border-base-600 text-gray-300 hover:border-base-500 hover:text-gray-50"
            )}
          >
            {c.punto && <span className={clsx("w-2.5 h-2.5 rounded-full", c.punto)} />}
            {c.label}
            <span className={clsx("tabular-nums", c.id === "hoy" && conteo.hoy ? "text-accent font-semibold" : "text-gray-400")}>{conteo[c.id] || 0}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por negocio, zona, giro o teléfono"
          aria-label="Buscar prospectos"
          className="input-field sm:max-w-sm"
        />
        <select value={vendedor} onChange={(e) => setVendedor(e.target.value)} aria-label="Filtrar por responsable" className="input-field sm:w-56">
          <option value="">Todos los responsables</option>
          <option value="libre">Sin tomar</option>
          {esDireccion ? (
            vendedores.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre_completo}
              </option>
            ))
          ) : (
            <option value={userId}>Los míos</option>
          )}
        </select>
      </div>

      {prospectos.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="font-display text-2xl text-gray-50">Aún no hay prospectos</p>
          <p className="text-gray-400 mt-1">Importa una de tus bases o registra el primero.</p>
        </div>
      ) : lista.length === 0 ? (
        <div className="card p-10 text-center text-gray-400">
          {filtro === "hoy" ? "No tienes llamadas pendientes para hoy." : "Ningún prospecto coincide con estos filtros."}
        </div>
      ) : (
        <div className="card overflow-hidden divide-y divide-base-600/60">
          {lista.slice(0, visibles).map((p) => {
            const s = semaforo(p.seguimiento);
            const tel = telefonoLimpio(p.telefono);
            return (
              <div key={p.id} className={clsx("flex items-center gap-3 px-3 md:px-4 transition-colors hover:bg-gray-100/[0.04]", p.id === abiertoId && "bg-gray-100/[0.06]")}>
                <button onClick={() => setAbiertoId(p.id)} className="flex-1 min-w-0 flex items-center gap-3 md:gap-4 py-3 text-left">
                  <span className={clsx("w-3 h-3 rounded-full shrink-0", s.punto)} title={s.label} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-medium text-gray-50 truncate">{p.nombre_empresa}</span>
                      {p.prioridad === "alta" && <span className="text-xs text-accent-soft shrink-0">Prioridad alta</span>}
                    </span>
                    <span className="block text-sm text-gray-400 truncate">
                      {[nombreGiro.get(p.giro_id || ""), p.zona].filter(Boolean).join(" · ") || p.necesidad_detectada}
                    </span>
                  </span>
                  <span className={clsx("hidden sm:inline text-xs font-medium px-2.5 py-1 rounded-lg shrink-0", s.chip)}>{s.label}</span>
                  <span className="hidden lg:block w-36 text-sm text-gray-400 shrink-0 truncate">
                    {p.vendedor_id ? (p.vendedor_id === userId ? "Tuyo" : nombreVendedor.get(p.vendedor_id) || "Otro responsable") : "Sin tomar"}
                  </span>
                  <span className={clsx("hidden md:block w-28 text-sm text-right shrink-0", paraHoy(p) ? "text-accent font-medium" : "text-gray-400")}>
                    {p.proximo_contacto ? (p.proximo_contacto === hoy ? "Hoy" : fechaCorta(p.proximo_contacto)) : p.intentos ? `${p.intentos} ${p.intentos === 1 ? "intento" : "intentos"}` : "Sin contactar"}
                  </span>
                </button>
                {tel ? (
                  <span className="flex shrink-0">
                    <a href={`tel:+52${tel}`} className="p-2.5 rounded-lg text-gray-300 hover:text-gray-50 hover:bg-gray-100/10" aria-label={`Llamar a ${p.nombre_empresa}`} title="Llamar">
                      <Icon name="telefono" className="w-[18px] h-[18px]" />
                    </a>
                    <a
                      href={enlaceWhatsApp(tel, nombreUsuario)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-lg text-signal-ok hover:bg-signal-ok/15"
                      aria-label={`WhatsApp a ${p.nombre_empresa}`}
                      title="WhatsApp"
                    >
                      <Icon name="mensajes" className="w-[18px] h-[18px]" />
                    </a>
                  </span>
                ) : (
                  <span className="w-20 text-xs text-gray-500 text-right shrink-0">Sin teléfono</span>
                )}
              </div>
            );
          })}
          {lista.length > visibles && (
            <button onClick={() => setVisibles((v) => v + POR_VEZ)} className="w-full py-3 text-sm text-accent-soft hover:bg-gray-100/[0.04]">
              Mostrar más ({lista.length - visibles})
            </button>
          )}
        </div>
      )}

      {abierto && (
        <HojaProspecto
          key={abierto.id}
          p={abierto}
          giro={nombreGiro.get(abierto.giro_id || "")}
          vendedores={vendedores}
          userId={userId}
          nombreUsuario={nombreUsuario}
          rol={rol}
          onCerrar={() => {
            setAbiertoId(null);
            if (inicialId) router.replace("/dashboard/ventas", { scroll: false });
          }}
          onSiguiente={lista.some((x) => x.id === abierto.id) && lista[lista.length - 1].id !== abierto.id ? siguiente : undefined}
        />
      )}
    </div>
  );
}
