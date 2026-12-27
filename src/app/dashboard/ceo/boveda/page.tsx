import { createClient } from "@/lib/supabase/server";
import BovedaCliente from "@/components/root/BovedaCliente";

export default async function BovedaPage() {
  const supabase = createClient();
  const { data: clientes } = await supabase
    .from("clientes")
    .select("id, nombre_empresa, cliente_codigo")
    .neq("estado", "PROSPECTO")
    .order("nombre_empresa");

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-4xl font-semibold">Bóveda de Contraseñas</h1>
        <p className="text-gray-400 mt-1 max-w-3xl">
          Acceso exclusivo Root y CEOs. Cifrado AES-256 (pgcrypto). Cada acceso queda registrado en el Audit Trail.
        </p>
      </div>
      <BovedaCliente clientes={clientes || []} />
    </div>
  );
}
