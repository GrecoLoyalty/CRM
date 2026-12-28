import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ETAPAS } from "@/lib/flujo";
import BarraMetaGlobal from "@/components/shared/BarraMetaGlobal";
import Icon, { type IconName } from "@/components/ui/Icon";
import { SEMAFORO } from "@/lib/prospeccion";
import { fechaCorta, horaCorta, horaMx, hoyMx } from "@/lib/fecha";
import { TAREA_TERMINADA, type ResumenCliente } from "@/lib/types";
import clsx from "clsx";

interface Pendiente {
  clave: string;
  icono: IconName;
  titulo: string;
  detalle: string;
  cuando: string;
  tono: "urgente" | "hoy" | "normal";
  orden: string;
  href: string;
}

const LIMITE = 12;

// Inicio para todos los roles: qué sigue hoy, y cómo va el trabajo completo.
export default async function InicioPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const yo = user!.id;
  const hoy = hoyMx();
  const { data: perfil } = await supabase.from("perfiles").select("role, nombre_completo").eq("id", yo).single();
  const rol = perfil?.role || "vendedor";
  const esDireccion = rol === "root" || rol === "ceo";
  const vende = esDireccion || rol === "vendedor";
  const nada = Promise.resolve({ data: [] as any[], count: 0 });

  const { data: avisadas } = await supabase.from("publicacion_personas").select("publicacion_id").eq("perfil_id", yo);
  const idsAvisadas = (avisadas || []).map((a) => a.publicacion_id);
  const porPublicar = () =>
    supabase
      .from("publicaciones")
      .select("id, plataforma, fecha_hora, marca:marcas(nombre)")
      .eq("estado", "pendiente")
      .gte("fecha_hora", new Date(Date.now() - 7 * 86_400_000).toISOString())
      .lt("fecha_hora", `${hoyMx(3)}T00:00:00-06:00`);

  const [publicarMias, publicarLibres, tareas, eventos, llamadas, tickets, resumen, semaforos, metas, porAnalizar, sinResponsable, vencidas] = await Promise.all([
    porPublicar().eq("responsable_id", yo),
    idsAvisadas.length ? porPublicar().is("responsable_id", null).in("id", idsAvisadas) : nada,
    supabase
      .from("tareas")
      .select("id, titulo, origen, depto, fecha_pactada_entrega, cliente:clientes(nombre_empresa)")
      .eq("asignado_a", yo)
      .not("estado", "in", TAREA_TERMINADA)
      .order("fecha_pactada_entrega", { ascending: true, nullsFirst: false })
      .limit(LIMITE),
    supabase
      .from("eventos_calendario")
      .select("id, titulo, fecha_inicio, creado_por, evento_invitados(perfil_id)")
      .gte("fecha_fin", new Date().toISOString())
      .lte("fecha_inicio", new Date(Date.now() + 2 * 86_400_000).toISOString())
      .order("fecha_inicio")
      .limit(40),
    vende
      ? (() => {
          const q = supabase
            .from("clientes")
            .select("id, nombre_empresa, zona, proximo_contacto", { count: "exact" })
            .eq("estado", "PROSPECTO")
            .lte("proximo_contacto", hoy);
          return (rol === "vendedor" ? q.eq("vendedor_id", yo) : q).order("proximo_contacto").limit(LIMITE);
        })()
      : nada,
    supabase.from("tickets").select("id, titulo, prioridad, created_at").in("estado", ["abierto", "en_progreso"]).neq("creado_por", yo).order("created_at", { ascending: false }).limit(5),
    supabase.rpc("fn_resumen_clientes"),
    supabase.rpc("fn_resumen_prospeccion"),
    supabase.from("metas_mensuales").select("*").order("mes", { ascending: false }).limit(1),
    rol === "analista" || esDireccion
      ? supabase.from("clientes").select("id, nombre_empresa", { count: "exact" }).in("estado", ["TRANSFERIDO", "EN_ANALISIS"]).order("fecha_cierre").limit(LIMITE)
      : nada,
    esDireccion ? supabase.from("tareas").select("id, titulo, cliente_id").is("asignado_a", null).not("estado", "in", TAREA_TERMINADA).limit(LIMITE) : nada,
    esDireccion
      ? supabase
          .from("tareas")
          .select("id, titulo, cliente_id, fecha_pactada_entrega, encargado:perfiles!asignado_a(nombre_completo)", { count: "exact" })
          .lt("fecha_pactada_entrega", hoy)
          .not("estado", "in", TAREA_TERMINADA)
          .order("fecha_pactada_entrega")
          .limit(6)
      : nada,
  ]);

  const tono = (fecha: string | null): Pendiente["tono"] => (!fecha || fecha > hoy ? "normal" : fecha < hoy ? "urgente" : "hoy");
  const cuando = (fecha: string | null) => (!fecha ? "Sin fecha" : fecha < hoy ? `Venció ${fechaCorta(fecha)}` : fecha === hoy ? "Hoy" : fechaCorta(fecha));

  const pendientes: Pendiente[] = [
    ...((tareas.data || []) as any[]).map((t) => ({
      clave: t.id,
      icono: "tareas" as IconName,
      titulo: t.titulo,
      detalle: t.cliente?.nombre_empresa || "Tarea interna",
      cuando: cuando(t.fecha_pactada_entrega),
      tono: tono(t.fecha_pactada_entrega),
      orden: t.fecha_pactada_entrega || "9998",
      href: t.origen !== "manual" && ["estetica", "desarrollo"].includes(t.depto) ? `/dashboard/${t.depto}` : "/dashboard/mis-tareas",
    })),
    ...((eventos.data || []) as any[])
      .filter((e) => e.creado_por === yo || e.evento_invitados?.some((i: any) => i.perfil_id === yo))
      .map((e) => ({
        clave: e.id,
        icono: "calendario" as IconName,
        titulo: e.titulo,
        detalle: "Calendario",
        cuando: horaCorta(e.fecha_inicio),
        tono: "hoy" as const,
        orden: e.fecha_inicio,
        href: "/dashboard/calendario",
      })),
    ...([...(publicarMias.data || []), ...(publicarLibres.data || [])] as any[]).map((p) => {
      const dia = new Date(p.fecha_hora).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
      return {
        clave: p.id,
        icono: "enviar" as IconName,
        titulo: `Publicar en ${p.plataforma}`,
        detalle: p.marca?.nombre || "Contenido",
        cuando: cuando(dia),
        tono: tono(dia),
        orden: dia,
        href: "/dashboard/marketing/para-publicar",
      };
    }),
    ...((llamadas.data || []) as any[]).map((c) => ({
      clave: c.id,
      icono: "telefono" as IconName,
      titulo: `Buscar a ${c.nombre_empresa}`,
      detalle: c.zona || "Prospección",
      cuando: cuando(c.proximo_contacto).replace("Venció", "Desde"),
      tono: tono(c.proximo_contacto),
      orden: c.proximo_contacto,
      href: `/dashboard/ventas?p=${c.id}`,
    })),
    ...(rol === "analista"
      ? ((porAnalizar.data || []) as any[]).map((c) => ({
          clave: c.id,
          icono: "analisis" as IconName,
          titulo: `Preparar el brief de ${c.nombre_empresa}`,
          detalle: "Análisis",
          cuando: "Pendiente",
          tono: "normal" as const,
          orden: "9997",
          href: "/dashboard/analisis",
        }))
      : []),
    ...((tickets.data || []) as any[]).map((t) => ({
      clave: t.id,
      icono: "tickets" as IconName,
      titulo: t.titulo,
      detalle: "Ticket",
      cuando: t.prioridad === "urgente" ? "Urgente" : "Abierto",
      tono: t.prioridad === "urgente" ? ("urgente" as const) : ("normal" as const),
      orden: t.prioridad === "urgente" ? "0000" : "9999",
      href: `/dashboard/tickets/${t.id}`,
    })),
  ].sort((a, b) => a.orden.localeCompare(b.orden));

  const clientes = (resumen.data || []) as ResumenCliente[];
  const conteoSemaforo = new Map(((semaforos.data || []) as { seguimiento: string; total: number }[]).map((s) => [s.seguimiento, Number(s.total)]));
  const prospectosActivos = SEMAFORO.filter((s) => !["ganado", "no_interesado", "ya_no_contesto"].includes(s.id)).reduce((n, s) => n + (conteoSemaforo.get(s.id) || 0), 0);
  const totalProspectos = [...conteoSemaforo.values()].reduce((a, b) => a + b, 0);
  const nuevosMes = clientes.filter((c) => c.fecha_cierre && c.fecha_cierre >= `${hoy.slice(0, 7)}-01`).length;
  const meta = metas.data?.[0];
  const flujo = [
    { id: "prospeccion", label: "Prospección", total: prospectosActivos, href: vende ? "/dashboard/ventas" : null, alerta: 0 },
    ...ETAPAS.map((e) => {
      const deEtapa = clientes.filter((c) => e.estados.includes(c.estado));
      return {
        id: e.id,
        label: e.label,
        total: deEtapa.length,
        href: "/dashboard/clientes",
        alerta: e.id === "entregado" ? 0 : deEtapa.filter((c) => c.fecha_entrega_estimada && c.fecha_entrega_estimada < hoy).length,
      };
    }),
  ];

  const enSupervision = clientes.filter((c) => c.estado === "EN_SUPERVISION");
  const decisiones = esDireccion
    ? [
        ...((sinResponsable.data || []) as any[]).map((t) => ({ clave: t.id, titulo: t.titulo, detalle: "No tiene responsable", href: t.cliente_id ? `/dashboard/cliente/${t.cliente_id}#tareas` : "/dashboard/ceo/tareas" })),
        ...enSupervision.map((c) => ({ clave: c.id, titulo: c.nombre_empresa, detalle: "Listo para revisar y entregar", href: `/dashboard/cliente/${c.id}` })),
        ...((vencidas.data || []) as any[]).map((t) => ({
          clave: `v-${t.id}`,
          titulo: t.titulo,
          detalle: `Venció ${fechaCorta(t.fecha_pactada_entrega)} · ${t.encargado?.nombre_completo || "sin responsable"}`,
          href: t.cliente_id ? `/dashboard/cliente/${t.cliente_id}#tareas` : "/dashboard/ceo/tareas",
        })),
      ]
    : [];

  const hora = horaMx();
  const saludo = hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches";
  const urgentes = pendientes.filter((p) => p.tono !== "normal").length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl md:text-5xl font-semibold">
            {saludo}, {perfil?.nombre_completo?.split(" ")[0]}
          </h1>
          <p className="text-gray-400 mt-2">
            {pendientes.length === 0
              ? "No tienes pendientes. Buen momento para adelantar."
              : urgentes > 0
                ? `Tienes ${urgentes} ${urgentes === 1 ? "pendiente" : "pendientes"} para hoy.`
                : "Nada urgente para hoy. Esto es lo que sigue."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {vende && (
            <Link href="/dashboard/ventas" className="btn-primary">
              <Icon name="telefono" className="w-4 h-4" /> Prospectar
            </Link>
          )}
          {esDireccion && (
            <Link href="/dashboard/ceo/tareas" className="btn-secondary">
              <Icon name="asignar" className="w-4 h-4" /> Asignar tarea
            </Link>
          )}
          {!vende && (
            <Link href="/dashboard/mis-tareas" className="btn-primary">
              <Icon name="tareas" className="w-4 h-4" /> Mis tareas
            </Link>
          )}
        </div>
      </div>

      {/* El camino completo del cliente, igual para todo el equipo */}
      <section aria-label="Flujo de trabajo" className="card overflow-hidden">
        <ol className="grid grid-cols-6 md:flex">
          {flujo.map((e, i) => {
            const contenido = (
              <>
                <span className="block text-sm text-gray-400">{e.label}</span>
                <span className="block font-display text-4xl font-semibold text-gray-50 mt-1">{e.total}</span>
                <span className={clsx("block text-sm mt-1", e.alerta ? "text-signal-urgent" : "text-gray-500")}>
                  {e.alerta ? `${e.alerta} con entrega vencida` : i === 0 ? "por trabajar" : e.total === 1 ? "cliente" : "clientes"}
                </span>
              </>
            );
            return (
              <li
                key={e.id}
                className={clsx(
                  "relative md:flex-1 border-base-600/60 md:border-t-0",
                  i < 2 ? "col-span-3" : "col-span-2 border-t",
                  i !== 0 && i !== 2 && "border-l",
                  i === 2 && "md:border-l"
                )}
              >
                {e.href ? (
                  <Link href={e.href} className="block h-full p-4 md:p-5 hover:bg-gray-100/[0.04] transition-colors">
                    {contenido}
                  </Link>
                ) : (
                  <div className="p-4 md:p-5">{contenido}</div>
                )}
                {i > 0 && (
                  <span aria-hidden="true" className="hidden md:flex absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-base-800 border border-base-600 items-center justify-center text-gray-400">
                    <Icon name="chevron" className="w-3 h-3" />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section>
          <h2 className="text-2xl font-semibold mb-3">Lo que sigue</h2>
          {pendientes.length === 0 ? (
            <div className="card p-8 text-center text-gray-400">Todo al día.</div>
          ) : (
            <div className="card overflow-hidden divide-y divide-base-600/60">
              {pendientes.slice(0, LIMITE).map((p) => (
                <Link key={p.clave} href={p.href} className="flex items-center gap-4 px-4 py-3 hover:bg-gray-100/[0.04] transition-colors">
                  <Icon name={p.icono} className={clsx("w-5 h-5 shrink-0", p.tono === "urgente" ? "text-signal-urgent" : p.tono === "hoy" ? "text-accent" : "text-gray-400")} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-gray-50 truncate">{p.titulo}</span>
                    <span className="block text-sm text-gray-400 truncate">{p.detalle}</span>
                  </span>
                  <span className={clsx("text-sm shrink-0 text-right", p.tono === "urgente" ? "text-signal-urgent font-medium" : p.tono === "hoy" ? "text-accent-soft font-medium" : "text-gray-400")}>
                    {p.cuando}
                  </span>
                </Link>
              ))}
              {pendientes.length > LIMITE && <p className="px-4 py-3 text-sm text-gray-400">Y {pendientes.length - LIMITE} más en tus pantallas.</p>}
            </div>
          )}
        </section>

        <div className="space-y-6">
          {esDireccion && (
            <section>
              <h2 className="text-2xl font-semibold mb-3">Requiere tu decisión</h2>
              <div className="card overflow-hidden divide-y divide-base-600/60">
                {decisiones.length === 0 && <p className="p-6 text-center text-gray-400">Nada detenido por ahora.</p>}
                {decisiones.slice(0, 6).map((d) => (
                  <Link key={d.clave} href={d.href} className="block px-4 py-3 hover:bg-gray-100/[0.04] transition-colors">
                    <span className="block text-gray-50 truncate">{d.titulo}</span>
                    <span className="block text-sm text-signal-warn truncate">{d.detalle}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {meta && <BarraMetaGlobal meta={meta} clientesNuevosMes={nuevosMes} />}

          {totalProspectos > 0 && (
            <section className="card p-5">
              <h2 className="text-2xl font-semibold">Semáforo de prospección</h2>
              <div className="flex h-2.5 rounded-full overflow-hidden gap-0.5 mt-4" aria-hidden="true">
                {SEMAFORO.map((s) => {
                  const n = conteoSemaforo.get(s.id) || 0;
                  return n ? <span key={s.id} className={s.punto} style={{ flexGrow: n, minWidth: 6 }} /> : null;
                })}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {SEMAFORO.filter((s) => s.id !== "ganado").map((s) => (
                  <li key={s.id} className="flex items-center gap-2">
                    <span className={clsx("w-2.5 h-2.5 rounded-full shrink-0", s.punto)} />
                    <span className="text-gray-300 flex-1 truncate">{s.label}</span>
                    <span className="text-gray-50 tabular-nums">{conteoSemaforo.get(s.id) || 0}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
