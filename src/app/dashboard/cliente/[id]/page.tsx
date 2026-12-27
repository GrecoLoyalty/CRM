import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import BitacoraCliente from "@/components/cliente/BitacoraCliente";
import BotonChatCliente from "@/components/cliente/BotonChatCliente";
import BotonVolver from "@/components/cliente/BotonVolver";
import EliminarClienteBoton from "@/components/cliente/EliminarClienteBoton";
import ControlEtapaCliente from "@/components/cliente/ControlEtapaCliente";
import ResponsablesCliente from "@/components/cliente/ResponsablesCliente";
import MaterialesCliente from "@/components/cliente/MaterialesCliente";
import BotonExportarPDF from "@/components/cliente/BotonExportarPDF";
import EditarInfoCliente from "@/components/cliente/EditarInfoCliente";
import Link from "next/link";
import ResponsableTarea from "@/components/cliente/ResponsableTarea";
import { DEPTO_LABEL, ESTADO_COLOR, ESTADO_LABEL, type Depto, type EstadoCliente } from "@/lib/types";

export default async function PerfilClientePage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: miPerfil } = await supabase.from("perfiles").select("role").eq("id", user!.id).single();
  const esRootOCeo = miPerfil?.role === "root" || miPerfil?.role === "ceo";

  const { data: cliente } = await supabase.from("clientes").select("*").eq("id", params.id).single();
  if (!cliente) notFound(); // RLS ya filtra si no tiene acceso; aquí solo confirmamos que existe para él

  const { data: giro } = cliente.giro_id
    ? await supabase.from("giros_industria").select("nombre").eq("id", cliente.giro_id).single()
    : { data: null };

  const { data: giros } = await supabase.from("giros_industria").select("id, nombre").eq("activo", true).order("nombre");

  const { data: bitacora } = await supabase
    .from("cliente_bitacora")
    .select("*")
    .eq("cliente_id", cliente.id)
    .order("created_at", { ascending: true });

  const { data: materiales } = await supabase
    .from("materiales_cliente")
    .select("*, subidor:perfiles!subido_por(nombre_completo)")
    .eq("cliente_id", cliente.id)
    .order("created_at", { ascending: false });

  const { data: tareas } = await supabase
    .from("tareas")
    .select("id, depto, titulo, estado, link_entregable, updated_at, asignado_a, perfiles!asignado_a(nombre_completo)")
    .eq("cliente_id", cliente.id)
    .order("created_at", { ascending: true });

  // --- Encargados: para que quede claro quién es responsable de qué ---
  // OJO: vendedor_id/analista_id son solo el "principal"; cliente_equipo
  // (sincronizada automáticamente por triggers en la base de datos) es la
  // fuente real de quién más está en el equipo de este cliente.
  const [{ data: vendedor }, { data: analista }, { data: equipoRaw }] = await Promise.all([
    cliente.vendedor_id
      ? supabase.from("perfiles").select("id, nombre_completo").eq("id", cliente.vendedor_id).single()
      : Promise.resolve({ data: null }),
    cliente.analista_id
      ? supabase.from("perfiles").select("id, nombre_completo").eq("id", cliente.analista_id).single()
      : Promise.resolve({ data: null }),
    supabase.from("cliente_equipo").select("perfil_id, depto, perfiles!perfil_id(nombre_completo)").eq("cliente_id", cliente.id),
  ]);

  const equipoPorDepto: Record<string, string[]> = { ventas: [], analisis: [], estetica: [], desarrollo: [] };
  for (const fila of (equipoRaw || []) as any[]) {
    const nombre = fila.perfiles?.nombre_completo;
    if (nombre && !equipoPorDepto[fila.depto].includes(nombre)) equipoPorDepto[fila.depto].push(nombre);
  }

  const nombresPorDepto = (depto: string) =>
    Array.from(
      new Set(
        (tareas || [])
          .filter((t: any) => t.depto === depto && t.perfiles?.nombre_completo)
          .map((t: any) => t.perfiles.nombre_completo as string)
      )
    );
  const encargadosEstetica = nombresPorDepto("estetica");
  const encargadosDesarrollo = nombresPorDepto("desarrollo");

  // Solo Root/CEO reasignan Ventas/Análisis; para las listas de opciones
  // necesitamos los vendedores y analistas activos.
  let vendedores: { id: string; nombre_completo: string }[] = [];
  let analistas: { id: string; nombre_completo: string }[] = [];
  let activos: { id: string; nombre_completo: string }[] = [];
  if (esRootOCeo) {
    const [{ data: vendedoresData }, { data: analistasData }, { data: activosData }] = await Promise.all([
      supabase.from("perfiles").select("id, nombre_completo").eq("role", "vendedor").eq("activo", true).order("nombre_completo"),
      supabase.from("perfiles").select("id, nombre_completo").eq("role", "analista").eq("activo", true).order("nombre_completo"),
      supabase.from("perfiles").select("id, nombre_completo").eq("activo", true).order("nombre_completo"),
    ]);
    activos = activosData || [];
    vendedores = vendedoresData || [];
    analistas = analistasData || [];
  }

  // ¿Puede este usuario mover la etapa del cliente? Root/CEO siempre;
  // el resto solo si es vendedor/analista asignado, tiene una tarea aquí,
  // o forma parte del equipo del cliente (cliente_equipo) — exactamente
  // el mismo criterio que usa fn_es_encargado_cliente en la base de datos,
  // para que este botón nunca se oculte a alguien que la RLS sí deja pasar.
  const esEncargado =
    esRootOCeo ||
    cliente.vendedor_id === user!.id ||
    cliente.analista_id === user!.id ||
    (tareas || []).some((t) => t.asignado_a === user!.id) ||
    (equipoRaw || []).some((e: any) => e.perfil_id === user!.id);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BotonVolver />
          <div className="flex flex-wrap items-center gap-2">
            <BotonChatCliente clienteId={cliente.id} />
            <BotonExportarPDF clienteId={cliente.id} />
            {miPerfil?.role === "root" && <EliminarClienteBoton clienteId={cliente.id} nombreEmpresa={cliente.nombre_empresa} />}
          </div>
        </div>
        <div className="flex items-center gap-3 mt-2">
          <h1 className="text-4xl font-semibold">{cliente.nombre_empresa}</h1>
          <span className={`text-sm px-3 py-1 rounded-lg ${ESTADO_COLOR[cliente.estado as keyof typeof ESTADO_COLOR]}`}>
            {ESTADO_LABEL[cliente.estado as EstadoCliente]}
          </span>
        </div>
        <p className="text-gray-500 text-sm mt-1">
          {cliente.nombre_contacto} · {cliente.telefono} {cliente.email && `· ${cliente.email}`} {giro?.nombre && `· ${giro.nombre}`}
        </p>
        <p className="text-xs text-gray-600 mt-1 font-mono">{cliente.cliente_codigo}</p>
      </div>

      {cliente.estado === "PROSPECTO" && (
        <section className="card p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-gray-300">Todavía es prospecto. Su seguimiento se lleva en Prospección.</p>
          {(esRootOCeo || miPerfil?.role === "vendedor") && (
            <Link href={`/dashboard/ventas?p=${cliente.id}`} className="btn-primary">
              Dar seguimiento
            </Link>
          )}
        </section>
      )}

      {esRootOCeo && cliente.estado !== "PROSPECTO" && (
        <section className="card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-sm">Portal del cliente</h2>
            <p className="text-xs text-gray-500 mt-1">Comparte este enlace para que el cliente consulte el avance de su proyecto.</p>
            <p className="text-xs text-accent-soft font-mono break-all mt-1">/portal/{cliente.portal_token}</p>
          </div>
          <Link
            href={`/portal/${cliente.portal_token}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary text-sm shrink-0"
          >
            Abrir portal ↗
          </Link>
        </section>
      )}

      <ResponsablesCliente
        clienteId={cliente.id}
        vendedor={vendedor}
        analista={analista}
        encargadosEstetica={encargadosEstetica}
        encargadosDesarrollo={encargadosDesarrollo}
        equipoPorDepto={equipoPorDepto}
        puedeEditar={esRootOCeo}
        vendedores={vendedores}
        analistas={analistas}
      />

      <EditarInfoCliente
        clienteId={cliente.id}
        puedeEditar={esRootOCeo}
        giros={giros || []}
        datosIniciales={{
          nombre_empresa: cliente.nombre_empresa,
          nombre_contacto: cliente.nombre_contacto,
          telefono: cliente.telefono,
          email: cliente.email,
          giro_id: cliente.giro_id,
          presupuesto_estimado: cliente.presupuesto_estimado,
          necesidad_detectada: cliente.necesidad_detectada,
          notas_internas: cliente.notas_internas,
        }}
      />

      <ControlEtapaCliente clienteId={cliente.id} estadoActual={cliente.estado as EstadoCliente} puedeGestionar={esEncargado} />

      {/* Lo que dijo Ventas */}
      <section className="card p-5">
        <h2 className="font-display font-semibold text-xl mb-2">Lo que averiguó Ventas</h2>
        <p className="text-sm">{cliente.necesidad_detectada}</p>
        {cliente.presupuesto_estimado && (
          <p className="text-xs text-gray-500 mt-2">Presupuesto estimado: <span className="capitalize">{cliente.presupuesto_estimado}</span></p>
        )}
      </section>

      {/* El Briefing de Análisis */}
      <section className="card p-5">
        <h2 className="font-display font-semibold text-xl mb-2">Brief de Análisis</h2>
        {cliente.briefing_texto ? (
          <>
            <p className="text-sm whitespace-pre-wrap">{cliente.briefing_texto}</p>
            {cliente.briefing_archivo_url && (
              <a href={cliente.briefing_archivo_url} target="_blank" className="text-xs text-accent-soft underline mt-2 inline-block">
                Ver archivo adjunto
              </a>
            )}
            <div className="flex gap-2 mt-3">
              {cliente.ruta_visual && <span className="text-xs bg-accent/15 text-accent-soft px-2 py-0.5 rounded-full">Ruta Visual</span>}
              {cliente.ruta_software && <span className="text-xs bg-accent/15 text-accent-soft px-2 py-0.5 rounded-full">Ruta Software</span>}
            </div>
          </>
        ) : (
          <p className="text-sm text-gray-500">{cliente.estado === "PROSPECTO" ? "Se hace cuando la venta esté cerrada." : "Análisis todavía no lo escribe."}</p>
        )}
      </section>

      {/* Notas internas / datos extra — visibles para todo el equipo con acceso, editables solo por Root/CEO arriba */}
      {cliente.notas_internas && (
        <section className="card p-5">
          <h2 className="font-display font-semibold text-xl mb-2">Notas internas</h2>
          <p className="text-sm whitespace-pre-wrap">{cliente.notas_internas}</p>
        </section>
      )}

      {/* Tareas y entregables por depto */}
      {tareas && tareas.length > 0 && (
        <section id="tareas" className="card p-5 scroll-mt-24">
          <h2 className="font-display font-semibold text-xl mb-3">Tareas y entregables</h2>
          <div className="space-y-2">
            {tareas.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm border-b border-base-600/60 py-3 first:pt-0 last:border-0 last:pb-0">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-gray-50">{t.titulo}</p>
                  <p className="text-gray-400">
                    {DEPTO_LABEL[t.depto as Depto]} · {t.estado.charAt(0) + t.estado.slice(1).toLowerCase().replace("_", " ")}
                    {!esRootOCeo && ` · ${(t as any).perfiles?.nombre_completo || "sin responsable"}`}
                  </p>
                </div>
                {t.link_entregable && (
                  <a href={t.link_entregable} target="_blank" rel="noopener noreferrer" className="text-accent-soft underline shrink-0">
                    Ver entregable
                  </a>
                )}
                {esRootOCeo && <ResponsableTarea tareaId={t.id} asignadoA={t.asignado_a} personas={activos} />}
              </div>
            ))}
          </div>
        </section>
      )}

      <MaterialesCliente
        clienteId={cliente.id}
        materialesIniciales={(materiales || []) as any}
        userId={user!.id}
        esRootOCeo={esRootOCeo}
      />

      {/* Bitácora compartida — aquí es donde cualquier depto deja su nota/link */}
      <BitacoraCliente clienteId={cliente.id} userId={user!.id} entradasIniciales={bitacora || []} puedeEliminar={miPerfil?.role === "root"} />
    </div>
  );
}
