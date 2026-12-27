"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { enviarAvisosDelFlujo } from "@/lib/notificaciones";
import type { Seguimiento } from "@/lib/types";

// Las acciones devuelven el error en lugar de lanzarlo: en producción Next
// oculta el texto de las excepciones y la persona no sabría qué pasó.
type Resultado = { error: string | null };

function mensajeDeError(mensaje: string) {
  const propio = mensaje.match(/^(SIN_PERMISO|YA_CONVERTIDO): (.+)$/);
  if (propio) return propio[2];
  console.error("[prospección]", mensaje);
  return "No se pudo guardar. Intenta de nuevo.";
}

export async function crearProspecto(formData: FormData): Promise<Resultado> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión terminó. Vuelve a entrar." };

  const texto = (campo: string) => ((formData.get(campo) as string) || "").trim();
  const telefono = texto("telefono");
  const nombre_empresa = texto("nombre_empresa");

  const [{ data: perfil }, { data: mismoTelefono }, { data: mismoNombre }] = await Promise.all([
    supabase.from("perfiles").select("role").eq("id", user.id).single(),
    supabase.from("clientes").select("id").eq("telefono", telefono).limit(5),
    supabase.from("clientes").select("id").ilike("nombre_empresa", nombre_empresa.replace(/[%_\\]/g, "\\$&")).limit(5),
  ]);

  const { data: nuevo, error } = await supabase
    .from("clientes")
    .insert({
      nombre_contacto: texto("nombre_contacto") || "Por identificar",
      nombre_empresa,
      giro_id: texto("giro_id") || null,
      telefono,
      email: texto("email") || null,
      zona: texto("zona") || null,
      necesidad_detectada: texto("necesidad_detectada") || "Por identificar",
      fuente_lead: texto("fuente_lead") || null,
      presupuesto_estimado: texto("presupuesto_estimado") || null,
      // Lo que registra Dirección queda libre para que lo tome Ventas.
      vendedor_id: perfil?.role === "vendedor" ? user.id : null,
      estado: "PROSPECTO",
    })
    .select("id")
    .single();
  if (error) return { error: mensajeDeError(error.message) };

  const duplicados = [
    ...(mismoTelefono || []).map((d) => ({ id: d.id, motivo: "Teléfono coincide" })),
    ...(mismoNombre || []).map((d) => ({ id: d.id, motivo: "Mismo nombre de empresa" })),
  ];
  if (duplicados.length > 0) {
    await supabase
      .from("clientes_duplicados_alertas")
      .insert(duplicados.map((d) => ({ cliente_nuevo_id: nuevo.id, cliente_existente_id: d.id, motivo: d.motivo })));
  }

  revalidatePath("/dashboard/ventas");
  return { error: null };
}

export async function registrarContacto(input: {
  clienteId: string;
  resultado: Seguimiento;
  canal: string;
  nota: string;
  proximo: string | null;
}): Promise<Resultado> {
  const inicio = new Date();
  const { error } = await createClient().rpc("fn_registrar_contacto", {
    p_cliente_id: input.clienteId,
    p_resultado: input.resultado,
    p_canal: input.canal,
    p_nota: input.nota,
    p_proximo: input.proximo,
  });
  if (error) return { error: mensajeDeError(error.message) };
  revalidatePath("/dashboard/ventas");
  revalidatePath("/dashboard");
  if (input.resultado === "ganado") {
    await enviarAvisosDelFlujo(input.clienteId, inicio);
    revalidatePath("/dashboard/clientes");
    revalidatePath("/dashboard/analisis");
  }
  return { error: null };
}

export async function editarProspecto(
  clienteId: string,
  datos: { nombre_contacto?: string; telefono?: string; email?: string | null; prioridad?: string; vendedor_id?: string | null }
): Promise<Resultado> {
  const supabase = createClient();
  if ("vendedor_id" in datos) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data: perfil } = await supabase.from("perfiles").select("role").eq("id", user?.id ?? "").maybeSingle();
    if (perfil?.role !== "root" && perfil?.role !== "ceo") return { error: "Solo Dirección reparte prospectos." };
  }
  const { data, error } = await supabase
    .from("clientes")
    .update({
      ...("nombre_contacto" in datos && { nombre_contacto: datos.nombre_contacto?.trim() || "Por identificar" }),
      ...("telefono" in datos && { telefono: datos.telefono?.trim() || "" }),
      ...("email" in datos && { email: datos.email?.trim() || null }),
      ...("prioridad" in datos && { prioridad: datos.prioridad }),
      ...("vendedor_id" in datos && { vendedor_id: datos.vendedor_id }),
    })
    .eq("id", clienteId)
    .eq("estado", "PROSPECTO")
    .select("id");
  if (error) return { error: mensajeDeError(error.message) };
  if (!data?.length) return { error: "Primero registra un contacto para quedarte con este prospecto." };
  revalidatePath("/dashboard/ventas");
  return { error: null };
}

export async function importarProspectos(filas: Record<string, string>[]): Promise<{ nuevos: number; repetidos: number; error: string | null }> {
  const { data, error } = await createClient().rpc("fn_importar_prospectos", { p_filas: filas });
  if (error) return { nuevos: 0, repetidos: 0, error: mensajeDeError(error.message) };
  revalidatePath("/dashboard/ventas");
  return { nuevos: data?.[0]?.nuevos ?? 0, repetidos: data?.[0]?.repetidos ?? 0, error: null };
}

export async function eliminarProspecto(clienteId: string) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data: perfil, error: perfilError } = await supabase
    .from("perfiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (perfilError) throw new Error(perfilError.message);

  const { data: prospecto, error: prospectoError } = await supabase
    .from("clientes")
    .select("estado, vendedor_id")
    .eq("id", clienteId)
    .maybeSingle();
  if (prospectoError) throw new Error(prospectoError.message);
  if (!prospecto || prospecto.estado !== "PROSPECTO") {
    throw new Error("El prospecto ya no existe o ya avanzó a otra etapa.");
  }

  const esRoot = perfil.role === "root";
  const esVendedorResponsable = perfil.role === "vendedor" && prospecto.vendedor_id === user.id;
  if (!esRoot && !esVendedorResponsable) {
    throw new Error("Solo Root o el vendedor responsable pueden eliminar este prospecto.");
  }

  let query = supabase
    .from("clientes")
    .delete()
    .eq("id", clienteId)
    .eq("estado", "PROSPECTO");
  if (esVendedorResponsable) query = query.eq("vendedor_id", user.id);

  const { data, error } = await query.select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("No se encontró el prospecto o ya no puedes eliminarlo.");

  revalidatePath("/dashboard/ventas");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/root/clientes");
}
