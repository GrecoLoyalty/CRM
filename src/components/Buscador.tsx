"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useMensajes } from "@/components/mensajes/MensajesProvider";
import Icon, { type IconName } from "@/components/ui/Icon";
import { itemsDeRol } from "@/lib/navegacion";
import { ESTADO_LABEL, type EstadoCliente } from "@/lib/types";
import { semaforo } from "@/lib/prospeccion";
import clsx from "clsx";

interface Resultado {
  clave: string;
  titulo: string;
  detalle: string;
  icono: IconName;
  abrir: () => void;
}

const normal = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Buscador central (Ctrl/⌘ + K): pantallas, personas, clientes y prospectos.
export default function Buscador({ role, onCerrar }: { role: string; onCerrar: () => void }) {
  const router = useRouter();
  const { personas, userId, abrirChat } = useMensajes();
  const [texto, setTexto] = useState("");
  const [negocios, setNegocios] = useState<any[]>([]);
  const [indice, setIndice] = useState(0);
  const caja = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caja.current?.focus();
    return () => antes?.focus?.();
  }, []);

  useEffect(() => {
    const q = texto.trim();
    if (q.length < 2) {
      setNegocios([]);
      return;
    }
    let vigente = true;
    const espera = setTimeout(async () => {
      const { data } = await createClient()
        .from("clientes")
        .select("id, nombre_empresa, nombre_contacto, estado, seguimiento")
        .ilike("nombre_empresa", `%${q.replace(/[%_\\]/g, "\\$&")}%`)
        .order("updated_at", { ascending: false })
        .limit(8);
      if (vigente) setNegocios(data || []);
    }, 180);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [texto]);

  const resultados = useMemo<Resultado[]>(() => {
    const q = normal(texto.trim());
    const ir = (href: string) => () => router.push(href);
    const pantallas = itemsDeRol(role)
      .filter((i) => normal(i.label).includes(q))
      .slice(0, q ? 5 : 8)
      .map((i) => ({ clave: i.href, titulo: i.label, detalle: "Ir a", icono: i.icon, abrir: ir(i.href) }));
    if (!q) return pantallas;
    return [
      ...negocios.map((c) => ({
        clave: c.id,
        titulo: c.nombre_empresa,
        detalle: c.estado === "PROSPECTO" ? `Prospecto · ${semaforo(c.seguimiento).label}` : ESTADO_LABEL[c.estado as EstadoCliente],
        icono: (c.estado === "PROSPECTO" ? "ventas" : "clientes") as IconName,
        abrir: ir(c.estado === "PROSPECTO" && role !== "analista" ? `/dashboard/ventas?p=${c.id}` : `/dashboard/cliente/${c.id}`),
      })),
      ...pantallas,
      ...personas
        .filter((p) => p.id !== userId && normal(p.nombre_completo).includes(q))
        .slice(0, 5)
        .map((p) => ({
          clave: p.id,
          titulo: p.nombre_completo,
          detalle: "Enviar mensaje",
          icono: "mensajes" as IconName,
          abrir: async () => {
            const { data } = await createClient().rpc("fn_abrir_chat_directo", { p_otro: p.id });
            if (data) abrirChat(data as string);
          },
        })),
    ];
  }, [texto, negocios, personas, role, router, userId, abrirChat]);

  useEffect(() => setIndice(0), [texto]);
  useEffect(() => {
    lista.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [indice]);

  function elegir(r?: Resultado) {
    if (!r) return;
    onCerrar();
    r.abrir();
  }

  return (
    <div className="fixed inset-0 z-[70] bg-base-950/60 p-4 pt-[12vh] animate-fade-in" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div role="dialog" aria-modal="true" aria-label="Buscar" className="cristal !bg-base-800/85 rounded-3xl mx-auto max-w-xl overflow-hidden animate-slide-down">
        <div className="flex items-center gap-3 px-5 border-b border-gray-100/10">
          <Icon name="buscar" className="w-5 h-5 text-gray-400 shrink-0" />
          <input
            ref={caja}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onCerrar();
              else if (e.key === "Enter") elegir(resultados[indice]);
              else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const paso = e.key === "ArrowDown" ? 1 : -1;
                setIndice((i) => (resultados.length ? (i + paso + resultados.length) % resultados.length : 0));
              }
            }}
            placeholder="Busca un cliente, un prospecto, a alguien o una pantalla"
            aria-label="Buscar en el CRM"
            className="flex-1 h-16 bg-transparent text-base text-gray-50 placeholder:text-gray-500 !outline-none focus-visible:!ring-0 focus-visible:!ring-offset-0"
          />
        </div>
        <div ref={lista} role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {resultados.map((r, i) => (
            <button
              key={r.clave}
              role="option"
              aria-selected={i === indice}
              onMouseMove={() => setIndice(i)}
              onClick={() => elegir(r)}
              className={clsx("w-full flex items-center gap-3 px-3 h-12 rounded-xl text-left", i === indice && "bg-gray-100/10")}
            >
              <Icon name={r.icono} className={clsx("w-5 h-5 shrink-0", i === indice ? "text-accent" : "text-gray-400")} />
              <span className="truncar flex-1 text-gray-50">{r.titulo}</span>
              <span className="text-xs text-gray-400 shrink-0">{r.detalle}</span>
            </button>
          ))}
          {resultados.length === 0 && <p className="px-4 py-8 text-center text-sm text-gray-400">Nada coincide con “{texto}”.</p>}
        </div>
      </div>
    </div>
  );
}
