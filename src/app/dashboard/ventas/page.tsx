import { createClient } from "@/lib/supabase/server";
import Prospeccion from "@/components/ventas/Prospeccion";
import { hoyMx } from "@/lib/fecha";
import type { Cliente } from "@/lib/types";

const PAGINA = 1000; // tope por consulta de Supabase

export default async function ProspeccionPage({ searchParams }: { searchParams: { p?: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Qué prospectos ve cada quien lo decide la base de datos: Dirección todos;
  // Ventas los suyos y los que nadie ha tomado.
  async function traerProspectos() {
    const todos: Cliente[] = [];
    for (let desde = 0; desde < 10 * PAGINA; desde += PAGINA) {
      const { data, error } = await supabase
        .from("clientes")
        .select("*")
        .eq("estado", "PROSPECTO")
        .order("id")
        .range(desde, desde + PAGINA - 1);
      if (error) throw new Error(error.message);
      todos.push(...((data || []) as Cliente[]));
      if (!data || data.length < PAGINA) break;
    }
    return todos;
  }

  const [prospectos, { data: perfil }, { data: giros }, { data: vendedores }, { count: ganadosMes }] = await Promise.all([
    traerProspectos(),
    supabase.from("perfiles").select("role, nombre_completo").eq("id", user!.id).single(),
    supabase.from("giros_industria").select("id, nombre").eq("activo", true).order("nombre"),
    supabase.from("perfiles").select("id, nombre_completo").eq("role", "vendedor").eq("activo", true).order("nombre_completo"),
    supabase.from("clientes").select("id", { count: "exact", head: true }).gte("fecha_cierre", `${hoyMx().slice(0, 7)}-01`),
  ]);

  return (
    <Prospeccion
      prospectos={prospectos}
      giros={giros || []}
      vendedores={vendedores || []}
      userId={user!.id}
      nombreUsuario={perfil?.nombre_completo || ""}
      rol={perfil?.role || "vendedor"}
      ganadosMes={ganadosMes || 0}
      hoy={hoyMx()}
      inicialId={searchParams.p}
    />
  );
}
