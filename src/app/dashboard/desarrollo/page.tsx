import { createClient } from "@/lib/supabase/server";
import CadenaEsteticaTarea from "@/components/estetica/CadenaEsteticaTarea";
import SuiteAppCard from "@/components/desarrollo/SuiteAppCard";
import AsignarTareaManual from "@/components/ceo/AsignarTareaManual";
import { TAREA_TERMINADA, type Depto } from "@/lib/types";

export default async function DesarrolloPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = await supabase.from("perfiles").select("*").eq("id", user!.id).single();
  const esLider = perfil?.role === "root" || perfil?.role === "ceo";
  const [{ data: perfilesActivos }, { data: deptosExtra }, { data: clientes }] = await Promise.all([
    supabase.from("perfiles").select("id, nombre_completo, subrol, depto").eq("activo", true).order("nombre_completo"),
    supabase.from("perfiles_departamentos").select("perfil_id, depto"),
    supabase.from("clientes").select("id, nombre_empresa").not("estado", "in", "(PROSPECTO,HISTORICO)").order("nombre_empresa"),
  ]);
  const deptoTarea: Depto = "desarrollo";
  const miembrosDesarrollo = new Set(
    (perfilesActivos || [])
      .filter((p) => p.depto === deptoTarea || (deptosExtra || []).some((d) => d.perfil_id === p.id && d.depto === deptoTarea))
      .map((p) => p.id)
  );
  const perfilesDesarrollo = (perfilesActivos || [])
    .filter((p) => miembrosDesarrollo.has(p.id))
    .map((p) => ({ id: p.id, nombre_completo: p.nombre_completo, subrol: p.subrol }));
  const deptosPorPersona: Record<string, Depto[]> = {};
  for (const id of miembrosDesarrollo) deptosPorPersona[id] = [deptoTarea];

  // Mismo fix que en Estética/Ventas: considerar también cliente_equipo,
  // no solo tareas.asignado_a, para que "Equipo asignado" (Panel Root →
  // Clientes) sí le muestre algo a la persona marcada en el checklist.
  let idsPorEquipo: string[] = [];
  if (!esLider) {
    const { data: equipo } = await supabase
      .from("cliente_equipo")
      .select("cliente_id")
      .eq("perfil_id", user!.id)
      .eq("depto", "desarrollo");
    idsPorEquipo = (equipo || []).map((e) => e.cliente_id);
  }

  let query = supabase
    .from("tareas")
    .select("*, cliente:clientes(*)")
    .eq("depto", "desarrollo")
    .not("estado", "in", TAREA_TERMINADA)
    .order("fecha_pactada_entrega", { ascending: true, nullsFirst: false });

  if (!esLider) {
    query = idsPorEquipo.length > 0
      ? query.or(`asignado_a.eq.${user!.id},cliente_id.in.(${idsPorEquipo.join(",")})`)
      : query.eq("asignado_a", user!.id);
  }
  const { data: tareas } = await query;

  const { data: apps } = await supabase.from("suite_apps").select("*").order("veces_reutilizada", { ascending: false });
  const tareasActivas = tareas || [];
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const tareasVencidas = tareasActivas.filter((t) => t.fecha_pactada_entrega && new Date(`${t.fecha_pactada_entrega}T00:00:00`) < hoy).length;
  const progresoPromedio = tareasActivas.length
    ? Math.round(tareasActivas.reduce((total, tarea) => total + (tarea.progreso_pct || 0), 0) / tareasActivas.length)
    : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-10">
      <div>
        <h1 className="text-4xl font-semibold">Desarrollo de Software</h1>
        <p className="text-gray-400 mt-1 max-w-3xl">Soluciones técnicas construidas o adaptadas de la Suite GRESANOVA.</p>
      </div>

      {esLider && (
        <details className="card p-4">
          <summary className="btn-primary inline-flex cursor-pointer list-none">
            + Agregar tarea de Desarrollo
          </summary>
          <div className="mt-4">
            <AsignarTareaManual
              perfiles={perfilesDesarrollo}
              deptosPorPersona={deptosPorPersona}
              clientes={clientes || []}
              deptoFijo={deptoTarea}
            />
          </div>
        </details>
      )}

      <section className="space-y-3">
        <h2 className="font-display font-semibold text-xl">Tus tareas</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="border-l-2 border-accent pl-3 py-1">
            <p className="text-2xl font-display font-semibold tabular-nums">{tareasActivas.length}</p>
            <p className="text-xs text-gray-500">Tareas abiertas</p>
          </div>
          <div className="border-l-2 border-signal-info pl-3 py-1">
            <p className="text-2xl font-display font-semibold tabular-nums">{progresoPromedio}%</p>
            <p className="text-xs text-gray-500">Progreso promedio</p>
          </div>
          <div className={`border-l-2 pl-3 py-1 ${tareasVencidas ? "border-signal-urgent" : "border-base-500"}`}>
            <p className={`text-2xl font-display font-semibold tabular-nums ${tareasVencidas ? "text-signal-urgent" : ""}`}>{tareasVencidas}</p>
            <p className="text-xs text-gray-500">Tareas vencidas</p>
          </div>
        </div>
        {(!tareas || tareas.length === 0) && (
          <div className="card p-8 text-center text-gray-500">Nada pendiente por ahora. Las tareas nuevas llegan aquí cuando Análisis manda un cliente a producción.</div>
        )}
        {tareas?.map((t) => (
          <CadenaEsteticaTarea
            key={t.id}
            tarea={t}
            cliente={t.cliente}
            siguienteAccion={{ estado: "COMPLETADA", label: "Marcar Completada" }}
            puedeEliminar={perfil?.role === "root"}
            depto="desarrollo"
          />
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-display font-semibold text-xl">Librería de la Suite GRESANOVA</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {apps?.map((app) => (
            <SuiteAppCard key={app.id} app={app} />
          ))}
          {(!apps || apps.length === 0) && (
            <p className="text-gray-500 text-sm col-span-3">
              Aún no hay apps catalogadas. Agrega la primera desde Supabase (tabla <code>suite_apps</code>) para empezar a construir el historial de reutilización.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
