"use server";

import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { nuevaClave, ROLES_CONTENIDO } from "@/lib/fabrica";

async function encargado() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("perfiles").select("role, activo").eq("id", user.id).single();
  return data?.activo && ROLES_CONTENIDO.includes(data.role) ? user.id : null;
}

/** La clave completa solo se devuelve aquí, una vez; el CRM guarda únicamente su huella. */
export async function crearClaveFabrica(): Promise<{ clave?: string; error?: string }> {
  const perfilId = await encargado();
  if (!perfilId) return { error: "No tienes permiso para conectar la fábrica." };
  const { clave, ...guardada } = nuevaClave();
  const { error } = await createServiceClient()
    .from("fabrica_conexiones")
    .insert({ ...guardada, nombre: "Fábrica de Reels", creada_por: perfilId });
  if (error) {
    console.error("[integraciones] clave de la fábrica:", error.message);
    return { error: "No se pudo crear la clave. Revisa que ya corriste la migración 0051." };
  }
  revalidatePath("/dashboard/integraciones");
  return { clave };
}

export async function quitarClaveFabrica(id: string): Promise<{ error?: string }> {
  const perfilId = await encargado();
  if (!perfilId) return { error: "No tienes permiso." };
  const { error } = await createServiceClient().from("fabrica_conexiones").delete().eq("id", id).eq("creada_por", perfilId);
  revalidatePath("/dashboard/integraciones");
  return error ? { error: "No se pudo quitar la clave." } : {};
}
