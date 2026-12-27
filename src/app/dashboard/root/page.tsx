import { createClient } from "@/lib/supabase/server";
import PanelMetas from "@/components/root/PanelMetas";
import TablaAuditoria from "@/components/root/TablaAuditoria";
import GestionRoles from "@/components/root/GestionRoles";

export default async function RootPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: metaActual }, { data: auditoria }, { data: perfiles }, { data: deptosExtra }] = await Promise.all([
    supabase.from("metas_mensuales").select("*").order("mes", { ascending: false }).limit(1).single(),
    supabase.from("audit_trail").select("*").order("timestamp", { ascending: false }).limit(50),
    supabase.from("perfiles").select("*").order("nombre_completo"),
    supabase.from("perfiles_departamentos").select("perfil_id, depto"),
  ]);

  const departamentosExtra: Record<string, string[]> = {};
  for (const fila of deptosExtra || []) {
    if (!departamentosExtra[fila.perfil_id]) departamentosExtra[fila.perfil_id] = [];
    departamentosExtra[fila.perfil_id].push(fila.depto);
  }

  return (
    <div className="max-w-6xl mx-auto space-y-10">
      <div>
        <h1 className="text-4xl font-semibold">Accesos y metas</h1>
        <p className="text-gray-400 mt-1 max-w-3xl">Quién entra, qué puede hacer, la meta del mes y el registro de cambios.</p>
      </div>

      <PanelMetas metaActual={metaActual} />
      <GestionRoles perfiles={perfiles || []} currentUserId={user!.id} departamentosExtra={departamentosExtra} />
      <TablaAuditoria registros={auditoria || []} perfiles={perfiles || []} />
    </div>
  );
}
