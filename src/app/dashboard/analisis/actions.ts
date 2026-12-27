"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { enviarAvisosDelFlujo } from "@/lib/notificaciones";

export async function guardarBriefing(clienteId: string, formData: FormData) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: perfil } = await supabase.from("perfiles").select("role").eq("id", user!.id).single();
  const { error } = await supabase
    .from("clientes")
    .update({
      briefing_texto: formData.get("briefing_texto") as string,
      ruta_visual: formData.get("ruta_visual") === "on",
      ruta_software: formData.get("ruta_software") === "on",
      fecha_entrega_estimada: (formData.get("fecha_entrega_estimada") as string) || null,
      // Si Dirección ayuda con el brief, no le quita el cliente a su analista.
      ...(perfil?.role === "analista" && { analista_id: user!.id }),
      estado: "EN_ANALISIS",
    })
    .eq("id", clienteId);

  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/analisis");
}

export async function enviarAProduccion(clienteId: string): Promise<{ error: string | null }> {
  const supabase = createClient();
  const inicio = new Date();
  const { error } = await supabase.rpc("fn_enviar_a_produccion", { p_cliente_id: clienteId });
  // Se devuelve (no se lanza) para que la persona vea el motivo real.
  if (error) return { error: error.message.replace(/^[A-Z_]+: /, "") };
  await enviarAvisosDelFlujo(clienteId, inicio);
  revalidatePath("/dashboard/analisis");
  revalidatePath("/dashboard/clientes");
  return { error: null };
}
