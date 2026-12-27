import { createClient } from "@/lib/supabase/server";
import ListaClientes from "@/components/clientes/ListaClientes";
import { hoyMx } from "@/lib/fecha";
import type { ResumenCliente } from "@/lib/types";

export default async function ClientesPage() {
  const { data, error } = await createClient().rpc("fn_resumen_clientes");
  if (error) throw new Error(error.message);
  return <ListaClientes clientes={(data || []) as ResumenCliente[]} hoy={hoyMx()} />;
}
