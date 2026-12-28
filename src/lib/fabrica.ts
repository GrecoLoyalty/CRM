import { createHash, randomBytes } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { notificarPerfilesCRM } from "@/lib/notificaciones";
import { repartirCampana } from "@/lib/campana";
import { hoyMx } from "@/lib/fecha";

// Quién puede conectar la fábrica: los mismos que administran el calendario.
export const ROLES_CONTENIDO = ["root", "ceo", "analista", "marketing"];

const huella = (clave: string) => createHash("sha256").update(clave).digest("hex");

export function nuevaClave() {
  const clave = `fab_${randomBytes(32).toString("base64url")}`;
  return { clave, clave_hash: huella(clave), clave_final: clave.slice(-4) };
}

/** Falla que la fábrica le puede enseñar tal cual a la persona. */
export class ErrorFabrica extends Error {
  constructor(mensaje: string, readonly codigo = 400) {
    super(mensaje);
  }
}

/** Valida la clave y devuelve a nombre de quién trabaja la fábrica. */
async function autorizar(req: NextRequest) {
  const clave = req.headers.get("authorization")?.match(/^Bearer (fab_[\w-]{43})$/)?.[1];
  if (!clave) throw new ErrorFabrica("Falta la clave de la fábrica.", 401);
  const admin = createServiceClient();
  const { data } = await admin
    .from("fabrica_conexiones")
    .select("id, creada_por, perfil:perfiles!creada_por(nombre_completo, role, activo)")
    .eq("clave_hash", huella(clave))
    .maybeSingle();
  const perfil = data?.perfil as unknown as { nombre_completo: string; role: string; activo: boolean } | undefined;
  if (!data || !perfil?.activo || !ROLES_CONTENIDO.includes(perfil.role)) {
    throw new ErrorFabrica("Esa clave ya no sirve. Crea otra en el CRM, en Integraciones.", 401);
  }
  await admin.from("fabrica_conexiones").update({ ultimo_uso_at: new Date().toISOString() }).eq("id", data.id);
  return { admin, perfilId: data.creada_por as string, nombre: perfil.nombre_completo };
}

type Contexto = Awaited<ReturnType<typeof autorizar>>;

export function rutaFabrica(manejar: (ctx: Contexto, req: NextRequest) => Promise<object>) {
  return async (req: NextRequest) => {
    try {
      return NextResponse.json(await manejar(await autorizar(req), req), { headers: { "Cache-Control": "no-store" } });
    } catch (err: any) {
      if (!(err instanceof ErrorFabrica)) console.error("[fabrica]", err);
      const mensaje = err instanceof ErrorFabrica ? err.message : "El CRM no pudo completar el envío. Se volverá a intentar.";
      return NextResponse.json({ error: mensaje }, { status: err instanceof ErrorFabrica ? err.codigo : 500 });
    }
  };
}

const diaMx = (fecha: string) => new Date(fecha).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

/** Vuelve a repartir en 30 días lo que la marca tiene pendiente de la fábrica. */
export async function repartirMarca(marcaId: string) {
  const admin = createServiceClient();
  const hoy = hoyMx();
  const manana = hoyMx(1);
  const { data, error } = await admin
    .from("publicaciones")
    .select("id, plataforma, fecha_hora, estado, responsable_id, fecha_fija, reel_id, created_at, reel:reels(listo_at)")
    .eq("marca_id", marcaId)
    .neq("estado", "cancelado")
    .gte("fecha_hora", new Date(Date.now() - 30 * 86_400_000).toISOString());
  if (error) throw new Error(error.message);
  const plan = repartirCampana(
    (data || []).map((p: any) => {
      const dia = diaMx(p.fecha_hora);
      return {
        id: p.id,
        orden: Date.parse(p.reel?.listo_at || p.created_at),
        plataforma: p.plataforma,
        dia,
        movible: Boolean(p.reel_id) && p.estado === "pendiente" && !p.fecha_fija && !p.responsable_id && dia > manana,
      };
    }),
    hoy
  );
  if (plan.length === 0) return;
  const { error: errorPlan } = await admin.rpc("fn_repartir_publicaciones", { p_plan: plan });
  if (errorPlan) throw new Error(errorPlan.message);
}

export async function avisarReelListo(reelId: string) {
  const admin = createServiceClient();
  const { data: reel } = await admin
    .from("reels")
    .select("titulo, personas, plataformas, marca:marcas(nombre)")
    .eq("id", reelId)
    .single();
  if (!reel) return;
  const marca = (reel.marca as unknown as { nombre: string } | null)?.nombre || "la marca";
  await notificarPerfilesCRM({
    perfilIds: reel.personas,
    tipo: "publicacion",
    titulo: `Reel listo para publicar: ${marca}`,
    // Sin fechas: se recalculan con cada reel nuevo. El día que toca llega otro aviso.
    mensaje: `«${reel.titulo}» ya está programado en ${new Intl.ListFormat("es").format(reel.plataformas)}.${reel.personas.length > 1 ? " Quien lo tome primero lo publica." : ""}`,
    correoSoloSinPush: true,
  });
}
