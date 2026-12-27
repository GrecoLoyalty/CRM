import { createClient } from "@/lib/supabase/server";
import VistaAguila from "@/components/ceo/VistaAguila";
import PublicarBanner from "@/components/ceo/PublicarBanner";
import BarraMetaGlobal from "@/components/shared/BarraMetaGlobal";
import GestionPortalCliente from "@/components/ceo/GestionPortalCliente";
import EstadisticasEquipo from "@/components/shared/EstadisticasEquipo";
import BannerCaja from "@/components/ceo/BannerCaja";
import { obtenerEstadisticasEquipo } from "@/lib/estadisticas";
import { calcularVistaAguila } from "@/lib/vistaAguila";
import { hoyMx } from "@/lib/fecha";
import type { ResumenCliente } from "@/lib/types";

export default async function CeoPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [{ data: perfil }, { data: deptosAdicionales }] = await Promise.all([
    supabase.from("perfiles").select("role, depto").eq("id", user!.id).single(),
    supabase.from("perfiles_departamentos").select("depto").eq("perfil_id", user!.id),
  ]);
  const esDireccion = perfil?.role === "root" || perfil?.role === "ceo";
  const departamentosUsuario = [...new Set([perfil?.depto, ...(deptosAdicionales || []).map((fila) => fila.depto)].filter(Boolean) as string[])];

  const [{ data: resumen }, { data: semaforos }, { data: metas }] = await Promise.all([
    supabase.rpc("fn_resumen_clientes"),
    supabase.rpc("fn_resumen_prospeccion"),
    supabase.from("metas_mensuales").select("*").order("mes", { ascending: false }).limit(1),
  ]);
  const clientes = ((resumen || []) as ResumenCliente[]).filter((c) => c.estado !== "HISTORICO");
  const prospectosActivos = ((semaforos || []) as { seguimiento: string; total: number }[])
    .filter((s) => s.seguimiento !== "no_interesado" && s.seguimiento !== "ya_no_contesto")
    .reduce((n, s) => n + Number(s.total), 0);
  const { conteoPorDepto, cuellosBotella, clientesPorDepto } = calcularVistaAguila(clientes, prospectosActivos);
  const inicioMes = `${hoyMx().slice(0, 7)}-01`;
  const nuevosMes = ((resumen || []) as ResumenCliente[]).filter((c) => c.fecha_cierre && c.fecha_cierre >= inicioMes).length;

  // El dinero, los portales y los anuncios son de Dirección; el avance es de todos.
  const [estadisticas, { data: movimientos }, { data: portales }] = await Promise.all([
    obtenerEstadisticasEquipo(supabase),
    esDireccion
      ? supabase.from("movimientos_caja").select("*").order("fecha", { ascending: false }).order("created_at", { ascending: false }).limit(15)
      : Promise.resolve({ data: [] }),
    esDireccion
      ? supabase
          .from("clientes")
          .select("id, nombre_empresa, estado, portal_token, mostrar_ficha_portal")
          .not("estado", "in", "(PROSPECTO,HISTORICO)")
          .order("updated_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl font-semibold">Vista de Águila</h1>
        <p className="text-gray-400 mt-1">Dónde está cada cliente ahora mismo. Toca un departamento para ver quién está ahí.</p>
      </div>

      {metas?.[0] && <BarraMetaGlobal meta={metas[0]} clientesNuevosMes={nuevosMes} />}

      <VistaAguila conteoPorDepto={conteoPorDepto} cuellosBotella={cuellosBotella} clientesPorDepto={clientesPorDepto} departamentosUsuario={departamentosUsuario} />

      <EstadisticasEquipo datos={estadisticas} conFinanzas={esDireccion} />

      {esDireccion && (
        <>
          <BannerCaja movimientosRecientes={movimientos || []} />
          <GestionPortalCliente clientes={portales || []} />
          <PublicarBanner />
        </>
      )}
    </div>
  );
}
